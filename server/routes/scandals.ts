import { RequestHandler } from "express";
import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getScandals, getScandalBySlug, Scandal } from "../postgres/scandalAdapter";
import { SCANDALS_FALLBACK } from "../data/scandalsFallback";
import { normalizeScandalStatus } from "../postgres/scandalAdapter";
import { getPgPool } from "../postgres/client";
import { sessionUser } from "../security/auth";
import { getScandalFeatureMetrics, recordScandalFeatureEvent } from "../observability/scandalFeatureTelemetry";
import type {
  ScandalCaseDetail,
  ScandalDocument,
  ScandalEntity,
  ScandalEvidenceItem,
  ScandalGraphLink,
  ScandalGraphNode,
  ScandalLiveUpdate,
  ScandalMoneyFlowStep,
  ScandalPublicContextItem,
  ScandalSectionsResponse,
  ScandalTimelineEvent,
} from "@shared/api";
import { classificarCobertura } from "@shared/estado-base";

const TIMELINE_FILTERS = [
  "decisao",
  "denuncia",
  "prisao",
  "busca",
  "delacao",
  "recurso",
  "votacao",
  "relatorio",
  "bloqueio",
  "soltura",
  "anulacao",
  "condenacao",
];

const LEGAL_ALERTS = [
  "Investigação não implica condenação.",
  "Alegações atribuídas à acusação e à defesa são separadas dos fatos confirmados.",
  "Decisões podem ser revistas por recurso ou anulação processual.",
  "O status processual reflete a última atualização editorial disponível.",
];

const slugSchema = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .regex(/^[a-z0-9-]+$/, "slug inválido");

const userIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9._:@-]+$/, "userId inválido");

const learningTrackSchema = z.enum(["iniciante", "investigativo", "juridico"]);

const checkpointsSchema = z
  .object({
    overview: z.boolean().optional(),
    evidence: z.boolean().optional(),
    graph: z.boolean().optional(),
  })
  .strict();

const featureEventSchema = z.object({
  feature: z.enum(["replay", "semantic", "learning"]),
  action: z.string().trim().min(1).max(80).regex(/^[a-z0-9._:-]+$/i, "ação inválida"),
  userId: userIdSchema.optional(),
});

const writeRateWindowMs = Math.max(1000, Number(process.env.SCANDAL_WRITE_RATE_WINDOW_MS || 60000));
const writeRateMax = Math.max(1, Number(process.env.SCANDAL_WRITE_RATE_MAX || 120));
const writeRateBucket = new Map<string, { count: number; resetAt: number }>();
const OFFICIAL_CACHE_FILE = path.resolve(process.cwd(), "server/data/scandalsOfficialCache.json");

async function readOfficialScandalsCache(): Promise<Scandal[]> {
  try {
    const raw = await fs.readFile(OFFICIAL_CACHE_FILE, "utf8");
    const parsed = JSON.parse(raw) as { scandals?: Scandal[] };
    return Array.isArray(parsed.scandals) ? parsed.scandals : [];
  } catch {
    return [];
  }
}

export function normalizeScandalText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s[-|–—].*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Sinônimos de busca por tema conhecido. Servem só para encontrar registros
 * já existentes (dossiê ou monitoramento); nunca criam caso nem vínculo.
 */
export const SCANDAL_THEME_SYNONYMS: Record<string, string[]> = {
  inss: ["inss", "aposentados", "pensionistas", "descontos indevidos", "fraude nos descontos", "operacao sem desconto", "sem desconto", "descontos associativos", "cpmi do inss", "conafer"],
  mensalao: ["mensalao", "acao penal 470", "ap 470"],
  "banco master": ["banco master", "caso master", "vorcaro", "brb master", "operacao compliance zero", "compliance zero", "liquidacao extrajudicial master"],
  "lava jato": ["lava jato", "petrolao", "petrobras"],
  "orcamento secreto": ["orcamento secreto", "emendas de relator", "rp9", "rp 9"],
  rachadinha: ["rachadinha", "rachadinhas"],
  joias: ["joias", "presentes sauditas", "arabia saudita"],
  "8 de janeiro": ["8 de janeiro", "oito de janeiro", "invasao dos tres poderes", "atos de 8 de janeiro"],
  americanas: ["americanas", "lojas americanas"],
};

export function expandScandalSearchTerms(query: string): string[] {
  const normalized = normalizeScandalText(query);
  if (!normalized) return [];
  const terms = new Set<string>([normalized]);
  for (const synonyms of Object.values(SCANDAL_THEME_SYNONYMS)) {
    if (synonyms.some((term) => normalized.includes(term) || term.includes(normalized))) {
      synonyms.forEach((term) => terms.add(term));
    }
  }
  return [...terms];
}

