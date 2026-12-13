/**
 * Núcleo puro do blog automatizado: parse RSS, deduplicação, classificação,
 * geração de rascunho e gate editorial. Sem rede, sem banco.
 *
 * Anti-alucinação estrutural:
 * - O resumo é montado só com frases da descrição coletada (truncadas),
 *   rotulado como resumo automático; nenhum número é gerado.
 * - `numbers` só contém trechos literais da fonte que contêm dígitos.
 * - Título próprio por regra de categoria + tema extraído, nunca a
 *   manchete integral de veículo de imprensa.
 */
import { createHash } from "node:crypto";
import type {
  BlogCategory,
  BlogNumberClaim,
  BlogPost,
  BlogSourceKind,
} from "@shared/blog";

export interface RawFeedItem {
  title: string;
  link: string;
  description: string;
  publishedAt: string | null;
  guid: string | null;
}

export interface BlogFeedSource {
  id: string;
  name: string;
  kind: BlogSourceKind;
  feedUrl: string;
  /** Termos de uso/reprodução conhecidos; sem confirmação, fonte fica desligada. */
  termsNote: string;
  enabled: boolean;
}

export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

export function stripHtml(text: string): string {
  return decodeEntities(text)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string | null {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return match ? decodeEntities(match[1]).trim() : null;
}

export const MAX_FEED_CHARS = 2_000_000;
const MAX_FEED_ITEMS = 200;
const MAX_ITEM_CHARS = 128_000;

/** Link de fonte: só https válido, sem credenciais embutidas nem controles. */
export function isHttpsSourceUrl(value: unknown): boolean {
  if (typeof value !== "string" || /[\u0000-\u0020\u007f\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

/**
 * Extrai blocos <item>/<entry> com varredura linear (indexOf).
 * Regex preguiçosa sobre feed sem fechamento era quadrática: 320 KB de
 * "<item>" repetido levava ~6 s de CPU (ReDoS de fonte externa).
 */
function extractBlocks(xml: string, name: "item" | "entry"): string[] {
  const lower = xml.toLowerCase();
  const open = `<${name}`;
  const close = `</${name}>`;
  const blocks: string[] = [];
  let cursor = 0;
  while (blocks.length < MAX_FEED_ITEMS) {
    const start = lower.indexOf(open, cursor);
    if (start < 0) break;
    const after = xml[start + open.length];
    if (after !== ">" && !/\s/.test(after ?? "")) {
      cursor = start + open.length;
      continue;
    }
    const end = lower.indexOf(close, start + open.length);
    if (end < 0) break;
    if (end - start <= MAX_ITEM_CHARS) blocks.push(xml.slice(start, end + close.length));
    cursor = end + close.length;
  }
  return blocks;
}

/** Parser RSS 2.0/Atom mínimo e defensivo; item sem título ou link é descartado. */
export function parseFeed(xmlInput: string): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  const xml = typeof xmlInput === "string" ? xmlInput.slice(0, MAX_FEED_CHARS) : "";
  const itemBlocks = extractBlocks(xml, "item");
  const blocks = itemBlocks.length ? itemBlocks : extractBlocks(xml, "entry");
  for (const block of blocks) {
    const title = stripHtml(tag(block, "title") ?? "");
    let link = stripHtml(tag(block, "link") ?? "");
    if (!link) {
      const href = block.match(/<link[^>]*href="([^"]+)"/i);
      link = href ? decodeEntities(href[1]) : "";
    }
    if (!title || !isHttpsSourceUrl(link)) continue;
    const description = stripHtml(
      tag(block, "description") ?? tag(block, "summary") ?? tag(block, "content") ?? "",
    ).slice(0, 1200);
    const dateRaw = tag(block, "pubDate") ?? tag(block, "published") ?? tag(block, "updated");
    const parsed = dateRaw ? new Date(dateRaw) : null;
    items.push({
      title: title.slice(0, 300),
      link,
      description,
      publishedAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null,
      guid: tag(block, "guid") ?? tag(block, "id"),
    });
  }
  return items;
}

/** URL canônica para idempotência: sem tracking, sem barra final, host minúsculo. */
export function canonicalUrl(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$)/i.test(key)) parsed.searchParams.delete(key);
    }
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

