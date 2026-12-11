import "dotenv/config";
/**
 * Carga completa do RREO (Anexo 01, receitas) dos 27 estados, por exercício e bimestre.
 * Uso: pnpm db:pg:import:rreo-estados
 *
 * É retomável: lotes já gravados como "ok" ou "vazio" são pulados. Lotes com "erro" são
 * tentados de novo. Cada lote (estado + exercício + bimestre) é gravado em uma transação.
 */
import { closePgPool, getPgPool } from "./client";
import { fetchRreo } from "../fiscal/siconfi";

export const UF_IBGE_CODES: Array<{ uf: string; code: number }> = [
  { uf: "RO", code: 11 }, { uf: "AC", code: 12 }, { uf: "AM", code: 13 }, { uf: "RR", code: 14 },
  { uf: "PA", code: 15 }, { uf: "AP", code: 16 }, { uf: "TO", code: 17 }, { uf: "MA", code: 21 },
  { uf: "PI", code: 22 }, { uf: "CE", code: 23 }, { uf: "RN", code: 24 }, { uf: "PB", code: 25 },
  { uf: "PE", code: 26 }, { uf: "AL", code: 27 }, { uf: "SE", code: 28 }, { uf: "BA", code: 29 },
  { uf: "MG", code: 31 }, { uf: "ES", code: 32 }, { uf: "RJ", code: 33 }, { uf: "SP", code: 35 },
  { uf: "PR", code: 41 }, { uf: "SC", code: 42 }, { uf: "RS", code: 43 }, { uf: "MS", code: 50 },
  { uf: "MT", code: 51 }, { uf: "GO", code: 52 }, { uf: "DF", code: 53 },
];

export const YEARS = [2024, 2025, 2026];
export const PERIODS = [1, 2, 3, 4, 5, 6];
export const ANNEX = "RREO-Anexo 01";

async function run() {
  const pool = getPgPool();
  const done = new Set<string>();
  const existing = await pool.query("SELECT ibge_code, exercicio, periodo, anexo FROM siconfi_rreo_batches WHERE status IN ('ok','vazio')");
  for (const row of existing.rows) done.add(`${row.ibge_code}|${row.exercicio}|${row.periodo}|${row.anexo}`);

  const total = UF_IBGE_CODES.length * YEARS.length * PERIODS.length;
  let index = 0;
  let saved = 0;
  let failed = 0;
  for (const { uf, code } of UF_IBGE_CODES) {
    for (const exercicio of YEARS) {
      for (const periodo of PERIODS) {
        index += 1;
        const key = `${code}|${exercicio}|${periodo}|${ANNEX}`;
        if (done.has(key)) continue;
        const client = await pool.connect();
        try {
          const rows = await fetchRreo({ year: exercicio, period: periodo, ibgeCode: code, sphere: "E", annex: ANNEX });
          await client.query("BEGIN");
          await client.query("DELETE FROM siconfi_rreo_lines WHERE ibge_code=$1 AND exercicio=$2 AND periodo=$3 AND anexo=$4", [code, exercicio, periodo, ANNEX]);
          for (const row of rows) {
            await client.query(
              `INSERT INTO siconfi_rreo_lines (ibge_code, uf, exercicio, periodo, anexo, rotulo, coluna, cod_conta, conta, valor)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
              [code, uf, exercicio, periodo, ANNEX, row.rotulo ?? "", row.coluna, row.cod_conta, row.conta, row.valor],
            );
          }
          const status = rows.length > 0 ? "ok" : "vazio";
          await client.query(
            `INSERT INTO siconfi_rreo_batches (ibge_code, exercicio, periodo, anexo, status, line_count, detail)
             VALUES ($1,$2,$3,$4,$5,$6,'')
             ON CONFLICT (ibge_code, exercicio, periodo, anexo) DO UPDATE SET status=EXCLUDED.status, line_count=EXCLUDED.line_count, detail='', collected_at=now()`,
            [code, exercicio, periodo, ANNEX, status, rows.length],
          );
          await client.query("COMMIT");
          saved += rows.length;
          console.log(`[rreo] ${index}/${total} ${uf} ${exercicio}/${periodo}: ${status} (${rows.length} linhas)`);
          await new Promise((resolve) => setTimeout(resolve, 1500));
        } catch (error) {
          await client.query("ROLLBACK").catch(() => undefined);
          failed += 1;
          const detail = (error as Error).message.slice(0, 300);
          await pool.query(
            `INSERT INTO siconfi_rreo_batches (ibge_code, exercicio, periodo, anexo, status, line_count, detail)
             VALUES ($1,$2,$3,$4,'erro',0,$5)
             ON CONFLICT (ibge_code, exercicio, periodo, anexo) DO UPDATE SET status='erro', detail=EXCLUDED.detail, collected_at=now()`,
            [code, exercicio, periodo, ANNEX, detail],
          );
          console.error(`[rreo] ${index}/${total} ${uf} ${exercicio}/${periodo}: erro: ${detail}`);
          await new Promise((resolve) => setTimeout(resolve, 10_000));
        } finally {
          client.release();
        }
      }
    }
  }
  console.log(`[rreo] concluído. Linhas gravadas nesta execução: ${saved}. Lotes com erro: ${failed}.`);
}

if (process.argv[1]?.includes("backfillRreo")) {
  run()
    .catch((error) => { console.error("[rreo] falha:", (error as Error).message); process.exitCode = 1; })
    .finally(() => { void closePgPool(); });
}
