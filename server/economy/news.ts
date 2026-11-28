export type EconomyNewsItem = {
  title: string;
  url: string;
  domain: string;
  publishedAt: string | null;
  sourceType: "contexto jornalístico";
};

export async function readEconomyNews(): Promise<EconomyNewsItem[]> {
  const endpoint =
    "https://api.gdeltproject.org/api/v2/doc/doc?query=(Brazil%20OR%20Brasil)%20economy&mode=artlist&format=json&maxrecords=8&sort=HybridRel";
  let articles: Array<Record<string, unknown>> = [];
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(12000), headers: { Accept: "application/json" } });
    if (response.ok) articles = ((await response.json()) as { articles?: Array<Record<string, unknown>> }).articles || [];
  } catch { /* RSS fallback */ }
  if (!articles.length) {
    const response = await fetch("https://news.google.com/rss/search?q=Brasil%20economia&hl=pt-BR&gl=BR&ceid=BR:pt-419", { signal: AbortSignal.timeout(12000) });
    if (response.ok) {
      const xml = await response.text();
      articles = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => {
        const block = match[1];
        const get = (tag: string) => block.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1]?.trim() || "";
        return { title: get("title"), url: get("link"), domain: "Google Notícias", seendate: get("pubDate") };
      });
    }
  }
  return articles.flatMap((article) => {
    const url = typeof article.url === "string" ? article.url : "";
    const title = typeof article.title === "string" ? article.title.trim() : "";
    if (!url.startsWith("https://") || !title) return [];
    return [{
      title: title.slice(0, 240),
      url,
      domain: typeof article.domain === "string" ? article.domain : new URL(url).hostname,
      publishedAt: typeof article.seendate === "string" ? article.seendate : null,
      sourceType: "contexto jornalístico" as const,
    }];
  });
}