export function matchesScandalSearch(fields: Array<string | null | undefined>, query: string): boolean {
  const terms = expandScandalSearchTerms(query);
  if (terms.length === 0) return true;
  const haystack = normalizeScandalText(fields.filter(Boolean).join(" "));
  // Busca temática: qualquer sinônimo. Busca livre: frase ou todas as palavras.
  if (terms.length > 1) return terms.some((term) => haystack.includes(term));
  const [only] = terms;
  return haystack.includes(only) || only.split(" ").every((word) => haystack.includes(word));
}

/** Deduplica por id e por título normalizado (mesmo caso vindo de fontes distintas). */
export function dedupeScandals(items: Scandal[]): Scandal[] {
  const seen = new Set<string>();
  const result: Scandal[] = [];
  for (const item of items) {
    if (!item?.id) continue;
    const keys = [`id:${item.id}`, normalizeScandalText(item.titulo) ? `title:${normalizeScandalText(item.titulo)}` : ""].filter(Boolean);
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    result.push(item);
  }
  return result;
}

export function mergeScandalSources(primary: Scandal[], secondary: Scandal[], tertiary: Scandal[]) {
  return dedupeScandals([...primary, ...secondary, ...tertiary]);
}

// A notícia oficial sobre uma operação não é, sozinha, um escândalo político.
// A listagem pública exige um vínculo político explícito no texto ou nas entidades.
function hasDocumentedPoliticalLink(item: Scandal) {
  if (String(item.explicacaoSimples || "").toLowerCase().includes("aprovado editorialmente")) return true;
  const text = `${item.titulo || ""} ${item.resumo30s || ""} ${item.explicacaoDetalhada || ""}`
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const politicalTerms = /\b(deputad|senad|minist|governador|prefeit|vereador|candidat|parlamentar|congress|partido|mandato|gabinete|assembleia legislativa|camara dos deputados|senado federal)\w*/;
  const namedPerson = Array.isArray(item.envolvidos) && item.envolvidos.some((entity: any) =>
    entity?.tipo === "pessoa" && typeof entity?.nome === "string" && entity.nome.trim().length > 3,
  );
  return politicalTerms.test(text) && namedPerson;
}

function parseSlug(rawSlug: unknown) {
  const parsed = slugSchema.safeParse(rawSlug);
  return parsed.success ? parsed.data : null;
}

function enforceWriteRateLimit(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1], route: string) {
  const ip = req.ip || "unknown";
  const key = `${route}:${ip}`;
  const now = Date.now();
  const current = writeRateBucket.get(key);

  if (!current || now >= current.resetAt) {
    writeRateBucket.set(key, { count: 1, resetAt: now + writeRateWindowMs });
    return true;
  }

  if (current.count >= writeRateMax) {
    const retryAfterSeconds = Math.ceil((current.resetAt - now) / 1000);
    res.setHeader("Retry-After", String(Math.max(1, retryAfterSeconds)));
    res.status(429).json({ error: "Muitas requisicoes. Tente novamente em instantes." });
    return false;
  }

  current.count += 1;
  return true;
}

