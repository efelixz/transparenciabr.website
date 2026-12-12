import "dotenv/config";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { closePgPool, getPgPool } from "./client";
import { openRemoteZip } from "./remoteZip";
import { aggregateDonationStreams, selectReceiptFiles } from "./tseDonations";
import type { TseImportOptions } from "./importTseAssets";
import {
  assertElectionYear,
  assertKnownFlags,
  flagNumber,
  parseBackfillCliArgs,
  tseYearSources,
  writeJsonReport,
} from "./backfillPlan";
import { bumpCacheNamespaceVersion, closeRedisClient } from "../cache/redis";

export async function importDonations(year: number, options: TseImportOptions = {}) {
  assertElectionYear(year);
  const started = Date.now();
  const pool = getPgPool();
  const source = `tse_consulta_cand_${year}`;
  const useDb = !options.dryRun || options.matchWithDb;
  const politicians = useDb
    ? await pool.query<{ id: string; external_id: string }>("SELECT id, external_id FROM politicians WHERE source = $1 AND external_id IS NOT NULL", [source])
    : { rows: [] as Array<{ id: string; external_id: string }> };
  if (useDb && !politicians.rows.length) throw new Error(`Importe os candidatos TSE de ${year} antes das receitas`);
  const sourceUrl = tseYearSources(year).prestacaoUrl;
  const zip = await openRemoteZip(sourceUrl);
  const files = selectReceiptFiles(zip.files, year);
  console.log(`[TSE] ${year}: processando ${files.length} partição(ões) de receitas em fluxo`);
  async function* inputs() {
    for (const file of files) {
      if (file.uncompressedSize > 6 * 1024 ** 3) throw new Error("Partição acima do limite de 6 GB");
      yield file.stream();
    }
  }
  const { summaries, rowsRead, duplicates, coverage } = await aggregateDonationStreams(
    inputs(), year,
    useDb ? new Set(politicians.rows.map((row) => row.external_id)) : null,
    { maxRows: options.maxRows },
  );
  if (!summaries.size) throw new Error("Nenhum candidato correspondente nas receitas; dados anteriores preservados");
  if (options.dryRun) {
    const report = {
      kind: "tse-doacoes", year, dryRun: true, truncated: coverage.truncated,
      collectedAt: new Date().toISOString(), sourceUrl,
      partitions: files.map((file) => file.path),
      rowsRead, repeatedReceiptItemIds: duplicates, coverage,
      candidatesInDatabase: useDb ? politicians.rows.length : null,
      candidatesWithReceipts: useDb ? politicians.rows.filter((row) => summaries.has(row.external_id)).length : summaries.size,
      candidatesWithoutMatchedReceipts: useDb
        ? politicians.rows.filter((row) => !summaries.has(row.external_id)).length
        : null,
      durationMs: Date.now() - started,
    };
    if (options.reportPath) await writeJsonReport(options.reportPath, report);
    console.log(JSON.stringify(report, null, 2));
    return report;
  }
  if (coverage.truncated) throw new Error("Amostra truncada (--max-rows) não pode ser gravada como snapshot");
  const client = await pool.connect();
  const collectedAt = new Date().toISOString();
  let saved = 0;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`tse-donations-${year}`]);
    for (let offset = 0; offset < politicians.rows.length; offset += 500) {
      const batch = politicians.rows.slice(offset, offset + 500).filter((row) => summaries.has(row.external_id));
      if (!batch.length) continue;
      const values: unknown[] = [];
      const tuples = batch.map((row) => {
        const index = values.length;
        values.push(row.id, JSON.stringify({ ...summaries.get(row.external_id), collectedAt, sourceUrl }), `${sourceUrl}#${row.external_id}`);
        return `($${index + 1}::bigint, 'doacoes_recebidas', $${index + 2}::jsonb, 'TSE — receitas declaradas', $${index + 3}, 'official', 'A', now(), now())`;
      });
      await client.query(`INSERT INTO politician_field_values (politician_id, field_key, field_value_json, source_name, source_url, source_type, source_tier, collected_at, updated_at)
        VALUES ${tuples.join(",")}
        ON CONFLICT (politician_id, field_key, source_url) DO UPDATE SET field_value_json = EXCLUDED.field_value_json, collected_at = EXCLUDED.collected_at, updated_at = EXCLUDED.updated_at`, values);
      saved += batch.length;
    }
    const missing = politicians.rows.filter((row) => !summaries.has(row.external_id)).map((row) => row.id);
    // A complete source snapshot supersedes only this collector's previous results.
    if (missing.length) await client.query(`DELETE FROM politician_field_values WHERE field_key = 'doacoes_recebidas' AND split_part(source_url, '#', 1) = $1 AND politician_id = ANY($2::bigint[])`, [sourceUrl, missing]);
    await client.query("INSERT INTO sync_state (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [`tse:donations:${year}`, JSON.stringify({ status: "ok", collectedAt, sourceUrl, matched: saved, rowsRead })]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  await bumpCacheNamespaceVersion("politicians");
  const report = { kind: "tse-doacoes", year, dryRun: false, truncated: false, collectedAt, sourceUrl, partitions: files.map((file) => file.path), rowsRead, repeatedReceiptItemIds: duplicates, coverage, candidatesInDatabase: politicians.rows.length, candidatesWithReceipts: saved, candidatesWithoutMatchedReceipts: politicians.rows.length - saved, durationMs: Date.now() - started };
  await mkdir("reports", { recursive: true });
  await writeFile(options.reportPath ?? `reports/tse-donations-${year}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1]?.endsWith("importTseDonations.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cli = parseBackfillCliArgs(process.argv.slice(2));
  assertKnownFlags(cli, ["ano"], "importTseDonations.ts [ano|--ano=AAAA] [--dry-run] [--casar-com-banco] [--max-rows=N] [--report=path]");
  importDonations(flagNumber(cli, "ano") ?? Number(cli.positional[0] || "2026"), {
    dryRun: cli.dryRun,
    matchWithDb: cli.flags["casar-com-banco"] === true,
    maxRows: cli.maxRows,
    reportPath: cli.reportPath,
  })
    .catch((error) => { console.error("[TSE receitas]", error.message); process.exitCode = 1; })
    .finally(async () => { await closePgPool(); await closeRedisClient(); });
}
