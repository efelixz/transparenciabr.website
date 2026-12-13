import type { RequestHandler } from "express";
import https from "node:https";
import { getPgPool } from "../postgres/client";
import crypto from "node:crypto";
import { officialRequest } from "../postgres/officialRequest";

function requestText(url: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { "User-Agent": "TransparenciaBR/1.0" } }, (response) => {
      const chunks: Buffer[] = [];
      let received = 0;
      response.on("data", (chunk: Buffer) => {
        received += chunk.byteLength;
        if (received > 2 * 1024 * 1024) { request.destroy(new Error("resposta acima do limite de 2 MB")); return; }
        chunks.push(chunk);
      });
      response.on("end", () => resolve({ status: response.statusCode || 0, text: Buffer.concat(chunks).toString("utf8") }));
    });
    request.setTimeout(12000, () => request.destroy(new Error("timeout")));
    request.on("error", reject);
  });
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function extractEntities(text: string) {
  const terms = [
    ["Polícia Federal", "orgao"], ["PF", "orgao"], ["Ministério Público Federal", "orgao"], ["Supremo Tribunal Federal", "orgao"],
    ["CVM", "orgao"], ["TCU", "orgao"], ["CGU", "orgao"], ["Banco Master", "empresa"], ["BRB", "empresa"],
    ["senador", "cargo"], ["deputado", "cargo"], ["ministro", "cargo"], ["governador", "cargo"], ["prefeito", "cargo"],
  ] as const;
  return terms.filter(([term]) => normalize(text).includes(normalize(term))).map(([name, type]) => ({ name, type, evidence: "menção no título ou descrição" }));
}