function enforceUserHeaderConsistency(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1], userId: string) {
  if (req.user && String(req.user.id) !== userId) {
    res.status(403).json({ error: "Identidade inconsistente na requisicao." });
    return false;
  }
  const headerUserId = req.headers["x-user-id"];
  if (!headerUserId) return true;

  const normalizedHeaderUserId = Array.isArray(headerUserId) ? headerUserId[0] : String(headerUserId);
  if (normalizedHeaderUserId && normalizedHeaderUserId !== userId) {
    res.status(403).json({ error: "Identidade inconsistente na requisicao." });
    return false;
  }

  return true;
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatSectionDate(value: string) {
  // Data ausente continua ausente; nunca substituir pela data de hoje.
  return value || "";
}

function normalizeTimelineItem(event: any, index: number, caseItem: ScandalCaseDetail): ScandalTimelineEvent {
  const tipo = ["decisao", "denuncia", "prisao", "busca", "delacao", "recurso", "votacao", "relatorio", "bloqueio", "soltura", "anulacao", "condenacao", "audiencia", "documento"].includes(event.tipo)
    ? event.tipo
    : "outro";

  return {
    data: formatSectionDate(event.data),
    tipo,
    titulo: event.titulo || `Marco ${index + 1}`,
    descricao: event.descricao || "Descrição não registrada na fonte.",
    envolvidosRelacionados: Array.isArray(event.envolvidosRelacionados) ? event.envolvidosRelacionados : [],
    documentoAssociado: event.documentoAssociado || null,
    orgaoRelacionado: event.orgaoRelacionado || null,
    impacto: event.impacto || "Impacto não registrado na fonte.",
    iaExplica: event.iaExplica || "Sem explicação adicional registrada.",
  };
}

function normalizeEntity(entity: any, index: number): ScandalEntity {
  return {
    id: entity.id || slugify(entity.nome || `entidade-${index + 1}`),
    nome: entity.nome || `Entidade ${index + 1}`,
    aliases: Array.isArray(entity.aliases) ? entity.aliases : [entity.nome || `Entidade ${index + 1}`],
    tipo: entity.tipo || "pessoa",
    subtipo: entity.subtipo || null,
    cargo: entity.cargo || null,
    organizacao: entity.organizacao || null,
    papel: entity.papel || "Papel não informado na fonte.",
    statusJuridico: entity.statusJuridico || entity.nivelEvidencia || "não informado",
    grauCentralidade: Number(entity.grauCentralidade ?? Math.max(1, 100 - index * 7)),
    relacoesPrincipais: Array.isArray(entity.relacoesPrincipais) ? entity.relacoesPrincipais : [],
    documentosCitados: Array.isArray(entity.documentosCitados) ? entity.documentosCitados : [],
    eventosRelacionados: Array.isArray(entity.eventosRelacionados) ? entity.eventosRelacionados : [],
    fontes: Array.isArray(entity.fontes) ? entity.fontes : entity.fonte ? [entity.fonte] : [],
    miniBio: entity.miniBio || null,
    fatosConfirmados: Array.isArray(entity.fatosConfirmados) ? entity.fatosConfirmados : [],
    pontosEmDisputa: Array.isArray(entity.pontosEmDisputa) ? entity.pontosEmDisputa : [],
    observacaoJuridica: entity.observacaoJuridica || null,
  };
}

function normalizeDocument(document: any, index: number, caseItem: ScandalCaseDetail): ScandalDocument {
  return {
    id: document.id || slugify(document.titulo || `documento-${index + 1}`),
    titulo: document.titulo || `Documento ${index + 1}`,
    tipo: document.tipo || "Documento",
    subtipo: document.subtipo || null,
    numeroProcesso: document.numeroProcesso || null,
    data: formatSectionDate(document.data),
    orgaoFonte: document.orgaoFonte || "Órgão não informado",
    resumoIA: document.resumoIA || "Resumo não registrado.",
    trechosChave: Array.isArray(document.trechosChave) ? document.trechosChave : [],
    envolvidosCitados: Array.isArray(document.envolvidosCitados) ? document.envolvidosCitados : [],
    grauRelevancia: document.grauRelevancia || "baixa",
    linkOrigem: document.linkOrigem || document.url || null,
    confiabilidade: document.confiabilidade || "baixa",
    textoOriginal: document.textoOriginal || null,
    textoExplicado: document.textoExplicado || document.resumoIA || null,
    versaoOriginal: document.versaoOriginal || null,
    versaoExplicada: document.versaoExplicada || null,
  };
}

function buildMoneyFlow(caseItem: ScandalCaseDetail): ScandalMoneyFlowStep[] {
  if (Array.isArray(caseItem.fluxoFinanceiro) && caseItem.fluxoFinanceiro.length > 0) {
    return caseItem.fluxoFinanceiro;
  }

  return [];

}

function buildScandalSections(caseItem: ScandalCaseDetail): ScandalSectionsResponse {
  const timeline = (Array.isArray(caseItem.timeline) ? caseItem.timeline : []).map((event, index) => normalizeTimelineItem(event, index, caseItem));
  const entities = (Array.isArray(caseItem.envolvidos) ? caseItem.envolvidos : []).map((entity, index) => normalizeEntity(entity, index));
  const documents = (Array.isArray(caseItem.documentos) ? caseItem.documentos : []).map((document, index) => normalizeDocument(document, index, caseItem));
  const moneyFlow = buildMoneyFlow(caseItem);

  const graphNodes: ScandalGraphNode[] = [
    { id: `case:${caseItem.id}`, label: caseItem.titulo, kind: "case", group: "caso", size: 22, status: caseItem.status },
    ...entities.map((entity) => ({ id: `entity:${entity.id}`, label: entity.nome, kind: entity.tipo, group: entity.tipo, size: Math.max(8, Math.min(18, entity.grauCentralidade / 8)), status: entity.statusJuridico })),
    ...documents.slice(0, 8).map((document) => ({ id: `doc:${document.id}`, label: document.titulo, kind: "evento" as const, group: "documento", size: document.grauRelevancia === "alta" ? 12 : 9, status: document.confiabilidade })),
    ...timeline.slice(0, 8).map((event, index) => ({ id: `event:${index}`, label: event.titulo, kind: "evento" as const, group: event.tipo, size: 7, status: event.tipo })),
    ...moneyFlow.map((step, index) => ({ id: `flow:${index}`, label: step.destino, kind: "conta" as const, group: step.tipo, size: 8, status: step.tipo })),
  ];

  const graphLinks: ScandalGraphLink[] = [
    ...entities.map<ScandalGraphLink>((entity) => ({ source: `case:${caseItem.id}`, target: `entity:${entity.id}`, relation: "ligado a", label: entity.papel, kind: entity.tipo === "empresa" ? "financa" as const : "institucional" as const, confirmacao: entity.statusJuridico === "confirmado" ? "confirmado" as const : entity.statusJuridico === "contestado" ? "contestado" as const : "investigado" as const, temporalidade: caseItem.ultimaAtualizacao })),
    ...documents.slice(0, 8).map((document) => ({ source: `entity:${slugify(document.envolvidosCitados[0] || caseItem.titulo)}`, target: `doc:${document.id}`, relation: "citado em", label: document.tipo, kind: "juridico" as const, confirmacao: "citado" as const, temporalidade: document.data })),
    ...timeline.slice(0, 8).map((event, index) => ({ source: `case:${caseItem.id}`, target: `event:${index}`, relation: "gerou", label: event.tipo, kind: "temporal" as const, confirmacao: "citado" as const, temporalidade: event.data })),
    ...moneyFlow.map((step, index) => ({ source: `case:${caseItem.id}`, target: `flow:${index}`, relation: step.tipo, label: step.tipo, kind: "financa" as const, confirmacao: "investigado" as const, temporalidade: step.data || caseItem.ultimaAtualizacao })),
  ];

  const evidence = {
    confirmed: (caseItem.fatosConfirmados || []).map((item) => ({
      frase: item,
      nivelEvidencia: "confirmado" as const,
      fonte: "Registrado no dossiê; fonte não detalhada neste campo",
      data: caseItem.ultimaAtualizacao,
      observacaoLegal: "Classificado como confirmado no dossiê; confira o documento citado.",
      categoria: "fato_confirmado" as const,
    })),
    disputed: (caseItem.emInvestigacao || []).map((item) => ({
      frase: item,
      nivelEvidencia: "investigado" as const,
      fonte: "Pontos em análise",
      data: caseItem.ultimaAtualizacao,
      observacaoLegal: "Ainda depende de consolidação probatória.",
      categoria: "investigacao" as const,
    })),
    narratives: (caseItem.narrativasPoliticas || []).map((item) => ({
      frase: item,
      nivelEvidencia: "contestado" as const,
      fonte: "Narrativa pública",
      data: caseItem.ultimaAtualizacao,
      observacaoLegal: "Repercussão / posição política separada de prova documental.",
      categoria: "narrativa" as const,
    })),
  };

  const publicContext: ScandalPublicContextItem[] = (caseItem.reacoesPublicas && caseItem.reacoesPublicas.length > 0
    ? caseItem.reacoesPublicas
    : caseItem.narrativasPoliticas.map((texto, index) => ({
        tipo: index % 2 === 0 ? "manifestacao" : "repercussao",
        fonte: "Cobertura pública",
        data: caseItem.ultimaAtualizacao,
        texto,
      }))) as ScandalPublicContextItem[];

  const updates: ScandalLiveUpdate[] = (caseItem.mudancasHoje || []).map((texto, index) => ({
    tipo: index === 0 ? "status" : index === 1 ? "documento" : "editorial",
    data: caseItem.ultimaAtualizacao,
    texto,
  }));

  return {
    overview: {
      status: caseItem.status,
      quickSummary: caseItem.resumo30s,
      blocks: [
        { title: "O que é o caso", value: caseItem.titulo, description: caseItem.subtitulo },
        { title: "Por que importa", value: caseItem.valorEnvolvido, description: "Impacto financeiro e institucional estimado." },
        { title: "Estágio atual", value: caseItem.status, description: caseItem.faseProcessual || "Fase processual não informada na fonte." },
        { title: "Principais atores", value: String(entities.length), description: "Entidades centrais presentes no caso." },
      ],
      principalActors: entities.slice(0, 6).map((entity) => entity.nome),
      criticalPoints: [...(caseItem.fatosConfirmados || []).slice(0, 3), ...(caseItem.emInvestigacao || []).slice(0, 2)],
      legalAlerts: LEGAL_ALERTS,
    },
    timeline: { items: timeline, filters: TIMELINE_FILTERS },
    entities: { items: entities, visibleCount: Math.min(entities.length, 12), totalCount: entities.length },
    graph: { nodes: graphNodes, links: graphLinks },
    documents: { items: documents, documentTypes: Array.from(new Set(documents.map((item) => item.tipo))).sort() },
    moneyFlow: { items: moneyFlow, mapLegend: ["Origem", "Intermediário", "Destino", "Ativo", "Lavagem"] },
    evidence,
    ai: {
      summary: caseItem.explicacaoDetalhada,
      prompts: [
        "Explique em linguagem simples",
        "Explique como jurista",
        "Explique como jornalista",
        "Explique como se eu tivesse 12 anos",
        "Quem são os principais atores?",
        "Qual foi o suposto mecanismo?",
        "O que já foi confirmado?",
        "O que ainda está em disputa?",
        "Por que esse caso é importante?",
      ],
      compareHints: ["valor estimado", "envolvidos", "órgãos", "documentos", "tempo de caso", "complexidade"],
    },
    publicContext: { items: publicContext },
    updates: { items: updates },
  };
}

const GEO_REFERENCE: Record<string, { lat: number; lng: number; city: string; state: string }> = {
  "sao paulo": { lat: -23.5505, lng: -46.6333, city: "São Paulo", state: "SP" },
  "rio de janeiro": { lat: -22.9068, lng: -43.1729, city: "Rio de Janeiro", state: "RJ" },
  "brasilia": { lat: -15.7939, lng: -47.8828, city: "Brasília", state: "DF" },
  "curitiba": { lat: -25.429, lng: -49.2671, city: "Curitiba", state: "PR" },
  "salvador": { lat: -12.9777, lng: -38.5016, city: "Salvador", state: "BA" },
  "fortaleza": { lat: -3.7319, lng: -38.5267, city: "Fortaleza", state: "CE" },
  "recife": { lat: -8.0476, lng: -34.877, city: "Recife", state: "PE" },
  "belo horizonte": { lat: -19.9167, lng: -43.9345, city: "Belo Horizonte", state: "MG" },
};

function normalizeGeoToken(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function inferCoordinates(label: string) {
  const normalized = normalizeGeoToken(label);
  const key = Object.keys(GEO_REFERENCE).find((item) => normalized.includes(item));
  if (!key) return null;
  const hit = GEO_REFERENCE[key];
  return {
    city: hit.city,
    state: hit.state,
    lat: hit.lat,
    lng: hit.lng,
    confidence: "high",
    geocoder: "reference-city-index",
  };
}

async function readPersistedGeography(slug: string) {
  try {
    const pool = getPgPool();
    const result = await pool.query(
      `
      SELECT route_id, flow_id, role, label, city, state, lat, lng, confidence, geocoder, updated_at
      FROM scandal_geo_points
      WHERE slug = $1
      ORDER BY flow_id, route_id
      `,
      [slug],
    );
    return result.rows;
  } catch {
    return [];
  }
}

async function persistGeography(slug: string, items: Array<{ flowId: string; routeId: string; role: string; label: string; city: string | null; state: string | null; lat: number | null; lng: number | null; confidence: string; geocoder: string }>) {
  if (items.length === 0) return;
  try {
    const pool = getPgPool();
    await Promise.all(
      items.map((item) =>
        pool.query(
          `
          INSERT INTO scandal_geo_points (
            slug, flow_id, route_id, role, label, city, state, lat, lng, confidence, geocoder, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
          ON CONFLICT (slug, route_id) DO UPDATE SET
            flow_id = EXCLUDED.flow_id,
            role = EXCLUDED.role,
            label = EXCLUDED.label,
            city = EXCLUDED.city,
            state = EXCLUDED.state,
            lat = EXCLUDED.lat,
            lng = EXCLUDED.lng,
            confidence = EXCLUDED.confidence,
            geocoder = EXCLUDED.geocoder,
            updated_at = now()
          `,
          [slug, item.flowId, item.routeId, item.role, item.label, item.city, item.state, item.lat, item.lng, item.confidence, item.geocoder],
        ),
      ),
    );
  } catch {
    // fallback sem persistência
  }
}

function buildGeographyFromMoneyFlow(slug: string, moneyFlow: ScandalMoneyFlowStep[]) {
  const items: Array<{ flowId: string; routeId: string; role: string; label: string; city: string | null; state: string | null; lat: number | null; lng: number | null; confidence: string; geocoder: string }> = [];

  moneyFlow.forEach((flow, index) => {
    const nodes = [
      { role: "origem", label: flow.origem },
      ...(flow.intermediario ? [{ role: "intermediario", label: flow.intermediario }] : []),
      { role: "destino", label: flow.destino },
    ];

    nodes.forEach((node, nodeIndex) => {
      const coords = inferCoordinates(node.label);
      items.push({
        flowId: flow.id || `${slug}-flow-${index}`,
        routeId: `${slug}-${index}-${nodeIndex}-${slugify(node.label)}`,
        role: node.role,
        label: node.label,
        city: coords?.city || null,
        state: coords?.state || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        confidence: coords?.confidence || "estimated",
        geocoder: coords?.geocoder || "heuristic",
      });
    });
  });

  return items;
}

export function ensureScandalCompleteness(scandal: Scandal): Scandal {
  // Defaults honestos: campo ausente é rotulado como não registrado.
  // Nunca inventar órgão, data, fonte oficial ou status de dossiê.
  const safeTitle = scandal.titulo || "Caso sem título registrado";
  const safeId = scandal.id || slugify(safeTitle) || "caso-sem-identificador";

  return {
    ...scandal,
    id: safeId,
    titulo: safeTitle,
    subtitulo: scandal.subtitulo || "Sem subtítulo editorial registrado.",
    status: normalizeScandalStatus(scandal.status),
    ultimaAtualizacao: scandal.ultimaAtualizacao || "",
    valorEnvolvido: scandal.valorEnvolvido || "Não informado",
    orgaosEnvolvidos: Array.isArray(scandal.orgaosEnvolvidos) ? scandal.orgaosEnvolvidos : [],
    resumo30s: scandal.resumo30s || "Resumo ainda não registrado.",
    explicacaoSimples: scandal.explicacaoSimples || "Explicação ainda não registrada. Monitoramento ou investigação não é acusação nem condenação.",
    explicacaoDetalhada:
      scandal.explicacaoDetalhada ||
      "Explicação detalhada ainda não registrada; confira os documentos e fontes citados.",
    explicacaoTecnica:
      scandal.explicacaoTecnica ||
      "Explicação técnica ainda não registrada.",
    fatosConfirmados: Array.isArray(scandal.fatosConfirmados) ? scandal.fatosConfirmados : [],
    emInvestigacao: Array.isArray(scandal.emInvestigacao) ? scandal.emInvestigacao : [],
    narrativasPoliticas: Array.isArray(scandal.narrativasPoliticas) ? scandal.narrativasPoliticas : [],
    timeline: Array.isArray(scandal.timeline) ? scandal.timeline : [],
    envolvidos: Array.isArray(scandal.envolvidos) ? scandal.envolvidos : [],
    documentos: Array.isArray(scandal.documentos) ? scandal.documentos : [],
    glossario:
      scandal.glossario && Object.keys(scandal.glossario).length > 0
        ? scandal.glossario
        : {
            investigação: "Fase em que fatos e evidências ainda estão sendo verificados.",
          },
    mudancasHoje: Array.isArray(scandal.mudancasHoje) ? scandal.mudancasHoje : [],
  };
}

/** Última atualização parseável dos registros (ISO ou dd/mm/aaaa); null sem data. */
export function ultimaColetaScandals(items: Array<{ ultimaAtualizacao?: string }>): string | null {
  let latest: number | null = null;
  for (const item of items) {
    const raw = String(item.ultimaAtualizacao ?? "").trim();
    if (!raw) continue;
    const br = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const time = br ? Date.UTC(Number(br[3]), Number(br[2]) - 1, Number(br[1])) : Date.parse(raw);
    if (Number.isFinite(time) && (latest === null || time > latest)) latest = time;
  }
  return latest === null ? null : new Date(latest).toISOString();
}

export const listScandals: RequestHandler = async (req, res) => {
  const officialCache = await readOfficialScandalsCache();
  const query = typeof req.query.q === "string" ? req.query.q.slice(0, 120) : "";
  // Envelope { items, cobertura }: base vazia, busca sem resultado e falha
  // de coleta são estados distintos — nunca um array vazio ambíguo que a UI
  // transforma em contadores zerados.
  const respond = (source: Scandal[], bancoFalhou: boolean) => {
    const naBase = source.filter(hasDocumentedPoliticalLink);
    const items = naBase
      .filter((item) =>
        matchesScandalSearch(
          [
            item.titulo,
            item.subtitulo,
            item.resumo30s,
            ...(Array.isArray(item.orgaosEnvolvidos) ? item.orgaosEnvolvidos : []),
            ...(Array.isArray(item.envolvidos) ? item.envolvidos.map((entity: any) => entity?.nome) : []),
          ],
          query,
        ),
      )
      .map(ensureScandalCompleteness);
    const cobertura = classificarCobertura({
      rotulo: "dossiês com vínculo político documentado",
      totalNaBase: bancoFalhou && naBase.length === 0 ? null : naBase.length,
      totalNoRecorte: items.length,
      filtroAtivo: Boolean(query),
      coletaFalhou: bancoFalhou && naBase.length === 0,
      coletaParcial: bancoFalhou && naBase.length > 0,
      coletadoEm: ultimaColetaScandals(naBase),
      oQueFalta: "curadoria com documento primário, vínculo pessoa–documento e revisão dupla para um caso sair do monitoramento e virar dossiê",
    });
    res.json({ items, cobertura });
  };

  try {
    const scandals = await getScandals();
    respond(mergeScandalSources(scandals, officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])), false);
  } catch (error) {
    console.error("Erro ao listar escândalos, usando fallback:", error);
    respond(mergeScandalSources([], officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])), true);
  }
};

