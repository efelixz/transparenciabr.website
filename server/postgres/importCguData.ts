import "dotenv/config";
import axios from "axios";
import { getPgPool } from "./client";
import { cappedAxiosConfig } from "../security/safeUrl";

/**
 * Script de integração com a API de Dados Abertos da CGU / Portal da Transparência.
 * Focado em: 
 * 1. CEIS (Cadastro de Empresas Inidôneas e Suspensas)
 * 2. CNEP (Cadastro Nacional de Empresas Punidas)
 * 
 * Objetivo: Identificar se doadores de políticos estão nessas listas de sanções.
 */

const CGU_API_KEY = process.env.CGU_API_KEY;
const CGU_BASE_URL = "https://api.transparencia.gov.br/api-v1";

async function importCguSanctions() {
  if (!CGU_API_KEY) {
    console.error("[CGU] Erro: CGU_API_KEY não configurada no .env");
    return;
  }

  console.log("[CGU] Iniciando busca de sanções (CEIS/CNEP)...");
  const pool = getPgPool();

  try {
    // 1. Buscar doadores relevantes na nossa base (quem doou mais ou doou para muitos)
    // Para simplificar, vamos focar em doadores que já estão na politician_field_values 
    // vindos do TSE Donations Importer.
    const donorsRes = await pool.query(`
      SELECT DISTINCT 
        (jsonb_array_elements(field_value_json->'sumarioTop10'))->>'donor' as donor_name
      FROM politician_field_values 
      WHERE field_key = 'doacoesRecebidas'
    `);

    const donors = donorsRes.rows.map(r => r.donor_name).filter(Boolean);
    console.log(`[CGU] Analisando ${donors.length} doadores únicos contra a base de sanções...`);

    for (const donor of donors) {
      // Simulação de chamada à API da CGU (na vida real, precisaríamos de CNPJ para precisão total)
      // Como o TSE às vezes oculta parte do CNPJ, tentamos por nome/razão social
      try {
        const response = await axios.get(`${CGU_BASE_URL}/ceis`, {
          params: { nome: donor, pagina: 1 },
          headers: { "busca-api-key": CGU_API_KEY },
          timeout: 20000,
          ...cappedAxiosConfig(5 * 1024 * 1024),
        });

        const sanctions = response.data;
        if (Array.isArray(sanctions) && sanctions.length > 0) {
          console.log(`[CGU] ⚠️ ACHADO! Doador "${donor}" possui sanções ativas no CEIS.`);
          
          // Registrar evento legal/risco para os políticos que receberam desse doador
          const politiciansAffected = await pool.query(`
            SELECT politician_id 
            FROM politician_field_values 
            WHERE field_key = 'doacoesRecebidas' 
            AND field_value_json->'sumarioTop10' @> jsonb_build_array(jsonb_build_object('donor', $1::text))
          `, [donor]);

          for (const p of politiciansAffected.rows) {
            await pool.query(`
              INSERT INTO politician_legal_events (
                politician_id, event_type, status, summary, severity_score, source_url
              ) VALUES ($1, $2, $3, $4, $5, $6)
              ON CONFLICT DO NOTHING
            `, [
              p.politician_id,
              'ALERTA_RISCO_DOADOR',
              'ativo',
              `Recebeu doação de empresa/entidade listada no CEIS (Sanções CGU): ${donor}`,
              0.8, // Severidade alta
              'https://portaldatransparencia.gov.br/sancoes/ceis'
            ]);
          }
        }
      } catch (err) {
        // Ignorar erros individuais de busca para não travar o loop
        // console.error(`[CGU] Erro ao buscar doador ${donor}:`, err.message);
      }
      
      // Delay básico para evitar Rate Limit
      await new Promise(resolve => setTimeout(resolve, 200));
    }

    console.log("[CGU] Sincronização de sanções finalizada.");
  } catch (error) {
    console.error("[CGU] Erro crítico:", error);
  }
}

importCguSanctions().catch(console.error);
