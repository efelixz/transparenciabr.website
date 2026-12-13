import axios from "axios";
import { getPgPool } from "./client";
import { cappedAxiosConfig } from "../security/safeUrl";

/**
 * Script de integração com a API do Tesouro (SICONFI) e IBGE.
 * Objetivo: Alimentar indicadores macro por estado (Fase 5.3).
 * SICONFI: Sistema de Informações Contábeis e Fiscais do Setor Público Brasileiro.
 */

const STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

export async function importRegionalIndicators() {
  console.log("[regional] Iniciando coleta de indicadores macro (SICONFI)...");
  const pool = getPgPool();

  const currentYear = new Date().getFullYear();
  const yearToFetch = currentYear - 1; // Dados consolidados do ano anterior

  for (const uf of STATES) {
    try {
      console.log(`[regional] Buscando despesas SICONFI para ${uf} (Ano: ${yearToFetch})...`);

      // 1. SICONFI - Despesas por Função (Saúde: 10, Educação: 12)
      // Endpoint: DCA (Dados Contábeis Anuais) - Tabela I-C
      const siconfiUrl = `https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio=${yearToFetch}&no_ente=${uf}&id_tabela=I-C`;
      
      const response = await axios.get(siconfiUrl, { timeout: 15000, ...cappedAxiosConfig(16 * 1024 * 1024) });
      const items = response.data?.items || [];

      // Mapear funções básicas
      const findValue = (funcCode: string) => {
        const item = items.find((i: any) => i.coluna.includes("Despesas Liquidadas") && i.conta.startsWith(funcCode));
        return item ? parseFloat(item.valor) : 0;
      };

      const regionalStats = {
        ano: yearToFetch,
        uf,
        gastos: {
          saude: findValue("10 - Saúde"),
          educacao: findValue("12 - Educação"),
          seguranca: findValue("06 - Segurança Pública"),
          saneamento: findValue("17 - Saneamento")
        },
        fonte: "Tesouro Nacional (SICONFI)",
        fetched_at: new Date().toISOString()
      };

      // 2. Persistir no banco de dados
      await pool.query(`
        INSERT INTO sync_state (key, value, updated_at)
        VALUES ($1, $2, NOW())
        ON CONFLICT (key) DO UPDATE SET
          value = EXCLUDED.value,
          updated_at = NOW()
      `, [`regional_stats_${uf}`, JSON.stringify(regionalStats)]);

      console.log(`[regional] ✓ ${uf} processado.`);
      
      // Pequeno delay para evitar rate limit da API do Tesouro
      await new Promise(r => setTimeout(r, 800));

    } catch (err) {
      console.error(`[regional] Erro processando ${uf}:`, err instanceof Error ? err.message : err);
    }
  }

  console.log("[regional] Sincronização SICONFI finalizada.");
}

import { fileURLToPath } from "url";
if (process.argv[1]?.endsWith("importRegionalData.ts") && fileURLToPath(import.meta.url) === process.argv[1]) {
  importRegionalIndicators().then(() => process.exit(0));
}