export const getScandalDetails: RequestHandler = async (req, res) => {
  const officialCache = await readOfficialScandalsCache();

  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = parseSlug(rawSlug);
    if (!slug) {
      res.status(400).json({ error: "Slug inválido." });
      return;
    }
    const scandal = await getScandalBySlug(slug);
    if (scandal) {
      res.json(ensureScandalCompleteness(scandal));
      return;
    }

    const fallback = mergeScandalSources([], officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])).find((item) => item.id === slug);
    if (fallback) {
      res.json(ensureScandalCompleteness(fallback));
      return;
    }

    res.status(404).json({ error: "Escândalo não encontrado." });
  } catch (error) {
    console.error("Erro ao carregar detalhes do escândalo, usando fallback:", error);
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const fallback = mergeScandalSources([], officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])).find((item) => item.id === slug);
    if (fallback) {
      res.json(ensureScandalCompleteness(fallback));
      return;
    }

    res.status(500).json({ error: "Erro ao carregar detalhes do escândalo." });
  }
};

export const getScandalSections: RequestHandler = async (req, res) => {
  const officialCache = await readOfficialScandalsCache();

  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = parseSlug(rawSlug);
    if (!slug) {
      res.status(400).json({ error: "Slug inválido." });
      return;
    }
    const scandal = await getScandalBySlug(slug);
    const fallback = scandal ?? mergeScandalSources([], officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])).find((item) => item.id === slug) ?? null;

    if (!fallback) {
      res.status(404).json({ error: "Escândalo não encontrado." });
      return;
    }

    res.json(buildScandalSections(fallback as ScandalCaseDetail));
  } catch (error) {
    console.error("Erro ao carregar seções do escândalo:", error);
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const fallback = mergeScandalSources([], officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])).find((item) => item.id === slug);
    if (fallback) {
      res.json(buildScandalSections(fallback as ScandalCaseDetail));
      return;
    }

    res.status(500).json({ error: "Erro ao carregar seções do escândalo." });
  }
};

