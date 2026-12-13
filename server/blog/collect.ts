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

export interface CollectOptions {
  maxDraftsPerRun?: number;
  dryRun?: boolean;
  fetchImpl?: typeof fetch;
  sources?: BlogFeedSource[];
  now?: () => Date;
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
      const response = await fetchImpl(source.feedUrl, {
        headers: { Accept: "application/rss+xml, application/xml, text/xml" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const xml = await response.text();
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
    void collectBlogDrafts({ maxDraftsPerRun })
      .then((report) => console.log("[blog] coleta concluída", report))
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
