import axios from "axios";
import { getPgPool } from "./client";
import { cappedAxiosConfig } from "../security/safeUrl";

/**
 * Coleta de notícias por político (aba Notícias do perfil).
 *
 * Caminho executável pós-deploy (docs/OPERACAO_MONITORAMENTO_NOTICIAS.md):
 *   pnpm db:pg:import:news [limite] [slug]
 *
 * Sem NEWS_API_KEY usa o RSS público do Google Notícias (coleta real —
 * a versão anterior "simulava" e não gravava nada, deixando a aba vazia).
 * Idempotente: politician_news não tem unique constraint, então a
 * inserção deduplica por (politician_id, url) com NOT EXISTS.
 * Notícia indexada não comprova acusação; só título/link/veículo/data
 * da fonte são gravados, sem inferência.
 */

const NEWS_API_KEY = process.env.NEWS_API_KEY;
const NEWS_API_URL = "https://newsapi.org/v2/everything";
const FETCH_TIMEOUT_MS = 10_000;

export interface PoliticianNewsArticle {
  title: string;
  url: string;
  publisher: string;
  publishedAt: string | null;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

/** Parser linear do RSS do Google Notícias (sem regex quadrática). */
export function parseGoogleNewsRss(xml: string, maxItems = 10): PoliticianNewsArticle[] {
  const articles: PoliticianNewsArticle[] = [];
  let cursor = 0;
  while (articles.length < maxItems) {
    const start = xml.indexOf("<item>", cursor);
    if (start < 0) break;
    const end = xml.indexOf("</item>", start + 6);
    if (end < 0) break;
    const block = end - start <= 128_000 ? xml.slice(start + 6, end) : "";
    cursor = end + 7;
    if (!block) continue;
    const get = (tag: string) =>
      decodeXmlEntities(block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1] ?? "");
    const title = get("title");
    const url = get("link");
    let urlOk = false;
    try {
      const parsed = new URL(url);
      urlOk = parsed.protocol === "https:" && !parsed.username && !parsed.password;
    } catch { urlOk = false; }
    if (!title || !urlOk) continue;
    const pubDate = get("pubDate");
    const published = pubDate ? new Date(pubDate) : null;
    articles.push({
      title: title.slice(0, 500),
      url,
      publisher: get("source") || "Google Notícias",
      publishedAt: published && !Number.isNaN(published.getTime()) ? published.toISOString() : null,
    });
  }
  return articles;
}

async function fetchArticles(displayName: string): Promise<PoliticianNewsArticle[]> {
  if (NEWS_API_KEY) {
    const response = await axios.get(NEWS_API_URL, {
      params: { q: `"${displayName}"`, language: "pt", sortBy: "publishedAt", pageSize: 10 },
      headers: { "X-Api-Key": NEWS_API_KEY },
      timeout: FETCH_TIMEOUT_MS,
      ...cappedAxiosConfig(5 * 1024 * 1024),
    });
    const raw = Array.isArray(response.data?.articles) ? response.data.articles : [];
    return raw.flatMap((art: any) => {
      const title = typeof art?.title === "string" ? art.title.trim() : "";
      const url = typeof art?.url === "string" ? art.url : "";
      if (!title || !url.startsWith("https://")) return [];
      return [{
        title: title.slice(0, 500),
        url,
        publisher: typeof art?.source?.name === "string" ? art.source.name : "NewsAPI",
        publishedAt: typeof art?.publishedAt === "string" ? art.publishedAt : null,
      }];
    });
  }
  const query = encodeURIComponent(`"${displayName}"`);
  const response = await axios.get(
    `https://news.google.com/rss/search?q=${query}&hl=pt-BR&gl=BR&ceid=BR:pt-419`,
    { timeout: FETCH_TIMEOUT_MS, responseType: "text", ...cappedAxiosConfig(5 * 1024 * 1024) },
  );
  return parseGoogleNewsRss(typeof response.data === "string" ? response.data : "");
}

export interface ImportNewsOptions {
  limit?: number;
  slug?: string;
}

export async function importPoliticianNews(options: ImportNewsOptions = {}) {
  const limit = Math.min(500, Math.max(1, options.limit ?? 20));
  const pool = getPgPool();
  const politicians = await pool.query<{ id: number; slug: string; display_name: string }>(
    options.slug
      ? "SELECT id, slug, display_name FROM politicians WHERE slug = $1 LIMIT 1"
      : `SELECT id, slug, display_name FROM politicians
         WHERE display_name IS NOT NULL AND btrim(display_name) <> ''
         ORDER BY updated_at DESC NULLS LAST LIMIT $1`,
    options.slug ? [options.slug] : [limit],
  );

  let inserted = 0;
  let failures = 0;
  for (const politician of politicians.rows) {
    try {
      const articles = await fetchArticles(politician.display_name);
      for (const article of articles) {
        const result = await pool.query(
          `INSERT INTO politician_news (politician_id, title, url, publisher, published_at, source_type, created_at)
           SELECT $1, $2, $3, $4, $5, 'google_news_rss', NOW()
           WHERE NOT EXISTS (
             SELECT 1 FROM politician_news WHERE politician_id = $1 AND url = $3
           )`,
          [politician.id, article.title, article.url, article.publisher, article.publishedAt],
        );
        inserted += result.rowCount ?? 0;
      }
      const latest = await pool.query(
        `SELECT title, url AS link, publisher AS source, published_at AS "publishedAt"
         FROM politician_news WHERE politician_id = $1
         ORDER BY published_at DESC NULLS LAST LIMIT 10`,
        [politician.id],
      );
      if (latest.rows.length > 0) {
        await pool.query(
          "UPDATE politicians SET latest_news_json = $1::jsonb, updated_at = NOW() WHERE id = $2",
          [JSON.stringify(latest.rows), politician.id],
        );
      }
    } catch (error) {
      failures += 1;
      console.error(`[news] falha para ${politician.slug}:`, error instanceof Error ? error.message : error);
    }
    // Respeitar a fonte pública entre consultas.
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const summary = { politicos: politicians.rows.length, noticiasInseridas: inserted, falhas: failures };
  console.log("[news] coleta concluída", summary);
  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const limitArg = Number(process.argv[2]);
  importPoliticianNews({
    limit: Number.isFinite(limitArg) && limitArg > 0 ? limitArg : undefined,
    slug: process.argv[3] || undefined,
  })
    .then(async () => { await getPgPool().end(); })
    .catch(async (error) => {
      console.error("[news] erro fatal:", error instanceof Error ? error.message : error);
      process.exitCode = 1;
      await getPgPool().end().catch(() => undefined);
    });
}