export const getScandalGeography: RequestHandler = async (req, res) => {
  const officialCache = await readOfficialScandalsCache();

  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = parseSlug(rawSlug);
    if (!slug) {
      res.status(400).json({ error: "Slug inválido." });
      return;
    }
    const scandal = await getScandalBySlug(slug);
    const fallback = scandal ?? mergeScandalSources([], officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])).find((item) => item.id === slug) ?? null;

    if (!fallback) {
      res.status(404).json({ error: "Escândalo não encontrado." });
      return;
    }

    const complete = ensureScandalCompleteness(fallback as Scandal);
    const moneyFlow = buildMoneyFlow(complete as ScandalCaseDetail);
    const computed = buildGeographyFromMoneyFlow(slug, moneyFlow);
    const persisted = await readPersistedGeography(slug);
    const payload = persisted.length > 0 ? persisted : computed;

    if (persisted.length === 0) {
      await persistGeography(slug, computed);
    }

    res.json({
      slug,
      updatedAt: new Date().toISOString(),
      source: persisted.length > 0 ? "database" : "computed",
      points: payload,
    });
  } catch (error) {
    console.error("Erro ao carregar geografia do escândalo:", error);
    res.status(500).json({ error: "Erro ao carregar geografia do escândalo." });
  }
};