export function itemHash(item: RawFeedItem): string {
  return createHash("sha256")
    .update(`${canonicalUrl(item.link)}|${normalizeText(item.title)}`)
    .digest("hex");
}

function titleTokens(title: string): Set<string> {
  return new Set(
    normalizeText(title)
      .replace(/[^a-z0-9 ]/g, " ")
      .split(" ")
      .filter((word) => word.length > 3),
  );
}

/**
 * Deduplicação: mesma URL canônica OU títulos quase idênticos (Jaccard ≥ 0,8)
 * contam como uma origem. Republicação de agência não vira confirmação múltipla.
 */
export function deduplicateItems<T extends RawFeedItem>(items: T[]): { kept: T[]; removed: number } {
  const kept: T[] = [];
  const seenUrls = new Set<string>();
  let removed = 0;
  for (const item of items) {
    const url = canonicalUrl(item.link);
    if (seenUrls.has(url)) {
      removed += 1;
      continue;
    }
    const tokens = titleTokens(item.title);
    const duplicate = kept.some((other) => {
      const otherTokens = titleTokens(other.title);
      const intersection = [...tokens].filter((token) => otherTokens.has(token)).length;
      const union = new Set([...tokens, ...otherTokens]).size;
      return union > 0 && intersection / union >= 0.8;
    });
    if (duplicate) {
      removed += 1;
      continue;
    }
    seenUrls.add(url);
    kept.push(item);
  }
  return { kept, removed };
}

const CATEGORY_RULES: Array<{ category: BlogCategory; terms: string[] }> = [
  {
    category: "escandalos-monitoramento",
    terms: ["investigacao", "inquerito", "operacao da policia federal", "fraude", "corrupcao", "desvio de recursos", "propina", "indiciado", "denuncia do ministerio publico"],
  },
  {
    category: "contratos",
    terms: ["contrato", "licitacao", "pregao", "dispensa de licitacao", "pncp", "edital", "contratacao"],
  },
  {
    category: "economia",
    terms: ["inflacao", "ipca", "selic", "juros", "pib", "desemprego", "ibge", "banco central", "orcamento", "imposto", "fiscal", "cambio", "dolar"],
  },
  {
    category: "cidade",
    terms: ["prefeitura", "municipio", "vereador", "camara municipal", "transporte publico", "onibus", "saneamento"],
  },
  {
    category: "politica",
    terms: ["camara dos deputados", "senado", "congresso", "pec ", "projeto de lei", "votacao", "plenario", "presidente", "ministro", "eleicao"],
  },
];

export function classifyCategory(item: RawFeedItem): BlogCategory | null {
  const text = normalizeText(`${item.title} ${item.description}`);
  for (const rule of CATEGORY_RULES) {
    if (rule.terms.some((term) => text.includes(term))) return rule.category;
  }
  return null;
}

/** Trechos literais com número — a única forma de número entrar no post. */
export function extractNumberClaims(item: RawFeedItem): BlogNumberClaim[] {
  const sentences = `${item.title}. ${item.description}`
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => /\d/.test(sentence) && sentence.length >= 12);
  return [...new Set(sentences)].slice(0, 5).map((excerpt) => ({
    excerpt: excerpt.slice(0, 280),
    sourceUrl: item.link,
  }));
}

