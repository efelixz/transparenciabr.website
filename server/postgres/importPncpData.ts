import axios from "axios";
import { getPgPool } from "./client";
import { fileURLToPath } from "url";

const PNCP_BASE_URL = "https://pncp.gov.br/api/pncp/v1";

/**
 * Script de integração com o PNCP (Portal Nacional de Contratações Públicas)
 * Objetivo: Identificar contratos públicos onde sócios de empresas que doaram para políticos 
 * ou os próprios políticos (via CPF/CNPJ de interesse) aparecem como contratados.
 */

export async function importPncpContracts() {
  console.log("[pncp] Iniciando varredura de contratos...");
  const pool = getPgPool();

  try {
    // 1. Buscar CPFs/CNPJs de interesse vinculados aos políticos (doadores, empresas, etc)
    // Na Fase 3 baseamos isso nos field_values que contenham identificadores
    const targetsRes = await pool.query<{politician_id: number, value: string}>(`
      SELECT politician_id, field_value_json->>'value' as value
      FROM politician_field_values
      WHERE field_key IN ('doador_cnpj', 'empresa_vinculada_cnpj')
      AND field_value_json->>'value' IS NOT NULL
      LIMIT 100
    `);

    for (const target of targetsRes.rows) {
      const cnpj = target.value.replace(/[^0-9]/g, '');
      if (!cnpj) continue;

      console.log(`[pncp] Verificando contratos para CNPJ: ${cnpj}`);

      // 2. Consultar PNCP por fornecedor
      // Nota: A API do PNCP é complexa, usamos o endpoint de consulta de contratos por fornecedor se disponível
      // ou filtramos a partir de uma busca geral. Exemplo simplificado de busca de contratos recentes:
      try {
        const response = await axios.get(`${PNCP_BASE_URL}/contratos`, {
          params: {
            cnpjFornecedor: cnpj,
            pagina: 1,
            tamanhoPagina: 10
          },
          timeout: 10000
        });

        const contratos = response.data?.data || [];
        
        for (const contrato of contratos) {
          // 3. Registrar evento legal/risco se houver contrato relevante
          const caseNumber = `${contrato.numeroContrato}/${contrato.anoContrato}`;
          const summary = `Contrato identificado no PNCP: ${contrato.objetoContrato}. Valor: R$ ${contrato.valorInicial || 0}. Órgão: ${contrato.orgaoEntidade?.razaoSocial || 'Órgão não listado'}`;
          
          await pool.query(`
            INSERT INTO politician_legal_events (
              politician_id, case_number, court_name, event_type, status, summary, severity_score, source_name, source_url, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            ON CONFLICT (politician_id, case_number) DO NOTHING
          `, [
            target.politician_id,
            caseNumber,
            contrato.orgaoEntidade?.razaoSocial || 'PNCP',
            'CONTRATO',
            'ativo',
            summary,
            0.5, 
            'PNCP Contratos',
            contrato.linkPncp || `https://pncp.gov.br/app/contratos/${contrato.orgaoEntidade?.cnpj || ''}/${contrato.anoContrato}/${contrato.numeroContrato}`
          ]);
        }
      } catch (err) {
        console.error(`[pncp] Erro ao consultar CNPJ ${cnpj}:`, err instanceof Error ? err.message : err);
      }

      // Throttle para respeitar rate limits
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.log("[pncp] Varredura concluída.");
  } catch (error) {
    console.error("[pncp] Erro fatal na integração:", error);
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  importPncpContracts().then(() => process.exit(0));
}