export const postRefreshScandalGeography: RequestHandler = async (req, res) => {
  const officialCache = await readOfficialScandalsCache();

  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = parseSlug(rawSlug);
    if (!slug) {
      res.status(400).json({ error: "Slug inválido." });
      return;
    }

    if (!enforceWriteRateLimit(req, res, "scandal-geography-refresh")) {
      return;
    }


    const scandal = await getScandalBySlug(slug);
    const fallback = scandal ?? mergeScandalSources([], officialCache, (process.env.ENABLE_DEMO_DATA === "true" ? SCANDALS_FALLBACK as Scandal[] : [])).find((item) => item.id === slug) ?? null;

    if (!fallback) {
      res.status(404).json({ error: "Escândalo não encontrado." });
      return;
    }

    const complete = ensureScandalCompleteness(fallback as Scandal);
    const moneyFlow = buildMoneyFlow(complete as ScandalCaseDetail);
    const computed = buildGeographyFromMoneyFlow(slug, moneyFlow);
    await persistGeography(slug, computed);

    res.json({ success: true, slug, total: computed.length });
  } catch (error) {
    console.error("Erro ao atualizar geografia do escândalo:", error);
    res.status(500).json({ success: false, error: "Erro ao atualizar geografia do escândalo." });
  }
};

export const getScandalLearningProgress: RequestHandler = async (req, res) => {
  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = parseSlug(rawSlug);
    if (!slug) {
      res.status(400).json({ error: "Slug inválido." });
      return;
    }

    const rawUserId = typeof req.query.userId === "string" ? req.query.userId : "anon";
    const parsedUserId = userIdSchema.safeParse(rawUserId);
    if (!parsedUserId.success) {
      res.status(400).json({ error: "userId inválido." });
      return;
    }
    if (!enforceUserHeaderConsistency(req, res, parsedUserId.data)) return;
    const userId = parsedUserId.data;
    const pool = getPgPool();

    const result = await pool.query(
      `
      SELECT slug, user_id, track, checkpoints_json, score_best, score_last, attempts, updated_at
      FROM scandal_learning_progress
      WHERE slug = $1 AND user_id = $2
      LIMIT 1
      `,
      [slug, userId],
    );

    if (result.rowCount === 0) {
      res.json({
        slug,
        userId,
        track: "iniciante",
        checkpoints: {},
        scoreBest: 0,
        scoreLast: 0,
        attempts: 0,
      });
      return;
    }

    const row = result.rows[0];
    res.json({
      slug: row.slug,
      userId: row.user_id,
      track: row.track,
      checkpoints: row.checkpoints_json || {},
      scoreBest: row.score_best || 0,
      scoreLast: row.score_last || 0,
      attempts: row.attempts || 0,
      updatedAt: row.updated_at,
    });
  } catch (error) {
    console.error("Erro ao carregar progresso de aprendizado:", error);
    res.status(500).json({ error: "Erro ao carregar progresso de aprendizado." });
  }
};