export function extractOfficialLinks(text: string) {
  const urls = text.match(/https?:\/\/[^\s"<>]+/g) || [];
  return [...new Set(urls.filter((url) => /gov\.br|mpf\.mp\.br|stf\.jus\.br|pf\.gov\.br|cvm\.gov\.br|tcu\.gov\.br|cgu\.gov\.br/i.test(url)))].slice(0, 20);
}

function officialSearches(title: string) {
  const q = encodeURIComponent(title.replace(/\s[-|].*$/, "").slice(0, 180));
  return [
    ["PF", `https://www.google.com/search?q=site%3Agov.br%2Fpf+${q}`],
    ["MPF", `https://www.google.com/search?q=site%3Ampf.mp.br+${q}`],
    ["STF", `https://www.google.com/search?q=site%3Astf.jus.br+${q}`],
    ["CVM", `https://www.google.com/search?q=site%3Agov.br%2Fcvm+${q}`],
    ["TCU", `https://www.google.com/search?q=site%3Atcu.gov.br+${q}`],
    ["CGU", `https://www.google.com/search?q=site%3Agov.br%2Fcgu+${q}`],
  ].map(([source, url]) => ({ source, url, type: "busca sugerida" }));
}

let politicianRowsPromise: Promise<any[]> | null = null;
let monitoringCache: { items: any[]; expiresAt: number } | null = null;
let monitoringCollectedAt: string | null = null;
async function resolvePoliticians(text: string) {
  politicianRowsPromise ??= getPgPool().query("SELECT id, slug, full_name, display_name, office_title FROM politicians WHERE full_name IS NOT NULL OR display_name IS NOT NULL LIMIT 5000").then((result) => result.rows);
  const rows = (await politicianRowsPromise) ?? [];
  const normalizedText = normalize(text);
  return rows
    .map((row) => ({ ...row, matchName: row.full_name || row.display_name }))
    .filter((row) => row.matchName && normalize(row.matchName).length > 7 && normalizedText.includes(normalize(row.matchName)))
    .slice(0, 3)
    .map((row) => ({ id: row.id, slug: row.slug, name: row.matchName, office: row.office_title || null, confidence: "correspondência exata no texto" }));
}

export const listScandalMonitoring: RequestHandler = async (_req, res, next) => {
  try {
    if (monitoringCache && monitoringCache.expiresAt > Date.now()) {
      res.setHeader("Cache-Control", "public, max-age=900");
      res.json({ items: monitoringCache.items, collectedAt: monitoringCollectedAt, source: "GDELT/Google Notícias", disclaimer: "As matérias são descobertas jornalísticas e permanecem separadas dos dossiês confirmados." });
      return;
    }
    const query = encodeURIComponent('(Brasil OR Brazil) (corrupção OR fraude OR investigação) (político OR senador OR deputado OR ministro OR governador OR prefeito)');
    const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${query}&mode=artlist&format=json&maxrecords=20&sort=HybridRel`;
    let articles: Array<Record<string, unknown>> = [];
    try {
      const response = await officialRequest(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000) }, { attempts: 1, maxBytes: 2 * 1024 * 1024 });
      if (response.ok) {
        const data = (await response.json()) as { articles?: Array<Record<string, unknown>> };
        articles = data.articles || [];
      }
    } catch { /* fallback RSS abaixo */ }
    if (!articles.length) {
      const rss = await requestText(`https://news.google.com/rss/search?q=${query}&hl=pt-BR&gl=BR&ceid=BR:pt-419`);
      if (rss.status >= 200 && rss.status < 300) {
        const xml = rss.text;
        // Varredura linear: regex preguiçosa em RSS sem fechamento é quadrática.
        const blocks: string[] = [];
        let cursor = 0;
        while (blocks.length < 100) {
          const start = xml.indexOf("<item>", cursor);
          if (start < 0) break;
          const end = xml.indexOf("</item>", start + 6);
          if (end < 0) break;
          if (end - start <= 128_000) blocks.push(xml.slice(start + 6, end));
          cursor = end + 7;
        }
        articles = blocks.map((block) => {
          const get = (tag: string) => block.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1]?.trim() || "";
          return { title: get("title"), url: get("link"), domain: get("source") || "Google Notícias", seendate: get("pubDate"), description: get("description") };
        });
      }
    }
    const items = articles.flatMap((article) => {
      const link = typeof article.url === "string" ? article.url : "";
      const title = typeof article.title === "string" ? article.title.trim() : "";
      let linkOk = false;
      try { const u = new URL(link); linkOk = u.protocol === "https:" && !u.username && !u.password && !/[\u0000-\u0020\u007f]/.test(link); } catch { linkOk = false; }
      if (!linkOk || !title) return [];
      const description = typeof article.description === "string" ? article.description : "";
      return [{
        candidateId: `news-${crypto.createHash("sha256").update(link).digest("hex").slice(0, 24)}`,
        storyKey: normalize(title.replace(/\s[-|].*$/, "")).slice(0, 180),
        title: title.slice(0, 280),
        link,
        source: typeof article.domain === "string" ? article.domain : new URL(link).hostname,
        publishedAt: typeof article.seendate === "string" ? article.seendate : null,
        caseStatus: "monitoramento",
        evidenceLevel: "notícia não confirmada",
        entities: extractEntities(`${title} ${description}`),
        politicianLinks: [],
        investigationLinks: extractOfficialLinks(description),
        officialSearches: officialSearches(title),
        classification: "monitoramento jornalístico",
        confirmation: "Ainda requer confirmação documental; não é condenação nem fato judicial confirmado.",
        timeline: [{ event: "matéria capturada", at: new Date().toISOString(), source: link }],
      }];
    });
    const uniqueByLink = [...new Map(items.map((item) => [item.link, item])).values()];
    const grouped = new Map<string, any>();
    for (const item of uniqueByLink) {
      const current = grouped.get(item.storyKey);
      if (current) {
        current.relatedSources = [...new Set([...(current.relatedSources || [current.source]), item.source])];
        current.relatedLinks = [...new Set([...(current.relatedLinks || [current.link]), item.link])];
      } else {
        grouped.set(item.storyKey, { ...item, relatedSources: [item.source], relatedLinks: [item.link] });
      }
    }
    const uniqueItems = [...grouped.values()];
    for (const item of uniqueItems) {
      item.politicianLinks = await resolvePoliticians(`${item.title} ${String((articles.find((article) => article.url === item.link) as any)?.description || "")}`);
      const previous = monitoringCache?.items.find((old) => old.link === item.link);
      item.timeline = [...(previous?.timeline || []), ...(item.timeline || [])].slice(-20);
    }
    const pool = getPgPool();
    for (const item of uniqueItems) {
      const previous = await pool.query("SELECT payload_json FROM scandal_editorial_queue WHERE slug=$1 AND item_type='news_candidate' AND item_id=$1 LIMIT 1", [item.candidateId]);
      const previousTimeline = Array.isArray(previous.rows[0]?.payload_json?.timeline) ? previous.rows[0].payload_json.timeline : [];
      item.timeline = [...previousTimeline, ...(item.timeline || [])].slice(-50);
      await pool.query(
        `INSERT INTO scandal_editorial_queue (slug, item_type, item_id, severity, payload_json)
         VALUES ($1, 'news_candidate', $2, 'info', $3::jsonb)
         ON CONFLICT (slug, item_type, item_id) DO UPDATE SET payload_json=excluded.payload_json, updated_at=now()`,
        [item.candidateId, item.candidateId, JSON.stringify(item)],
      );
    }
    monitoringCache = { items: uniqueItems, expiresAt: Date.now() + 15 * 60 * 1000 };
    monitoringCollectedAt = new Date().toISOString();
    res.setHeader("Cache-Control", "public, max-age=900");
    res.json({ items: uniqueItems, collectedAt: monitoringCollectedAt, source: "GDELT/Google Notícias", disclaimer: "As matérias são descobertas jornalísticas e permanecem separadas dos dossiês confirmados." });
  } catch (error) {
    console.error("[escandalos] monitoramento indisponível", error instanceof Error ? error.message : error);
    res.json({ items: [], source: "GDELT/Google Notícias", disclaimer: "Fontes de monitoramento indisponíveis no momento." });
  }
};
