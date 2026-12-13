/**
 * Pipeline de coleta do blog: coletar -> deduplicar -> classificar ->
 * rascunho -> fila de revisão. Nunca publica; publicação exige gate
 * editorial com revisor registrado (core.publishPost).
 */
import type { BlogCollectionReport } from "@shared/blog";
import {
  buildDraft,
  deduplicateItems,
  itemHash,
  parseFeed,
  type BlogFeedSource,
  type RawFeedItem,
} from "./core";
import { BLOG_SOURCES } from "./sources";
import { insertDraftIfNew, recordCollectionRun } from "./repository";
import { assertPublicHttpsUrl, readTextCapped, type LookupImpl } from "../security/safeUrl";
import { withAdvisoryLock } from "../postgres/advisoryLock";
import { getPgPool } from "../postgres/client";
import {
  createPgImportReportRepository,
  withImportReport,
  type ImportCounts,
} from "../lista5/rodada4/importReports";

export interface CollectOptions {
  maxDraftsPerRun?: number;
  dryRun?: boolean;
  fetchImpl?: typeof fetch;
  lookupImpl?: LookupImpl;
  sources?: BlogFeedSource[];
  now?: () => Date;
}

const MAX_FEED_BYTES = 2_000_000;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Busca o feed revalidando URL inicial e cada redirect como https
 * público (redirect cego de fonte comprometida viraria SSRF interno)
 * e lê com teto durante a leitura, não depois de encher a memória.
 */
async function fetchFeedXml(
  feedUrl: string,
  fetchImpl: typeof fetch,
  lookupImpl?: LookupImpl,
): Promise<string> {
  const signal = AbortSignal.timeout(20_000);
  let currentUrl = feedUrl;
  for (let hop = 0; ; hop++) {
    const parsed = await assertPublicHttpsUrl(currentUrl, lookupImpl);
    const response = await fetchImpl(parsed.toString(), {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      redirect: "manual",
      signal,
    });
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location || hop >= 3) throw new Error("redirect de feed inválido ou excessivo");
      currentUrl = new URL(location, parsed).toString();
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return readTextCapped(response, MAX_FEED_BYTES);
  }
}

export async function collectBlogDrafts(
  options: CollectOptions = {},
): Promise<BlogCollectionReport> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date());
  const maxDrafts = Math.max(1, Math.min(options.maxDraftsPerRun ?? 10, 50));
  const sources = (options.sources ?? BLOG_SOURCES).filter((source) => source.enabled);
  const report: BlogCollectionReport = {
    collected: 0,
    deduplicated: 0,
    rejected: 0,
    draftsCreated: 0,
    rejectionReasons: {},
    sourceErrors: {},
  };
  const reject = (reason: string) => {
    report.rejected += 1;
    report.rejectionReasons[reason] = (report.rejectionReasons[reason] ?? 0) + 1;
  };

  const gathered: Array<{ item: RawFeedItem; source: BlogFeedSource }> = [];
  for (const source of sources) {
    try {
      const xml = await fetchFeedXml(source.feedUrl, fetchImpl, options.lookupImpl);
      const items = parseFeed(xml);
      report.collected += items.length;
      for (const item of items) gathered.push({ item, source });
    } catch (error) {
      report.sourceErrors[source.id] =
        error instanceof Error ? error.message : String(error);
    }
  }

  const { kept, removed } = deduplicateItems(gathered.map((entry) => entry.item));
  report.deduplicated = removed;
  const keptSet = new Set(kept);

  for (const { item, source } of gathered) {
    if (!keptSet.has(item)) continue;
    if (report.draftsCreated >= maxDrafts) {
      reject("limite_de_rascunhos_por_rodada");
      continue;
    }
    const draft = buildDraft({ item, source, collectedAt: now().toISOString() });
    if (!draft) {
      reject("sem_categoria_editorial");
      continue;
    }
    if (options.dryRun) {
      report.draftsCreated += 1;
      continue;
    }
    const inserted = await insertDraftIfNew(draft, itemHash(item));
    if (inserted) report.draftsCreated += 1;
    else reject("ja_coletado_idempotencia");
  }

  if (!options.dryRun) {
    await recordCollectionRun({ ...report, finishedAt: now().toISOString() }).catch(() => undefined);
  }
  return report;
}

/** Contagens p/ import_reports: coletados = lidos; rascunho novo = inserido. */
export function countsFromBlogReport(report: BlogCollectionReport): ImportCounts {
  return {
    rowsRead: report.collected,
    rowsInserted: report.draftsCreated,
    rowsUpdated: 0,
    // Fonte que falhou conta como rejeição da rodada (status partial),
    // sem esconder que a coleta foi incompleta.
    rowsRejected: report.rejected + Object.keys(report.sourceErrors).length,
  };
}

/** Agendamento no worker: desligado por padrão; ligar com BLOG_ENABLED=true. */
export function scheduleBlogCollection(): { stop: () => void } {
  if (process.env.BLOG_ENABLED !== "true") {
    return { stop: () => undefined };
  }
  const intervalMs = Math.max(
    Number(process.env.BLOG_INTERVAL_MS || 3 * 60 * 60 * 1000),
    15 * 60 * 1000,
  );
  const maxDraftsPerRun = Number(process.env.BLOG_MAX_DRAFTS_PER_RUN || 10);
  let running = false;
  const run = () => {
    if (running) return;
    running = true;
    // Trava entre processos: dois workers não coletam ao mesmo tempo.
    void withAdvisoryLock("transparenciabr:blog-collect", () =>
      withImportReport(
        createPgImportReportRepository((sql, params) =>
          getPgPool().query(sql, params as never[]),
        ),
        "blog:coleta-rascunhos",
        async () => {
          const report = await collectBlogDrafts({ maxDraftsPerRun });
          return { ...countsFromBlogReport(report), report };
        },
        { details: { origem: "agendada", gate: "rascunho-revisao-editorial" } },
      ).then(({ report }) => report),
    )
      .then((result) => {
        if (result.ran) console.log("[blog] coleta concluída", result.value);
        else console.log("[blog] coleta já em execução em outro processo; rodada pulada");
      })
      .catch((error) =>
        console.error("[blog] falha na coleta:", error instanceof Error ? error.message : error),
      )
      .finally(() => {
        running = false;
      });
  };
  const timer = setInterval(run, intervalMs);
  run();
  console.log("[blog] coleta agendada", { intervalMs, maxDraftsPerRun });
  return { stop: () => clearInterval(timer) };
}
