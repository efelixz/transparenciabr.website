import type { RequestHandler } from "express";
import https from "node:https";
import { getPgPool } from "../postgres/client";
import crypto from "node:crypto";
import { officialRequest } from "../postgres/officialRequest";
import { classificarCobertura } from "@shared/estado-base";

/**
 * Monitoramento jornalístico de escândalos (descoberta, não acusação).
 *
 * Leitura e coleta são separadas: o GET nunca espera a coleta síncrona
 * (GDELT + RSS + banco em série levava >24s e prendia a tela em
 * "monitoramento: carregando…"). O GET responde de imediato com a última
 * coleta conhecida (cache em memória ou fila editorial persistida) e o
 * estado da coleta; a coleta roda em background, deduplicada, com
 * cooldown após falha. Sem dado nenhum, o estado é explícito
 * ("coletando" ou "indisponivel") — nunca um vazio disfarçado de sucesso
 * nem um spinner eterno no cliente.
 */

const COLLECT_TIMEOUT_MS = 8_000;
const PERSISTED_READ_TIMEOUT_MS = 3_000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const FAILURE_COOLDOWN_MS = 60 * 1000;
const PERSISTED_MAX_AGE_DAYS = 7;

function requestText(url: string, timeoutMs = COLLECT_TIMEOUT_MS): Promise<{ status: number; text: string }> {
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
    request.setTimeout(timeoutMs, () => request.destroy(new Error("timeout")));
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


/**
 * Cobertura do monitoramento: coleta que rodou e não retornou matéria é
 * base_vazia; fonte que falhou é coleta_indisponivel. Antes os dois
 * chegavam como items: [] e a UI mostrava "0 em monitoramento".
 */
export function coberturaMonitoramento(
  total: number,
  coletadoEm: string | null,
  status: "ok" | "vazio" | "coletando" | "desatualizado" | "indisponivel",
) {
  return classificarCobertura({
    rotulo: "matérias em monitoramento jornalístico",
    totalNaBase: status === "indisponivel" || status === "coletando" ? null : total,
    totalNoRecorte: total,
    coletaFalhou: status === "indisponivel",
    coletaParcial: status === "desatualizado",
    coletando: status === "coletando",
    coletadoEm,
    oQueFalta: "a coleta jornalística (GDELT/Google Notícias) retornar matérias e a revisão editorial confirmar documento primário",
  });
}

let politicianRowsPromise: Promise<any[]> | null = null;
async function resolvePoliticians(text: string) {
  try {
    politicianRowsPromise ??= getPgPool()
      .query("SELECT id, slug, full_name, display_name, office_title FROM politicians WHERE full_name IS NOT NULL OR display_name IS NOT NULL LIMIT 5000")
      .then((result) => result.rows)
      .catch((error) => {
        // Não cachear a rejeição para sempre: próxima coleta tenta de novo.
        politicianRowsPromise = null;
        throw error;
      });
    const rows = (await politicianRowsPromise) ?? [];
    const normalizedText = normalize(text);
    return rows
      .map((row) => ({ ...row, matchName: row.full_name || row.display_name }))
      .filter((row) => row.matchName && normalize(row.matchName).length > 7 && normalizedText.includes(normalize(row.matchName)))
      .slice(0, 3)
      .map((row) => ({ id: row.id, slug: row.slug, name: row.matchName, office: row.office_title || null, confidence: "correspondência exata no texto" }));
  } catch {
    // Banco indisponível não derruba a coleta: item segue sem vínculo.
    return [];
  }
}

export interface MonitoringSnapshot {
  items: any[];
  collectedAt: string;
}

/**
 * Coleta completa (rede + persistência na fila editorial). Lança erro se
 * nenhuma fonte responder — quem chama decide o estado honesto a exibir.
 * Falha de banco ao persistir/vincular não derruba a coleta.
 * Idempotente: upsert por candidateId na fila editorial.
 */
export async function collectScandalMonitoring(): Promise<MonitoringSnapshot> {
  const query = encodeURIComponent('(Brasil OR Brazil) (corrupção OR fraude OR investigação) (político OR senador OR deputado OR ministro OR governador OR prefeito)');
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${query}&mode=artlist&format=json&maxrecords=20&sort=HybridRel`;
  let articles: Array<Record<string, unknown>> = [];
  let sourceResponded = false;
  try {
    const response = await officialRequest(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(COLLECT_TIMEOUT_MS) }, { attempts: 1, maxBytes: 2 * 1024 * 1024 });
    if (response.ok) {
      sourceResponded = true;
      const data = (await response.json()) as { articles?: Array<Record<string, unknown>> };
      articles = data.articles || [];
    }
  } catch { /* fallback RSS abaixo */ }
  if (!articles.length) {
    const rss = await requestText(`https://news.google.com/rss/search?q=${query}&hl=pt-BR&gl=BR&ceid=BR:pt-419`);
    if (rss.status >= 200 && rss.status < 300) {
      sourceResponded = true;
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
  if (!sourceResponded) {
    throw new Error("nenhuma fonte de monitoramento respondeu (GDELT e Google Notícias)");
  }
  const collectedAt = new Date().toISOString();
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
      politicianLinks: [] as any[],
      investigationLinks: extractOfficialLinks(description),
      officialSearches: officialSearches(title),
      classification: "monitoramento jornalístico",
      confirmation: "Ainda requer confirmação documental; não é condenação nem fato judicial confirmado.",
      timeline: [{ event: "matéria capturada", at: collectedAt, source: link }],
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
  await Promise.all(uniqueItems.map(async (item) => {
    item.politicianLinks = await resolvePoliticians(`${item.title} ${String((articles.find((article) => article.url === item.link) as any)?.description || "")}`);
  }));
  try {
    const pool = getPgPool();
    await Promise.all(uniqueItems.map(async (item) => {
      const previous = await pool.query("SELECT payload_json FROM scandal_editorial_queue WHERE slug=$1 AND item_type='news_candidate' AND item_id=$1 LIMIT 1", [item.candidateId]);
      const previousTimeline = Array.isArray(previous.rows[0]?.payload_json?.timeline) ? previous.rows[0].payload_json.timeline : [];
      item.timeline = [...previousTimeline, ...(item.timeline || [])].slice(-50);
      await pool.query(
        `INSERT INTO scandal_editorial_queue (slug, item_type, item_id, severity, payload_json)
         VALUES ($1, 'news_candidate', $2, 'info', $3::jsonb)
         ON CONFLICT (slug, item_type, item_id) DO UPDATE SET payload_json=excluded.payload_json, updated_at=now()`,
        [item.candidateId, item.candidateId, JSON.stringify(item)],
      );
    }));
  } catch (error) {
    console.error("[escandalos] coleta ok, persistência na fila editorial falhou", error instanceof Error ? error.message : error);
  }
  return { items: uniqueItems, collectedAt };
}

/** Última coleta persistida na fila editorial (sobrevive a restart/deploy). */
export async function readPersistedMonitoring(): Promise<MonitoringSnapshot | null> {
  const result = await getPgPool().query(
    `SELECT payload_json, updated_at FROM scandal_editorial_queue
     WHERE item_type='news_candidate' AND updated_at > now() - ($1 || ' days')::interval
     ORDER BY updated_at DESC LIMIT 60`,
    [String(PERSISTED_MAX_AGE_DAYS)],
  );
  const items = result.rows
    .map((row) => row.payload_json)
    .filter((item) => item && typeof item.title === "string" && typeof item.link === "string");
  if (!items.length) return null;
  const collectedAt = new Date(result.rows[0].updated_at).toISOString();
  return { items, collectedAt };
}

export type MonitoringStatus = "ok" | "vazio" | "coletando" | "desatualizado" | "indisponivel";

export interface MonitoringHandlerDeps {
  collect: () => Promise<MonitoringSnapshot>;
  readPersisted: () => Promise<MonitoringSnapshot | null>;
  ttlMs?: number;
  failureCooldownMs?: number;
  persistedReadTimeoutMs?: number;
  now?: () => number;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), ms);
      timer.unref?.();
    }),
  ]);
}

