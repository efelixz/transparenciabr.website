import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { closePgPool, getPgPool } from "./client";

async function run() {
  const pool = getPgPool();
  try {
    const tables = ["politicians", "legislative_matters", "legislative_votes", "scandals", "politician_assets", "politician_field_values", "politician_legal_events", "elected_offices_current", "public_contracts"];
    const coverage: Record<string, number | null> = {};
    for (const table of tables) {
      const exists = await pool.query("SELECT to_regclass($1) AS name", [table]);
      coverage[table] = exists.rows[0].name ? Number((await pool.query(`SELECT count(*) FROM ${table}`)).rows[0].count) : null;
    }
    const politicians = await pool.query(`SELECT source, source_house, count(*)::int AS records, max(updated_at) AS last_collected_at FROM politicians GROUP BY source, source_house ORDER BY source`);
    const legislative = await pool.query(`SELECT house, count(*)::int AS records, min(presentation_date) AS oldest_presentation, max(presentation_date) AS newest_presentation, max(updated_at) AS last_collected_at FROM legislative_matters GROUP BY house`);
    const indicators = await pool.query(`SELECT label, atual, atualizado_em AS last_collected_at, fonte_nome, fonte_link FROM indicadores_economicos ORDER BY label`);
    const legacyPasswords = Number((await pool.query("SELECT count(*) FROM users WHERE password_hash NOT LIKE 'scrypt$%'")).rows[0].count);
    const report = {
      generatedAt: new Date().toISOString(),
      coverage,
      assetCoverage: (await pool.query("SELECT asset_year, count(*)::int AS records FROM politician_assets GROUP BY asset_year ORDER BY asset_year")).rows,
      donationCoverage: Number((await pool.query("SELECT count(*) FROM politician_field_values WHERE field_key IN ('doacoesRecebidas', 'doacoes_recebidas')")).rows[0].count),
      donationCoverageBySource: (await pool.query(`SELECT p.source, count(*)::int AS records, max(v.collected_at) AS last_collected_at FROM politician_field_values v JOIN politicians p ON p.id = v.politician_id WHERE v.field_key = 'doacoes_recebidas' GROUP BY p.source ORDER BY p.source`)).rows,
      collectionSnapshots: (await pool.query(`SELECT key, value::jsonb AS snapshot FROM sync_state WHERE key LIKE 'assembly:%' OR key LIKE 'tse:donations:%' OR key IN ('pncp:contracts','datajud:cases') ORDER BY key`)).rows,
      politicians: politicians.rows, legislative: legislative.rows, indicators: indicators.rows,
      legacyPasswordAccountsRequiringReset: legacyPasswords,
      limitations: [
        "Coleta recente não significa cobertura histórica completa nem confirmação editorial de alegações.",
        "Importador legislativo cobre no máximo 1.000 proposições recentes da Câmara e 500 matérias do Senado por execução.",
        "Importador federal de votos consulta 200 matérias por execução; importador novo do Senado cobre os últimos 90 dias. Ausência de votos importados não comprova ausência de votação.",
        "Assembleias: Minas Gerais e Amazonas integrados por identificadores oficiais; demais estados ainda não implementados. Registros TSE não são fundidos por nome aos registros da assembleia.",
        "Receitas TSE de 2024 e 2026 foram agregadas apenas para candidaturas já importadas. Ausência de correspondência não significa receita zero. Dados declarados não equivalem à aprovação das contas.",
        "PNCP possui catálogo próprio, sem atribuição automática de risco. Vínculos empresariais e referências DataJud exigem revisão documental; a chave DataJud deve ser configurada.",
      ],
    };
    await mkdir("reports", { recursive: true });
    await writeFile("reports/data-audit.json", JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await closePgPool(); }
}
run().catch((error) => { console.error("[data-audit]", error.message); process.exitCode = 1; });
