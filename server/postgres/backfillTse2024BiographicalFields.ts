import "dotenv/config";
import { pathToFileURL } from "node:url";
import axios from "axios";
import { cappedAxiosConfig } from "../security/safeUrl";
import AdmZip from "adm-zip";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";
import { mapTseBioRow, tseBioDetailFragment, type TseBioFields } from "./tseBio";
import { splitTseCsvLine } from "./tseCsv";
import {
  assertElectionYear,
  assertKnownFlags,
  flagNumber,
  parseBackfillCliArgs,
  tseYearSources,
  writeJsonReport,
} from "./backfillPlan";

/**
 * Backfill biográfico a partir do consulta_cand de um ano eleitoral.
 * Uso: tsx server/postgres/backfillTse2024BiographicalFields.ts [ano]
 * (nome do arquivo mantido por compatibilidade com o script npm; o ano é
 * parâmetro, padrão 2024). Preenche só lacunas: não sobrescreve e-mail,
 * escalar ou seção já existentes com conteúdo, e naturalidade é
 * município + UF de nascimento (antes gravava só a UF).
 */
type TargetPolitician = {
  id: number;
  external_id: string;
  email: string | null;
  source_url: string | null;
  detail_json: Record<string, unknown> | null;
};

function meaningful(value: unknown): boolean {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return Boolean(normalized) && !normalized.startsWith("nao informad") && !normalized.startsWith("não informad");
  }
  return value !== null && value !== undefined;
}

function sectionHasItems(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const section = value as { status?: string; itens?: unknown[] };
  return section.status !== "unavailable" && Array.isArray(section.itens) && section.itens.length > 0;
}

/** Merge conservador do fragmento TSE no detail_json existente. Exportado para teste. */
export function mergeTseBioDetail(
  existing: Record<string, unknown> | null,
  fragment: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...(existing ?? {}) };
  for (const [key, value] of Object.entries(fragment)) {
    if (key === "historicoDeTrabalho" || key === "desempenhoEleitoral") {
      if (!sectionHasItems(merged[key])) merged[key] = value;
    } else if (key === "identificadoresPublicos") {
      const current = (merged[key] ?? {}) as Record<string, unknown>;
      const incoming = value as Record<string, unknown>;
      merged[key] = {
        ...current,
        numeroCandidatura: meaningful(current.numeroCandidatura)
          ? current.numeroCandidatura
          : incoming.numeroCandidatura,
        situacaoEleitoral: meaningful(current.situacaoEleitoral)
          ? current.situacaoEleitoral
          : incoming.situacaoEleitoral,
        referenciasSituacao:
          Array.isArray(current.referenciasSituacao) && current.referenciasSituacao.length
            ? current.referenciasSituacao
            : incoming.referenciasSituacao,
      };
    } else if (!meaningful(merged[key])) {
      merged[key] = value;
    }
  }
  return merged;
}

export interface TseBioOptions {
  /** Conta casados/atualizáveis sem gravar (lê a base, não escreve). */
  dryRun?: boolean;
  reportPath?: string;
}