export function createScandalMonitoringHandler(deps: MonitoringHandlerDeps): RequestHandler {
  const ttlMs = deps.ttlMs ?? CACHE_TTL_MS;
  const failureCooldownMs = deps.failureCooldownMs ?? FAILURE_COOLDOWN_MS;
  const persistedReadTimeoutMs = deps.persistedReadTimeoutMs ?? PERSISTED_READ_TIMEOUT_MS;
  const now = deps.now ?? Date.now;

  let cache: (MonitoringSnapshot & { expiresAt: number }) | null = null;
  let inFlight: Promise<void> | null = null;
  let lastFailureAt: number | null = null;

  function refreshInBackground() {
    if (inFlight) return;
    if (lastFailureAt !== null && now() - lastFailureAt < failureCooldownMs) return;
    inFlight = deps.collect()
      .then((snapshot) => {
        cache = { ...snapshot, expiresAt: now() + ttlMs };
        lastFailureAt = null;
      })
      .catch((error) => {
        lastFailureAt = now();
        console.error("[escandalos] coleta de monitoramento falhou", error instanceof Error ? error.message : error);
      })
      .finally(() => { inFlight = null; });
  }

  return async (_req, res) => {
    if (!cache) {
      try {
        const persisted = await withTimeout(deps.readPersisted(), persistedReadTimeoutMs);
        if (persisted) cache = { ...persisted, expiresAt: 0 };
      } catch { /* leitura persistida é best-effort; coleta abaixo resolve */ }
    }
    const fresh = Boolean(cache && cache.expiresAt > now());
    if (!fresh) refreshInBackground();

    const collecting = Boolean(inFlight);
    const failedRecently = lastFailureAt !== null && now() - lastFailureAt < failureCooldownMs;
    let status: MonitoringStatus;
    if (cache && cache.items.length > 0) status = fresh ? "ok" : "desatualizado";
    else if (cache && fresh) status = "vazio";
    else if (collecting) status = "coletando";
    else if (failedRecently) status = "indisponivel";
    else status = cache ? "vazio" : "coletando";

    res.setHeader("Cache-Control", fresh ? "public, max-age=900" : "no-store");
    res.json({
      items: cache?.items ?? [],
      collectedAt: cache?.collectedAt ?? null,
      status,
      collecting,
      stale: Boolean(cache && !fresh),
      lastFailureAt: lastFailureAt !== null ? new Date(lastFailureAt).toISOString() : null,
      retryAfterSeconds: failedRecently && lastFailureAt !== null
        ? Math.max(1, Math.ceil((failureCooldownMs - (now() - lastFailureAt)) / 1000))
        : null,
      source: "GDELT/Google Notícias",
      disclaimer: "As matérias são descobertas jornalísticas e permanecem separadas dos dossiês confirmados.",
      cobertura: coberturaMonitoramento(cache?.items.length ?? 0, cache?.collectedAt ?? null, status),
    });
  };
}

export const listScandalMonitoring: RequestHandler = createScandalMonitoringHandler({
  collect: collectScandalMonitoring,
  readPersisted: readPersistedMonitoring,
});
