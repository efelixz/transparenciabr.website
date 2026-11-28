import "dotenv/config";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { closePgPool, getPgPool } from "./client";
import { openRemoteZip } from "./remoteZip";
import { aggregateDonationStreams, selectReceiptFiles } from "./tseDonations";
import { bumpCacheNamespaceVersion, closeRedisClient } from "../cache/redis";

export async function importDonations(year: number) {
  if (!Number.isInteger(year) || year < 2002 || year > new Date().getFullYear() || year % 2 !== 0) throw new Error("Informe um ano eleitoral válido");
  const pool = getPgPool();
  const source = `tse_consulta_cand_${year}`;
  const politicians = await pool.query<{ id: string; external_id: string }>("SELECT id, external_id FROM politicians WHERE source = $1 AND external_id IS NOT NULL", [source]);
  if (!politicians.rows.length) throw new Error(`Importe os candidatos TSE de ${year} antes das receitas`);
  const sourceUrl = `https://cdn.tse.jus.br/estatistica/sead/odsele/prestacao_contas/prestacao_de_contas_eleitorais_candidatos_${year}.zip`;
  const zip = await openRemoteZip(sourceUrl);
  const files = selectReceiptFiles(zip.files, year);
  console.log(`[TSE] ${year}: processando ${files.length} partição(ões) de receitas em fluxo`);
  async function* inputs() {
    for (const file of files) {
      if (file.uncompressedSize > 6 * 1024 ** 3) throw new Error("Partição acima do limite de 6 GB");
      yield file.stream();
    }
  }
  const { summaries, rowsRead, duplicates } = await aggregateDonationStreams(inputs(), year, new Set(politicians.rows.map((row) => row.external_id)));
  if (!summaries.size) throw new Error("Nenhum candidato correspondente nas receitas; dados anteriores preservados");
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
  const report = { year, collectedAt, sourceUrl, partitions: files.map((file) => file.path), rowsRead, repeatedReceiptItemIds: duplicates, candidatesInDatabase: politicians.rows.length, candidatesWithReceipts: saved, candidatesWithoutMatchedReceipts: politicians.rows.length - saved };
  await mkdir("reports", { recursive: true });
  await writeFile(`reports/tse-donations-${year}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1]?.endsWith("importTseDonations.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  importDonations(Number(process.argv[2] || "2026"))
    .catch((error) => { console.error("[TSE receitas]", error.message); process.exitCode = 1; })
    .finally(async () => { await closePgPool(); await closeRedisClient(); });
}