export function slugify(text: string): string {
  return normalizeText(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const CATEGORY_TITLE_PREFIX: Record<BlogCategory, string> = {
  politica: "Política em pauta",
  economia: "Economia em pauta",
  cidade: "Sua cidade em pauta",
  contratos: "Contratos públicos em pauta",
  "escandalos-monitoramento": "Monitoramento",
};

/**
 * Gera rascunho a partir de UM item coletado. Sem fonte, sem rascunho.
 * O título é próprio (prefixo editorial + tema resumido), o resumo usa
 * frases da descrição coletada e é rotulado automático na UI.
 */
export function buildDraft(input: {
  item: RawFeedItem;
  source: BlogFeedSource;
  collectedAt: string;
  politicianSlugs?: string[];
  city?: BlogPost["city"];
}): BlogPost | null {
  const { item, source, collectedAt } = input;
  const category = classifyCategory(item);
  if (!category) return null;
  if (!item.title || !isHttpsSourceUrl(item.link)) return null;

  const sentences = item.description
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const summary = (sentences.slice(0, 2).join(" ") || item.title).slice(0, 420);
  const theme = item.title.replace(/\s+/g, " ").slice(0, 90);
  const title = `${CATEGORY_TITLE_PREFIX[category]}: ${theme}`;
  const hash = itemHash(item).slice(0, 8);
  const isMonitoring = category === "escandalos-monitoramento";

  return {
    id: hash,
    slug: `${slugify(theme)}-${hash}`,
    title,
    category,
    summary,
    summaryIsAutomatic: true,
    facts: [
      source.kind === "oficial"
        ? `A fonte oficial ${source.name} publicou: “${item.title}”.`
        : `A imprensa (${source.name}) noticiou: “${item.title}”. Alegação noticiada não é fato confirmado.`,
    ],
    inferences: isMonitoring
      ? ["Item em monitoramento: investigação ou alegação noticiada não é condenação. Vale a presunção de inocência até decisão judicial."]
      : [],
    numbers: extractNumberClaims(item),
    divergence: null,
    counterpoint: null,
    howItAffectsYou: null,
    sources: [
      {
        sourceId: source.id,
        sourceName: source.name,
        kind: source.kind,
        url: item.link,
        publishedAt: item.publishedAt,
        collectedAt,
      },
    ],
    politicianSlugs: input.politicianSlugs ?? [],
    city: input.city ?? null,
    status: "em_revisao",
    reviewerId: null,
    reviewedAt: null,
    publishedAt: null,
    createdAt: collectedAt,
    updatedAt: collectedAt,
  };
}

/** Gate editorial: sem revisor registrado, sem fonte e sem atribuição, não publica. */
export function validatePublishable(post: BlogPost): string[] {
  const problems: string[] = [];
  if (!post.reviewerId) problems.push("sem revisor editorial registrado");
  if (!post.reviewedAt) problems.push("sem data de revisão");
  if (post.sources.length === 0) problems.push("sem fonte");
  if (post.sources.some((source) => !isHttpsSourceUrl(source.url))) {
    problems.push("fonte sem URL https");
  }
  if (!post.title.trim() || !post.summary.trim()) problems.push("título ou resumo vazio");
  const sourceUrls = new Set(post.sources.map((source) => source.url));
  if (post.numbers.some((claim) => !sourceUrls.has(claim.sourceUrl))) {
    problems.push("número sem fonte correspondente");
  }
  return problems;
}

export function publishPost(post: BlogPost, reviewerId: string, now: string): BlogPost {
  const reviewed: BlogPost = { ...post, reviewerId, reviewedAt: now, updatedAt: now };
  const problems = validatePublishable(reviewed);
  if (problems.length > 0) {
    throw new Error(`Gate editorial bloqueou a publicação: ${problems.join("; ")}`);
  }
  return { ...reviewed, status: "publicado", publishedAt: now };
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildBlogRss(posts: BlogPost[], siteUrl: string): string {
  const items = posts
    .filter((post) => post.status === "publicado")
    .map(
      (post) => `    <item>
      <title>${xmlEscape(post.title)}</title>
      <link>${siteUrl}/blog/${post.slug}</link>
      <guid isPermaLink="true">${siteUrl}/blog/${post.slug}</guid>
      <description>${xmlEscape(post.summary)}</description>
      <category>${xmlEscape(post.category)}</category>
      ${post.publishedAt ? `<pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>` : ""}
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>TransparênciaBR — Blog</title>
    <link>${siteUrl}/blog</link>
    <description>Notícias com fonte, resumo automático rotulado e revisão editorial antes de publicar.</description>
    <language>pt-BR</language>
${items}
  </channel>
</rss>`;
}

export function buildSitemap(posts: BlogPost[], siteUrl: string): string {
  const urls = [
    `${siteUrl}/blog`,
    ...posts
      .filter((post) => post.status === "publicado")
      .map((post) => `${siteUrl}/blog/${post.slug}`),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${xmlEscape(url)}</loc></url>`).join("\n")}
</urlset>`;
}