export async function backfillTseBio(year: number, options: TseBioOptions = {}) {
  assertElectionYear(year);
  const started = Date.now();
  const pool = getPgPool();
  const startId = Number(process.env.TSE_BIO_START_ID || process.env.TSE_2024_BIO_START_ID || 0);
  const endId = Number(process.env.TSE_BIO_END_ID || process.env.TSE_2024_BIO_END_ID || 0);
  const batchSize = Math.min(Math.max(Number(process.env.TSE_BIO_BATCH_SIZE || 500), 50), 2000);
  const source = `tse_consulta_cand_${year}`;
  const url = tseYearSources(year).consultaUrl;
  let updated = 0;
  try {
    const targets = (
      await pool.query<TargetPolitician>(
        `SELECT id, external_id, email, source_url, detail_json FROM politicians
          WHERE source = $1 AND external_id IS NOT NULL
            AND ($2::int = 0 OR id >= $2) AND ($3::int = 0 OR id <= $3)
          ORDER BY id ASC`,
        [source, startId, endId],
      )
    ).rows;
    const byExternalId = new Map(targets.map((row) => [row.external_id, row]));
    if (!byExternalId.size) {
      throw new Error(`Nenhum político TSE de ${year} na base; importe os eleitos antes do backfill bio`);
    }
    const response = await axios.get<ArrayBuffer>(url, {
      responseType: "arraybuffer",
      timeout: 300000,
      headers: { "User-Agent": "TransBrasil/1.0", Accept: "application/zip, application/octet-stream" },
      ...cappedAxiosConfig(350 * 1024 * 1024),
    });
    const zip = new AdmZip(Buffer.from(response.data));
    const entries = zip
      .getEntries()
      .filter((entry) => new RegExp(`^consulta_cand_${year}_[A-Z]{2}\\.csv$`, "i").test(entry.entryName));
    if (!entries.length) throw new Error(`Nenhum CSV estadual no consulta_cand_${year}.zip`);
    const records = new Map<string, TseBioFields>();
    for (const entry of entries) {
      if (entry.header.size > 200 * 1024 * 1024) continue;
      const lines = entry.getData().toString("latin1").split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) continue;
      const header = splitTseCsvLine(lines[0]);
      const index: Record<string, number> = Object.fromEntries(
        header.map((field, i) => [field.replace(/^"|"$/g, ""), i]),
      );
      if (!Number.isInteger(index.SQ_CANDIDATO)) continue;
      for (let i = 1; i < lines.length; i++) {
        const columns = splitTseCsvLine(lines[i]);
        const externalId = columns[index.SQ_CANDIDATO]?.trim();
        if (!externalId || !byExternalId.has(externalId)) continue;
        records.set(externalId, mapTseBioRow(columns, index));
      }
    }
    const matched = [...records.entries()];
    if (options.dryRun) {
      const report = {
        kind: "tse-bio", year, dryRun: true, collectedAt: new Date().toISOString(), sourceUrl: url,
        targets: byExternalId.size, matched: records.size,
        unmatchedTargets: byExternalId.size - records.size, updated: 0,
        durationMs: Date.now() - started,
      };
      if (options.reportPath) await writeJsonReport(options.reportPath, report);
      console.log(JSON.stringify(report, null, 2));
      return report;
    }
    for (let offset = 0; offset < matched.length; offset += batchSize) {
      const chunk = matched.slice(offset, offset + batchSize);
      const values: unknown[] = [];
      const tuples: string[] = [];
      for (const [externalId, bio] of chunk) {
        const target = byExternalId.get(externalId)!;
        const detail = mergeTseBioDetail(
          target.detail_json,
          tseBioDetailFragment(bio, year, target.source_url),
        );
        const base = values.length;
        values.push(target.id, meaningful(target.email) ? target.email : bio.email, JSON.stringify(detail));
        tuples.push(`($${base + 1}::bigint, $${base + 2}, $${base + 3}::jsonb)`);
      }
      await pool.query(
        `UPDATE politicians p
            SET email = COALESCE(NULLIF(p.email, ''), v.email),
                detail_json = v.detail_json,
                updated_at = now()
           FROM (VALUES ${tuples.join(",")}) AS v(id, email, detail_json)
          WHERE p.id = v.id`,
        values,
      );
      updated += chunk.length;
      console.log("[tse-bio] progresso", { year, updated, totalMatched: matched.length });
    }
    await pool.query(
      "INSERT INTO sync_state (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
      [
        `tse:bio:${year}`,
        JSON.stringify({ status: "ok", collectedAt: new Date().toISOString(), sourceUrl: url, targets: byExternalId.size, matched: records.size, updated }),
      ],
    );
    await bumpCacheNamespaceVersion("politicians");
    const report = {
      kind: "tse-bio", year, dryRun: false, collectedAt: new Date().toISOString(), sourceUrl: url,
      targets: byExternalId.size, matched: records.size,
      unmatchedTargets: byExternalId.size - records.size, updated,
      durationMs: Date.now() - started,
    };
    if (options.reportPath) await writeJsonReport(options.reportPath, report);
    console.log(JSON.stringify(report, null, 2));
    return report;
  } finally {
    // Pool/Redis são do processo chamador quando importado como biblioteca;
    // o CLI fecha no finally dele.
  }
}

if (
  process.argv[1]?.endsWith("backfillTse2024BiographicalFields.ts") &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const cli = parseBackfillCliArgs(process.argv.slice(2));
  assertKnownFlags(cli, ["ano"], "backfillTse2024BiographicalFields.ts [ano|--ano=AAAA] [--dry-run] [--report=path]");
  backfillTseBio(flagNumber(cli, "ano") ?? Number(cli.positional[0] || process.env.TSE_BIO_YEAR || "2024"), {
    dryRun: cli.dryRun,
    reportPath: cli.reportPath,
  })
    .catch((error) => {
      console.error("[tse-bio] erro fatal:", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await Promise.allSettled([closePgPool(), closeRedisClient()]);
    });
}
