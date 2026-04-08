import axios from "axios";
import { getPgPool } from "./client";

/**
 * Script de integração com o DataJud (CNJ) - Modelo para consulta de processos
 * Objetivo: Identificar processos judiciais vinculados aos políticos pesquisados.
 */

const DATAJUD_BASE_URL = "https://api-publica.datajud.cnj.jus.br/api/v1/publica";
const DATAJUD_API_KEY = process.env.DATAJUD_API_KEY;

export async function importDataJudEvents() {
  if (!DATAJUD_API_KEY) {
    console.warn("[datajud] DATAJUD_API_KEY não configurada no .env. Pulando integração.");
    return;
  }

  console.log("[datajud] Iniciando varredura judicial DataJud...");
  const pool = getPgPool();

  try {
    // 1. Buscar CPFs de políticos ativos para consulta judicial nominal ou por documento
    const politicians = await pool.query<{id: number, full_name: string, cpf?: string}>(`
      SELECT id, full_name, (detail_json->>'cpf') as cpf
      FROM politicians
      LIMIT 50
    `);

    for (const p of politicians.rows) {
      if (!p.full_name) continue;

      console.log(`[datajud] Consultando processos para ${p.full_name}`);

      // 2. Montar consulta JSON para DataJud (exemplo baseado em nome de parte)
      const query = {
        query: {
          match: {
            "nomeParte": p.full_name
          }
        },
        size: 10
      };

      try {
        const response = await axios.post(DATAJUD_BASE_URL, query, {
          headers: {
            "Authorization": `ApiKey ${DATAJUD_API_KEY}`,
            "Content-Type": "application/json"
          },
          timeout: 10000
        });

        const processos = response.data?.hits?.hits || [];

        for (const proc of processos) {
          const pData = proc._source;
          const status = pData.movimentos?.[0]?.nome || "Em andamento";
          const summary = `Processo ${pData.numeroProcesso} identificado no DataJud. Tribunal: ${pData.tribunal}. Classe: ${pData.classe}. Status: ${status}`;
          
          await pool.query(`
            INSERT INTO politician_legal_events (
              politician_id, case_number, court_name, event_type, status, summary, severity_score, source_name, source_url, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            ON CONFLICT (politician_id, case_number) DO NOTHING
          `, [
            p.id,
            pData.numeroProcesso,
            pData.tribunal,
            'PROCESSO',
            status,
            summary,
            0.6,
            'DataJud CNJ',
            'https://painel.cnj.jus.br/estatisticas/datajud'
          ]);
        }
      } catch (err) {
        console.error(`[datajud] Erro ao consultar processos para ${p.full_name}:`, err instanceof Error ? err.message : err);
      }

      await new Promise(resolve => setTimeout(resolve, 500));
    }
  } catch (error) {
    console.error("[datajud] Erro fatal na integração:", error);
  }
}

import { fileURLToPath } from "url";
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  importDataJudEvents().then(() => process.exit(0));
}
