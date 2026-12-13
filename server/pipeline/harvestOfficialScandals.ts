import "dotenv/config";
import axios from "axios";
import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { closePgPool, getPgPool } from "../postgres/client";
import type { Scandal } from "../postgres/scandalAdapter";
import { assertRedirectStaysPublicHttps } from "../security/safeUrl";

type OfficialSource = {
  id: string;
  org: string;
  url: string;
  format: "rss" | "html";
};

type FeedItem = {
  title: string;
  link: string | null;
  description: string;
  pubDate: string;
};

type HarvestResult = {
  source: string;
  fetched: number;
  matched: number;
  upserted: number;
  errors: string[];
};

const OFFICIAL_CACHE_FILE = path.resolve(process.cwd(), "server/data/scandalsOfficialCache.json");

const OFFICIAL_SOURCES: OfficialSource[] = [
  { id: "cgu", org: "Controladoria-Geral da União", url: "https://www.gov.br/cgu/pt-br/assuntos/noticias", format: "html" },
  { id: "pf", org: "Polícia Federal", url: "https://www.gov.br/pf/pt-br/assuntos/noticias", format: "html" },
  { id: "rfb", org: "Receita Federal", url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias", format: "html" },
  { id: "mj", org: "Ministério da Justiça", url: "https://www.gov.br/mj/pt-br/assuntos/noticias", format: "html" },
  { id: "cnj", org: "Conselho Nacional de Justiça", url: "https://www.cnj.jus.br/noticias/", format: "html" },
];

const SCANDAL_KEYWORDS = [
  "corrup",
  "fraude",
  "lavagem",
  "propina",
  "peculato",
  "desvio",
  "improbidade",
  "cartel",
  "organizacao criminosa",
  "organização criminosa",
  "operacao",
  "operação",
  "esquema",
  "crime financeiro",
  "inquerito",
  "inquérito",
  "denuncia",
  "denúncia",
];

const FRAUD_PATTERNS: Array<{ match: RegExp; label: string }> = [
  { match: /lavagem|money\s*laundering/i, label: "lavagem de dinheiro" },
  { match: /desvio|desvi[oó] de recursos/i, label: "desvio de recursos publicos" },
  { match: /fraude|fraudes/i, label: "fraude administrativa" },
  { match: /corrup|propina|peculato|improbidade/i, label: "corrupcao" },
  { match: /cartel|licitac/i, label: "fraude em licitacao" },
  { match: /organizacao criminosa|organizacao\s*criminal|quadrilha/i, label: "organizacao criminosa" },
];

const STATUS_PATTERNS: Array<{ match: RegExp; status: Scandal["status"]; stage: string }> = [
  { match: /condenad|sentenca|pena|ac[oó]rd[aã]o/i, status: "condenado", stage: "condenacao em fase recursal" },
  { match: /julgamento|audi[eê]ncia|tribunal/i, status: "julgamento", stage: "julgamento em andamento" },
  { match: /den[uú]ncia|indiciado|oferece den[uú]ncia/i, status: "denunciado", stage: "denuncia formalizada" },
  { match: /opera[cç][aã]o|investiga[cç][aã]o|desarticula|apura/i, status: "investigacao", stage: "investigacao preliminar" },
];

const STATE_PATTERNS: Array<{ match: RegExp; uf: string; city?: string }> = [
  { match: /\bdo\s+pa\b|\bno\s+pa\b|\bpar[aá]\b/i, uf: "PA" },
  { match: /\bbaiano\b|\bbahia\b|\bba\b/i, uf: "BA" },
  { match: /\bsao\s+paulo\b|\bsp\b/i, uf: "SP", city: "Sao Paulo" },
  { match: /\brio\s+de\s+janeiro\b|\brj\b/i, uf: "RJ", city: "Rio de Janeiro" },
  { match: /\bbrasilia\b|\bdf\b/i, uf: "DF", city: "Brasilia" },
  { match: /\bparana\b|\bpr\b/i, uf: "PR" },
  { match: /\bceara\b|\bce\b/i, uf: "CE" },
  { match: /\bminas\s+gerais\b|\bmg\b/i, uf: "MG" },
  { match: /\bpernambuco\b|\bpe\b/i, uf: "PE" },
  { match: /\bamazonas\b|\bam\b/i, uf: "AM" },
  { match: /\bgoias\b|\bgo\b/i, uf: "GO" },
];

function decodeXml(text: string) {
  return text
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function stripHtml(text: string) {
  return decodeXml(text).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function firstTagContent(block: string, tag: string) {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(regex);
  return match ? stripHtml(match[1]) : "";
}

function parseItemsFromXml(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  const normalized = xml.slice(0, 2_000_000).replace(/\r/g, "");
  // Varredura linear: regex preguiçosa em feed sem fechamento é quadrática.
  const lower = normalized.toLowerCase();
  const blocks: string[] = [];
  for (const name of ["item", "entry"] as const) {
    let cursor = 0;
    while (blocks.length < 200) {
      const start = lower.indexOf(`<${name}`, cursor);
      if (start < 0) break;
      const after = normalized[start + name.length + 1];
      if (after !== ">" && !/\s/.test(after ?? "")) { cursor = start + name.length + 1; continue; }
      const end = lower.indexOf(`</${name}>`, start + name.length + 1);
      if (end < 0) break;
      if (end - start <= 128_000) blocks.push(normalized.slice(start, end + name.length + 3));
      cursor = end + name.length + 3;
    }
    if (blocks.length) break;
  }

  for (const block of blocks) {
    const title = firstTagContent(block, "title");
    const description = firstTagContent(block, "description") || firstTagContent(block, "summary") || firstTagContent(block, "content");
    const pubDate = firstTagContent(block, "pubDate") || firstTagContent(block, "updated") || firstTagContent(block, "published");

    const linkTag = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const hrefTag = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>(?:<\/link>)?/i);
    const link = hrefTag?.[1] || (linkTag ? stripHtml(linkTag[1]) : null);

    if (!title) continue;

    items.push({
      title,
      link: link || null,
      description,
      pubDate,
    });
  }

  return items;
}

function parseItemsFromHtml(baseUrl: string, html: string): FeedItem[] {
  const items: FeedItem[] = [];
  const seen = new Set<string>();
  const normalized = html.slice(0, 2_000_000).replace(/\r/g, "");
  const anchors = [...normalized.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];

  for (const anchor of anchors) {
    const rawHref = (anchor[1] || "").trim();
    const rawText = stripHtml(anchor[2] || "");

    if (!rawHref || !rawText) continue;
    if (rawText.length < 30) continue;
    if (rawText.length > 260) continue;

    let absoluteLink: string | null = null;
    try {
      absoluteLink = new URL(rawHref, baseUrl).toString();
    } catch {
      absoluteLink = null;
    }

    if (!absoluteLink) continue;
    if (!absoluteLink.startsWith("http://") && !absoluteLink.startsWith("https://")) continue;

    const key = `${rawText}::${absoluteLink}`;
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({
      title: rawText,
      link: absoluteLink,
      description: rawText,
      pubDate: "",
    });
  }

  return items;
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function toBrDate(input: string) {
  if (!input) return new Date().toLocaleDateString("pt-BR");
  const parsed = Date.parse(input);
  if (Number.isNaN(parsed)) return new Date().toLocaleDateString("pt-BR");
  return new Date(parsed).toLocaleDateString("pt-BR");
}

function isScandalCandidate(item: FeedItem) {
  const text = `${item.title} ${item.description}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return SCANDAL_KEYWORDS.some((keyword) => text.includes(keyword));
}

function makeSubtitle(sourceOrg: string, dateBr: string) {
  return `Monitoramento automatico de ${sourceOrg} (${dateBr})`;
}

function summarize(description: string) {
  const clean = stripHtml(description);
  if (!clean) return "Registro automatico de caso com base em publicacao oficial.";
  return clean.length > 360 ? `${clean.slice(0, 357)}...` : clean;
}

function inferFraudType(text: string) {
  for (const pattern of FRAUD_PATTERNS) {
    if (pattern.match.test(text)) {
      return pattern.label;
    }
  }
  return "irregularidades em apuracao";
}

function inferStatusAndStage(text: string): { status: Scandal["status"]; stage: string } {
  for (const pattern of STATUS_PATTERNS) {
    if (pattern.match.test(text)) {
      return { status: pattern.status, stage: pattern.stage };
    }
  }
  return { status: "investigacao", stage: "investigacao preliminar" };
}

function inferLocation(text: string): { estado: string | null; cidade: string | null } {
  for (const pattern of STATE_PATTERNS) {
    if (pattern.match.test(text)) {
      return { estado: pattern.uf, cidade: pattern.city || null };
    }
  }
  return { estado: null, cidade: null };
}

function inferOrganizations(sourceOrg: string, text: string) {
  const orgs = new Set<string>([sourceOrg]);
  if (/\bpf\b|policia federal/i.test(text)) orgs.add("Polícia Federal");
  if (/\bcgu\b|controladoria/i.test(text)) orgs.add("Controladoria-Geral da União");
  if (/\bcnj\b|conselho nacional de justica|conselho nacional de justiça/i.test(text)) orgs.add("Conselho Nacional de Justiça");
  if (/receita federal|\brfb\b/i.test(text)) orgs.add("Receita Federal");
  if (/ministerio da justica|ministério da justiça|\bmj\b/i.test(text)) orgs.add("Ministério da Justiça");
  if (/\bmpf\b|ministerio publico federal|ministério público federal/i.test(text)) orgs.add("Ministério Público Federal");
  return [...orgs];
}

function inferEventType(text: string): "documento" | "denuncia" | "prisao" | "decisao" {
  if (/pris[aã]o|mandado|captura/i.test(text)) return "prisao";
  if (/den[uú]ncia|indiciad/i.test(text)) return "denuncia";
  if (/decis[aã]o|senten[cç]a|julgamento|ac[oó]rd[aã]o/i.test(text)) return "decisao";
  return "documento";
}

function inferGlossary(text: string) {
  const glossary: Record<string, string> = {
    "Fonte oficial": "Comunicado ou registro publicado por orgao publico com rastreabilidade de origem.",
  };

  if (/corrup|propina|peculato/i.test(text)) {
    glossary.Corrupcao = "Pratica de obter vantagem indevida por meio de abuso de funcao publica ou privada.";
  }
  if (/fraude/i.test(text)) {
    glossary.Fraude = "Ato de enganar para obter ganho indevido, inclusive em contratos e execucao de politicas publicas.";
  }
  if (/lavagem/i.test(text)) {
    glossary["Lavagem de dinheiro"] = "Dissimular origem ilicita de recursos para aparentar legalidade.";
  }
  if (/licitac|contrat/i.test(text)) {
    glossary.Licitacao = "Processo formal de contratacao publica que deve seguir regras de competitividade e transparencia.";
  }

  return glossary;
}

function inferValueText(text: string) {
  const money = text.match(/r\$\s?[\d\.]+(?:,\d+)?\s*(?:milh[oõ]es|milh[aã]o|mil|bi|bilh[oõ]es)?/i);
  return money?.[0] ? money[0].replace(/\s+/g, " ") : "Nao estimado";
}

function buildScandalFromFeed(source: OfficialSource, item: FeedItem): Scandal {
  const dateBr = toBrDate(item.pubDate);
  const title = item.title.trim();
  const slug = slugify(`${source.id}-${title}`).slice(0, 120) || slugify(`${source.id}-${Date.now()}`);
  const summary = summarize(item.description);
  const details = `${summary}${item.link ? ` Fonte: ${item.link}` : ""}`;
  const combinedText = `${title} ${summary}`;
  const { status, stage } = inferStatusAndStage(combinedText);
  const fraudType = inferFraudType(combinedText);
  const { estado, cidade } = inferLocation(combinedText);
  const involvedOrgs = inferOrganizations(source.org, combinedText);
  const eventType = inferEventType(combinedText);
  const valueText = inferValueText(combinedText);
  const glossary = inferGlossary(combinedText);
  const primaryOrg = involvedOrgs[0] || source.org;

  return {
    id: slug,
    titulo: title,
    subtitulo: makeSubtitle(source.org, dateBr),
    status,
    ultimaAtualizacao: dateBr,
    valorEnvolvido: valueText,
    orgaosEnvolvidos: involvedOrgs,
    resumo30s: summary,
    apelidoOperacao: /opera[cç][aã]o/i.test(combinedText) ? title : null,
    cidade,
    estado,
    tipoFraude: fraudType,
    faseProcessual: stage,
    explicacaoSimples:
      "Caso identificado em publicacao oficial e estruturado automaticamente para acompanhamento civico inicial.",
    explicacaoDetalhada: details,
    explicacaoTecnica:
      "Registro capturado por crawler oficial, classificado por heuristicas semanticas e preparado para validacao editorial humana.",
    fatosConfirmados: [
      `Publicacao oficial detectada em ${dateBr} por ${primaryOrg}.`,
      item.link ? `Origem rastreavel: ${item.link}` : "Origem rastreavel registrada no portal oficial.",
    ],
    emInvestigacao: [
      "Quantificacao de dano financeiro total ainda em consolidacao.",
      "Mapeamento completo de atores e conexoes processuais em andamento.",
    ],
    narrativasPoliticas: [
      "Classificacao automatica sujeita a revisao editorial para evitar inferencias indevidas.",
    ],
    timeline: [
      {
        data: dateBr,
        tipo: eventType,
        titulo: "Publicacao oficial identificada",
        descricao: summary,
        orgaoRelacionado: primaryOrg,
        iaExplica: "Item capturado automaticamente de fonte oficial para acompanhamento do caso.",
        documentoAssociado: title,
      },
      {
        data: dateBr,
        tipo: "relatorio",
        titulo: "Triagem automatizada concluida",
        descricao: `Classificacao inicial definida como ${fraudType} em fase ${stage}.`,
        orgaoRelacionado: primaryOrg,
        iaExplica: "A triagem automatica organiza os dados para facilitar auditoria e acompanhamento publico.",
        documentoAssociado: title,
      }
    ],
    envolvidos: involvedOrgs.map((orgName, index) => ({
      id: `${slugify(orgName)}-${index + 1}`,
      nome: orgName,
      aliases: [orgName],
      tipo: "orgao",
      papel: index === 0 ? "Orgao fonte da publicacao oficial" : "Orgao citado na publicacao oficial",
      statusJuridico: "citado",
      grauCentralidade: index === 0 ? 88 : 72,
      relacoesPrincipais: ["Vinculo com publicacao oficial"],
      documentosCitados: [slug],
      eventosRelacionados: ["Publicacao oficial identificada"],
      fontes: [item.link || source.url],
      miniBio: null,
      fatosConfirmados: ["Presenca nominal na fonte oficial coletada."],
      pontosEmDisputa: [],
      observacaoJuridica: "Mencao institucional nao implica responsabilidade individual.",
    })) as Scandal["envolvidos"],
    votos: [],
    documentos: [
      {
        id: slug,
        titulo: title,
        tipo: "Publicacao oficial",
        data: dateBr,
        orgaoFonte: source.org,
        resumoIA: summary,
        linkOrigem: item.link,
        confiabilidade: "alta",
        grauRelevancia: eventType === "documento" ? "media" : "alta",
        trechosChave: [summary],
        envolvidosCitados: involvedOrgs,
      },
    ],
    glossario: glossary,
    mudancasHoje: [
      "Novo item capturado automaticamente de fonte oficial.",
      `Classificacao inicial: ${fraudType} (${stage}).`,
    ],
    processos: [],
    fluxoFinanceiro: [],
    reacoesPublicas: [
      {
        tipo: "nota_oficial",
        fonte: source.org,
        data: dateBr,
        texto: "Comunicado oficial utilizado como base inicial de acompanhamento do caso.",
      },
    ],
  } as Scandal;
}

async function upsertScandalFromFeed(source: OfficialSource, item: FeedItem) {
  const pool = getPgPool();
  const dateBr = toBrDate(item.pubDate);
  const title = item.title.trim();
  const slug = slugify(`${source.id}-${title}`).slice(0, 120) || slugify(`${source.id}-${Date.now()}`);
  const summary = summarize(item.description);
  const description = `${summary}${item.link ? ` Fonte: ${item.link}` : ""}`;

  const timelineJson = [
    {
      data: dateBr,
      tipo: "documento",
      titulo: "Publicacao oficial identificada",
      descricao: summary,
      orgaoRelacionado: source.org,
      iaExplica: "Item capturado automaticamente de fonte oficial para acompanhamento do caso.",
      documentoAssociado: title,
    },
  ];

  const docsJson = [
    {
      id: slug,
      titulo: title,
      tipo: "Publicacao oficial",
      data: dateBr,
      orgaoFonte: source.org,
      resumoIA: summary,
      linkOrigem: item.link,
      confiabilidade: "media",
      grauRelevancia: "media",
      trechosChave: [summary],
      envolvidosCitados: [],
    },
  ];

  await pool.query(
    `
      INSERT INTO scandals (
        slug,
        title,
        subtitle,
        status,
        involved_value,
        involved_orgs,
        summary_30s,
        explanation_simple,
        explanation_detailed,
        explanation_technical,
        confirmed_facts,
        under_investigation,
        political_narratives,
        timeline_json,
        involved_entities_json,
        votes_json,
        documents_json,
        glossary_json,
        changes_today,
        updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb,$19, now()
      )
      ON CONFLICT (slug) DO UPDATE SET
        title = EXCLUDED.title,
        subtitle = EXCLUDED.subtitle,
        involved_orgs = EXCLUDED.involved_orgs,
        summary_30s = EXCLUDED.summary_30s,
        explanation_simple = EXCLUDED.explanation_simple,
        explanation_detailed = EXCLUDED.explanation_detailed,
        explanation_technical = EXCLUDED.explanation_technical,
        timeline_json = EXCLUDED.timeline_json,
        documents_json = EXCLUDED.documents_json,
        changes_today = EXCLUDED.changes_today,
        updated_at = now()
    `,
    [
      slug,
      title,
      makeSubtitle(source.org, dateBr),
      "investigacao",
      "Nao estimado",
      [source.org],
      summary,
      "Caso registrado automaticamente a partir de fonte oficial e aguardando consolidacao editorial.",
      description,
      "Ingestao automatica de noticia oficial com marcacao inicial de risco.",
      [],
      [summary],
      [],
      JSON.stringify(timelineJson),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify(docsJson),
      JSON.stringify({}),
      ["Novo item capturado automaticamente de fonte oficial"],
    ],
  );
}

export async function harvestOfficialScandals() {
  const results: HarvestResult[] = [];
  const harvestedScandals = new Map<string, Scandal>();

  for (const source of OFFICIAL_SOURCES) {
    const result: HarvestResult = {
      source: source.org,
      fetched: 0,
      matched: 0,
      upserted: 0,
      errors: [],
    };

    try {
      const response = await axios.get(source.url, {
        timeout: 15000,
        responseType: "text",
        maxContentLength: 5 * 1024 * 1024,
        maxBodyLength: 5 * 1024 * 1024,
        maxRedirects: 3,
        proxy: false,
        beforeRedirect: assertRedirectStaysPublicHttps,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 transparenciabr-harvester/1.0",
          Accept: "text/html,application/xhtml+xml,application/xml,text/xml;q=0.9,*/*;q=0.8",
        },
      });

      const payload = String(response.data || "");
      const items = source.format === "rss" ? parseItemsFromXml(payload) : parseItemsFromHtml(source.url, payload);
      result.fetched = items.length;
      const matched = items.filter(isScandalCandidate).slice(0, 30);
      result.matched = matched.length;

      for (const item of matched) {
        const scandal = buildScandalFromFeed(source, item);
        harvestedScandals.set(scandal.id, scandal);

        try {
          await upsertScandalFromFeed(source, item);
          result.upserted += 1;
        } catch (error) {
          result.errors.push(`upsert: ${(error as Error).message}`);
        }
      }
    } catch (error) {
      result.errors.push(`fetch: ${(error as Error).message}`);
    }

    results.push(result);
  }

  const scandals = [...harvestedScandals.values()];
  await fs.writeFile(
    OFFICIAL_CACHE_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalScandals: scandals.length,
        scandals,
      },
      null,
      2,
    ),
    "utf8",
  );

  return {
    generatedAt: new Date().toISOString(),
    totalSources: OFFICIAL_SOURCES.length,
    totalFetched: results.reduce((acc, item) => acc + item.fetched, 0),
    totalMatched: results.reduce((acc, item) => acc + item.matched, 0),
    totalUpserted: results.reduce((acc, item) => acc + item.upserted, 0),
    cacheFile: OFFICIAL_CACHE_FILE,
    cacheScandals: scandals.length,
    results,
  };
}

async function main() {
  const report = await harvestOfficialScandals();
  console.log(JSON.stringify(report, null, 2));
  await closePgPool();
  if (report.results.some((result) => result.errors.length > 0)) process.exitCode = 1;
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().catch((error) => {
    console.error("[harvest-official-scandals] falha:", error);
    process.exitCode = 1;
  });
}
