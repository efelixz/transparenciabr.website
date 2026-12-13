import axios from "axios";
import { getPgPool } from "./client";
import { cappedAxiosConfig } from "../security/safeUrl";

/**
 * Script de integração com News API e RSS para monitoramento de notícias de políticos.
 * Objetivo: Alimentar a tabela politician_news e gerar insights no dossiê.
 */

const NEWS_API_KEY = process.env.NEWS_API_KEY;
const NEWS_API_URL = "https://newsapi.org/v2/everything";

export async function importPoliticianNews() {
  if (!NEWS_API_KEY) {
    console.warn("[news] NEWS_API_KEY não configurada. Usando modo de simulação/RSS público.");
  }

  console.log("[news] Iniciando coleta de notícias...");
  const pool = getPgPool();

  try {
    // 1. Buscar políticos ativos ou notáveis para monitoramento
    const politicians = await pool.query<{id: number, slug: string, display_name: string}>(`
      SELECT id, slug, display_name 
      FROM politicians 
      WHERE current_status IN ('Em exercício', 'Eleito') 
      OR source = 'notable_seed'
      LIMIT 20
    `);

    for (const p of politicians.rows) {
      console.log(`[news] Buscando notícias para: ${p.display_name}`);

      try {
        let articles: Array<{ title?: string; url?: string; source?: { name?: string }; publishedAt?: string }> = [];

        if (NEWS_API_KEY) {
          // Opção A: NewsAPI (Pago/Freemium)
          const response = await axios.get(NEWS_API_URL, {
            params: {
              q: `"${p.display_name}"`,
              language: 'pt',
              sortBy: 'publishedAt',
              pageSize: 5,
              apiKey: NEWS_API_KEY
            },
            timeout: 10000,
            ...cappedAxiosConfig(5 * 1024 * 1024)
          });
          articles = response.data?.articles || [];
        } else {
          // Opção B: Simulação/Fallback Google News RSS (Simplificado para o exemplo)
          // Em produção usaríamos um parser de RSS real (ex: rss-parser)
          console.log(`[news] [simulacao] Simulando busca RSS para ${p.display_name}`);
        }

        for (const art of articles) {
          await pool.query(`
            INSERT INTO politician_news (
              politician_id, title, url, publisher, published_at, relevance_score, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
            ON CONFLICT DO NOTHING
          `, [
            p.id,
            art.title,
            art.url,
            art.source?.name || "News",
            art.publishedAt,
            0.8 // Relevância padrão para busca exata
          ]);
        }

        // 2. Atualizar o cache JSON no registro do político para acesso rápido
        const latestNews = await pool.query(`
          SELECT title, url, publisher, published_at 
          FROM politician_news 
          WHERE politician_id = $1 
          ORDER BY published_at DESC 
          LIMIT 10
        `, [p.id]);

        await pool.query(`
          UPDATE politicians 
          SET latest_news_json = $1::jsonb, updated_at = NOW() 
          WHERE id = $2
        `, [JSON.stringify(latestNews.rows), p.id]);

      } catch (err) {
        console.error(`[news] Erro ao processar notícias para ${p.display_name}:`, err instanceof Error ? err.message : err);
      }

      // Evitar bloqueio de rate limit
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    console.log("[news] Coleta de notícias concluída.");
  } catch (error) {
    console.error("[news] Erro fatal na integração de notícias:", error);
  }
}

if (require.main === module) {
  importPoliticianNews().then(() => process.exit(0));
}
