import "dotenv/config";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { closePgPool, getPgPool } from "./client";
import { openRemoteZip } from "./remoteZip";
import { aggregateAssetStreams, selectAssetFiles } from "./tseAssets";
import {
  assertElectionYear,
  assertKnownFlags,
  flagNumber,
  parseBackfillCliArgs,
  tseYearSources,
  writeJsonReport,
} from "./backfillPlan";
import { bumpCacheNamespaceVersion, closeRedisClient } from "../cache/redis";

/**
 * Bens declarados ao TSE por eleição.
 *
 * Grava o total em politician_assets (compatibilidade com a ficha atual) e o
 * detalhamento (itens, tipos, maiores bens) em politician_field_values com
 * field_key 'patrimonio_bens_detalhe', sem exigir migração de schema.
 * Snapshot completo: candidato da base sem bem no arquivo perde o registro
 * anterior deste coletor (não fica total velho fingindo atualidade), e
 * sync_state guarda cobertura da coleta. Só casa por SQ_CANDIDATO da mesma
 * eleição (source tse_consulta_cand_<ano>); político federal importado pela
 * Câmara/Senado não recebe bens até existir vínculo de identidade verificado
 * entre a pessoa e a candidatura — nunca casar por nome.
 */
export interface TseImportOptions {
  /** Busca/parseia/conta sem gravar; sem banco salvo matchWithDb. */
  dryRun?: boolean;
  /** Em dry-run, lê os candidatos da base (só leitura) para casar/não-casar. */
  matchWithDb?: boolean;
  maxRows?: number;
  reportPath?: string;
}

export async function importAssets(year: number, options: TseImportOptions = {}) {
  assertElectionYear(year);
  const started = Date.now();
  const pool = getPgPool();
  const source = `tse_consulta_cand_${year}`;
  const useDb = !options.dryRun || options.matchWithDb;
  const politicians = useDb
    ? await pool.query<{ id: string; external_id: string }>(
        "SELECT id, external_id FROM politicians WHERE source = $1 AND external_id IS NOT NULL",
        [source],
      )
    : { rows: [] as Array<{ id: string; external_id: string }> };
  if (useDb && !politicians.rows.length) throw new Error(`Importe os candidatos TSE de ${year} antes dos bens`);
  const sourceUrl = tseYearSources(year).bensUrl;
  const zip = await openRemoteZip(sourceUrl);
  const files = selectAssetFiles(zip.files, year);
  console.log(`[TSE] ${year}: processando bens declarados em fluxo`);
  async function* inputs() {
    for (const file of files) {
      if (file.uncompressedSize > 6 * 1024 ** 3) throw new Error("Arquivo de bens acima do limite de 6 GB");
      yield file.stream();
    }
  }
  const { summaries, rowsRead, coverage } = await aggregateAssetStreams(
    inputs(),
    year,
    useDb ? new Set(politicians.rows.map((row) => row.external_id)) : null,
    { maxRows: options.maxRows },
  );
  if (!summaries.size) throw new Error("Nenhum candidato correspondente nos bens; dados anteriores preservados");
  if (options.dryRun) {
    const report = {
      kind: "tse-bens", year, dryRun: true, truncated: coverage.truncated,
      collectedAt: new Date().toISOString(), sourceUrl,
      partitions: files.map((file) => file.path),
      rowsRead, coverage,
      candidatesInDatabase: useDb ? politicians.rows.length : null,
      candidatesWithAssets: useDb ? politicians.rows.filter((row) => summaries.has(row.external_id)).length : summaries.size,
      candidatesWithoutMatchedAssets: useDb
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
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`tse-assets-${year}`]);
    const matched = politicians.rows.filter((row) => summaries.has(row.external_id));
    const allIds = politicians.rows.map((row) => row.id);
    // Snapshot completo desta eleição substitui só o que este coletor gravou.
    await client.query(
      "DELETE FROM politician_assets WHERE asset_year = $1 AND politician_id = ANY($2::bigint[])",
      [year, allIds],
    );
    await client.query(
      `DELETE FROM politician_field_values
        WHERE field_key = 'patrimonio_bens_detalhe'
          AND split_part(source_url, '#', 1) = $1
          AND politician_id = ANY($2::bigint[])`,
      [sourceUrl, allIds],
    );
    for (let offset = 0; offset < matched.length; offset += 500) {
      const batch = matched.slice(offset, offset + 500);
      const totalValues: unknown[] = [];
      const totalTuples = batch.map((row) => {
        const index = totalValues.length;
        const summary = summaries.get(row.external_id)!;
        totalValues.push(row.id, year, summary.totalCents / 100, `${sourceUrl}#${row.external_id}`);
        return `($${index + 1}::bigint, $${index + 2}::int, $${index + 3}::numeric, $${index + 4})`;
      });
      await client.query(
        `INSERT INTO politician_assets (politician_id, asset_year, declared_total, source_url) VALUES ${totalTuples.join(",")}`,
        totalValues,
      );
      const detailValues: unknown[] = [];
      const detailTuples = batch.map((row) => {
        const index = detailValues.length;
        detailValues.push(
          row.id,
          JSON.stringify({ ...summaries.get(row.external_id), collectedAt, sourceUrl }),
          `${sourceUrl}#${row.external_id}`,
        );
        return `($${index + 1}::bigint, 'patrimonio_bens_detalhe', $${index + 2}::jsonb, 'TSE — bens declarados', $${index + 3}, 'official', 'A', now(), now())`;
      });
      await client.query(
        `INSERT INTO politician_field_values (politician_id, field_key, field_value_json, source_name, source_url, source_type, source_tier, collected_at, updated_at)
         VALUES ${detailTuples.join(",")}
         ON CONFLICT (politician_id, field_key, source_url) DO UPDATE SET field_value_json = EXCLUDED.field_value_json, collected_at = EXCLUDED.collected_at, updated_at = EXCLUDED.updated_at`,
        detailValues,
      );
      saved += batch.length;
    }
    await client.query(
      "INSERT INTO sync_state (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
      [
        `tse:assets:${year}`,
        JSON.stringify({ status: "ok", collectedAt, sourceUrl, matched: saved, rowsRead, candidatesInDatabase: politicians.rows.length }),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  await bumpCacheNamespaceVersion("politicians");
  const report = {
    kind: "tse-bens",
    year,
    dryRun: false,
    truncated: false,
    collectedAt,
    sourceUrl,
    partitions: files.map((file) => file.path),
    rowsRead,
    coverage,
    candidatesInDatabase: politicians.rows.length,
    candidatesWithAssets: saved,
    candidatesWithoutMatchedAssets: politicians.rows.length - saved,
    durationMs: Date.now() - started,
  };
  await mkdir("reports", { recursive: true });
  await writeFile(options.reportPath ?? `reports/tse-assets-${year}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1]?.endsWith("importTseAssets.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cli = parseBackfillCliArgs(process.argv.slice(2));
  assertKnownFlags(cli, ["ano"], "importTseAssets.ts [ano|--ano=AAAA] [--dry-run] [--casar-com-banco] [--max-rows=N] [--report=path]");
  importAssets(flagNumber(cli, "ano") ?? Number(cli.positional[0] || "2024"), {
    dryRun: cli.dryRun,
    matchWithDb: cli.flags["casar-com-banco"] === true,
    maxRows: cli.maxRows,
    reportPath: cli.reportPath,
  })
    .catch((error) => {
      console.error("[TSE bens]", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePgPool();
      await closeRedisClient();
    });
}