export const postScandalLearningProgress: RequestHandler = async (req, res) => {
  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = parseSlug(rawSlug);
    if (!slug) {
      res.status(400).json({ error: "Slug inválido." });
      return;
    }

    if (!enforceWriteRateLimit(req, res, "scandal-learning-progress")) {
      return;
    }

    const userIdResult = userIdSchema.safeParse(typeof req.body?.userId === "string" ? req.body.userId : "anon");
    if (!userIdResult.success) {
      res.status(400).json({ error: "userId inválido." });
      return;
    }

    const trackResult = learningTrackSchema.safeParse(typeof req.body?.track === "string" ? req.body.track : "iniciante");
    if (!trackResult.success) {
      res.status(400).json({ error: "track inválida." });
      return;
    }

    const checkpointsResult = checkpointsSchema.safeParse(req.body?.checkpoints || {});
    if (!checkpointsResult.success) {
      res.status(400).json({ error: "checkpoints invalidos." });
      return;
    }

    const scoreBest = Number(req.body?.scoreBest || 0);
    const scoreLast = Number(req.body?.scoreLast || 0);
    const attempts = Number(req.body?.attempts || 0);
    if (!Number.isFinite(scoreBest) || !Number.isFinite(scoreLast) || !Number.isFinite(attempts)) {
      res.status(400).json({ error: "metricas invalidas." });
      return;
    }

    if (!enforceUserHeaderConsistency(req, res, userIdResult.data)) {
      return;
    }

    const userId = userIdResult.data;
    const track = trackResult.data;
    const checkpoints = checkpointsResult.data;

    const pool = getPgPool();
    await pool.query(
      `
      INSERT INTO scandal_learning_progress (
        slug, user_id, track, checkpoints_json, score_best, score_last, attempts, updated_at
      ) VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7, now())
      ON CONFLICT (slug, user_id) DO UPDATE SET
        track = EXCLUDED.track,
        checkpoints_json = EXCLUDED.checkpoints_json,
        score_best = EXCLUDED.score_best,
        score_last = EXCLUDED.score_last,
        attempts = EXCLUDED.attempts,
        updated_at = now()
      `,
      [slug, userId, track, JSON.stringify(checkpoints || {}), Math.max(0, scoreBest), Math.max(0, scoreLast), Math.max(0, attempts)],
    );

    recordScandalFeatureEvent({
      slug,
      feature: "learning",
      action: "progress_saved",
      userId,
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Erro ao salvar progresso de aprendizado:", error);
    res.status(500).json({ success: false, error: "Erro ao salvar progresso de aprendizado." });
  }
};

export const postScandalFeatureEvent: RequestHandler = async (req, res) => {
  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = parseSlug(rawSlug);
    if (!slug) {
      res.status(400).json({ error: "Slug inválido." });
      return;
    }

    if (!enforceWriteRateLimit(req, res, "scandal-feature-events")) {
      return;
    }

    const parsed = featureEventSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: "evento inválido." });
      return;
    }

    // Identidade só da sessão: userId do corpo/header era forjável e
    // atribuía eventos a qualquer usuário nas métricas do admin.
    const session = await sessionUser(req).catch(() => null);
    recordScandalFeatureEvent({
      slug,
      feature: parsed.data.feature,
      action: parsed.data.action,
      userId: session?.id ?? "anon",
    });

    res.status(202).json({ success: true });
  } catch (error) {
    console.error("Erro ao registrar evento de feature:", error);
    res.status(500).json({ success: false, error: "Erro ao registrar evento de feature." });
  }
};

export const getScandalFeatureMetricsRoute: RequestHandler = (req, res) => {
  const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
  const slug = parseSlug(rawSlug);
  if (!slug) {
    res.status(400).json({ error: "Slug inválido." });
    return;
  }

  res.json(getScandalFeatureMetrics(slug));
};
