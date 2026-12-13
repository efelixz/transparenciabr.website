import { officialRequest } from "../postgres/officialRequest";

export type EconomyNewsItem = {
  title: string;
  url: string;
  domain: string;
  publishedAt: string | null;
  sourceType: "contexto jornalístico";
};

let cache: { at: number; items: EconomyNewsItem[] } | null = null;
const CACHE_MS = 15 * 60 * 1000;

/** Contexto jornalístico com cache curto; falha de fonte vira lista vazia honesta, nunca notícia inventada. */
export async function readEconomyNews(): Promise<EconomyNewsItem[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.items;
  const items = await fetchEconomyNews().catch(() => []);
  cache = { at: Date.now(), items };
  return items;
}

async function fetchEconomyNews(): Promise<EconomyNewsItem[]> {
  const endpoint =
    "https://api.gdeltproject.org/api/v2/doc/doc?query=(Brazil%20OR%20Brasil)%20economy&mode=artlist&format=json&maxrecords=8&sort=HybridRel";
  let articles: Array<Record<string, unknown>> = [];
  try {
    const response = await officialRequest(endpoint, { signal: AbortSignal.timeout(12000), headers: { Accept: "application/json" } }, { attempts: 1, maxBytes: 2 * 1024 * 1024 });
    if (response.ok) articles = ((await response.json()) as { articles?: Array<Record<string, unknown>> }).articles || [];
  } catch { /* RSS fallback */ }
  if (!articles.length) {
    const response = await officialRequest("https://news.google.com/rss/search?q=Brasil%20economia&hl=pt-BR&gl=BR&ceid=BR:pt-419", { signal: AbortSignal.timeout(12000) }, { attempts: 1, maxBytes: 2 * 1024 * 1024 });
    if (response.ok) {
      const xml = await response.text(); // teto de 2 MB já aplicado durante a leitura
      const blocks: string[] = [];
      let cursor = 0;
      while (blocks.length < 50) {
        const start = xml.indexOf("<item>", cursor);
        if (start < 0) break;
        const end = xml.indexOf("</item>", start + 6);
        if (end < 0) break;
        if (end - start <= 128_000) blocks.push(xml.slice(start + 6, end));
        cursor = end + 7;
      }
      articles = blocks.map((block) => {
        const get = (tag: string) => block.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1]?.trim() || "";
        const source = block.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1]?.trim();
        return { title: get("title"), url: get("link"), domain: source || "Google Notícias", seendate: get("pubDate") };
      });
    }
  }
  return articles.flatMap((article) => {
    const url = typeof article.url === "string" ? article.url : "";
    const title = typeof article.title === "string" ? article.title.trim() : "";
    let urlOk = false;
    try { const u = new URL(url); urlOk = u.protocol === "https:" && !u.username && !u.password && !/[\u0000-\u0020\u007f]/.test(url); } catch { urlOk = false; }
    if (!urlOk || !title) return [];
    return [{
      title: title.slice(0, 240),
      url,
      domain: typeof article.domain === "string" ? article.domain : new URL(url).hostname,
      publishedAt: (() => {
        if (typeof article.seendate !== "string") return null;
        const parsed = new Date(article.seendate);
        return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
      })(),
      sourceType: "contexto jornalístico" as const,
    }];
  });
}
