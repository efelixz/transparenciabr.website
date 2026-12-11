import { Client } from "@opensearch-project/opensearch";
import type { ScandalCaseDetail, ScandalDocument, ScandalEntity, ScandalGraphLink, ScandalGraphNode, ScandalTimelineEvent } from "@shared/api";

const OPENSEARCH_URL = process.env.OPENSEARCH_URL || "http://127.0.0.1:9200";
const OPENSEARCH_INDEX = process.env.OPENSEARCH_SCANDAL_INDEX || "scandals";
const OPENSEARCH_USERNAME = process.env.OPENSEARCH_USERNAME || process.env.OPENSEARCH_USER || undefined;
const OPENSEARCH_PASSWORD = process.env.OPENSEARCH_PASSWORD || process.env.OPENSEARCH_PASS || undefined;

let client: Client | null = null;
let ensuredIndex = false;

function isOpenSearchEnabled() {
  return (process.env.OPENSEARCH_ENABLED || "false") === "true";
}

function getClient() {
  if (!isOpenSearchEnabled()) {
    return null;
  }

  if (client) {
    return client;
  }

  client = new Client({
    node: OPENSEARCH_URL,
    auth:
      OPENSEARCH_USERNAME && OPENSEARCH_PASSWORD
        ? {
            username: OPENSEARCH_USERNAME,
            password: OPENSEARCH_PASSWORD,
          }
        : undefined,
    ssl: process.env.OPENSEARCH_SSL === "true" ? { rejectUnauthorized: process.env.OPENSEARCH_SSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
  });

  return client;
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildTextBlob(caseItem: ScandalCaseDetail, entities: ScandalEntity[], documents: ScandalDocument[], timeline: ScandalTimelineEvent[]) {
  return [
    caseItem.titulo,
    caseItem.subtitulo,
    caseItem.apelidoOperacao,
    caseItem.cidade,
    caseItem.estado,
    caseItem.tipoFraude,
    caseItem.faseProcessual,
    caseItem.status,
    caseItem.valorEnvolvido,
    caseItem.orgaosEnvolvidos.join(" "),
    caseItem.resumo30s,
    caseItem.explicacaoSimples,
    caseItem.explicacaoDetalhada,
    caseItem.explicacaoTecnica,
    caseItem.fatosConfirmados.join(" "),
    caseItem.emInvestigacao.join(" "),
    caseItem.narrativasPoliticas.join(" "),
    caseItem.mudancasHoje.join(" "),
    caseItem.processos?.join(" ") || "",
    entities.flatMap((entity) => [entity.nome, ...(entity.aliases || []), entity.papel, entity.statusJuridico, entity.organizacao || "", entity.cargo || "", ...(entity.relacoesPrincipais || [])]).join(" "),
    documents.flatMap((document) => [document.titulo, document.tipo, document.subtipo || "", document.numeroProcesso || "", document.orgaoFonte, document.resumoIA, ...(document.trechosChave || []), ...(document.envolvidosCitados || [])]).join(" "),
    timeline.map((event) => `${event.data} ${event.tipo} ${event.titulo} ${event.descricao} ${event.impacto || ""} ${event.orgaoRelacionado || ""}`).join(" "),
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildScandalSearchDocument(
  caseItem: ScandalCaseDetail,
  payload: {
    entities: ScandalEntity[];
    documents: ScandalDocument[];
    timeline: ScandalTimelineEvent[];
    graphNodes: ScandalGraphNode[];
    graphLinks: ScandalGraphLink[];
  },
) {
  return {
    id: caseItem.id,
    slug: caseItem.id,
    title: caseItem.titulo,
    subtitle: caseItem.subtitulo,
    status: caseItem.status,
    updatedAt: caseItem.ultimaAtualizacao,
    amount: caseItem.valorEnvolvido,
    orgs: caseItem.orgaosEnvolvidos,
    city: caseItem.cidade || null,
    state: caseItem.estado || null,
    operationAlias: caseItem.apelidoOperacao || null,
    fraudType: caseItem.tipoFraude || null,
    processStage: caseItem.faseProcessual || null,
    summary30s: caseItem.resumo30s,
    summary2m: caseItem.explicacaoSimples,
    detail: caseItem.explicacaoDetalhada,
    technical: caseItem.explicacaoTecnica,
    entities: payload.entities.map((entity) => ({
      id: entity.id,
      name: entity.nome,
      type: entity.tipo,
      status: entity.statusJuridico,
      role: entity.papel,
      centrality: entity.grauCentralidade,
      aliases: entity.aliases,
      sources: entity.fontes,
    })),
    documents: payload.documents.map((document) => ({
      id: document.id,
      title: document.titulo,
      type: document.tipo,
      source: document.orgaoFonte,
      date: document.data,
      relevance: document.grauRelevancia,
      confidence: document.confiabilidade,
    })),
    timeline: payload.timeline.map((event) => ({
      date: event.data,
      type: event.tipo,
      title: event.titulo,
      org: event.orgaoRelacionado,
      impact: event.impacto,
    })),
    graph: {
      nodes: payload.graphNodes.length,
      links: payload.graphLinks.length,
    },
    facts: caseItem.fatosConfirmados,
    underInvestigation: caseItem.emInvestigacao,
    narratives: caseItem.narrativasPoliticas,
    legalAlerts: [
      "Investigação não implica condenação.",
      "Alegações foram separadas de fatos confirmados.",
      "Decisões podem ser revistas por recurso.",
    ],
    searchBlob: buildTextBlob(caseItem, payload.entities, payload.documents, payload.timeline),
  };
}

export async function ensureOpenSearchIndex() {
  const current = getClient();
  if (!current || ensuredIndex) {
    return;
  }

  const exists = await current.indices.exists({ index: OPENSEARCH_INDEX });
  if ((exists as any).body === true || exists.statusCode === 200) {
    ensuredIndex = true;
    return;
  }

  await current.indices.create({
    index: OPENSEARCH_INDEX,
    body: {
      settings: {
        analysis: {
          analyzer: {
            portuguese_min: {
              type: "custom",
              tokenizer: "standard",
              filter: ["lowercase", "asciifolding"],
            },
          },
        },
      },
      mappings: {
        properties: {
          id: { type: "keyword" },
          slug: { type: "keyword" },
          title: {
            type: "text",
            fields: {
              keyword: { type: "keyword" },
            },
            analyzer: "portuguese_min",
          },
          subtitle: { type: "text", analyzer: "portuguese_min" },
          status: { type: "keyword" },
          updatedAt: { type: "date", format: "strict_date_optional_time||dd/MM/yyyy||yyyy-MM-dd" },
          amount: { type: "keyword" },
          orgs: { type: "keyword" },
          city: { type: "keyword" },
          state: { type: "keyword" },
          operationAlias: { type: "text", analyzer: "portuguese_min" },
          fraudType: { type: "keyword" },
          processStage: { type: "keyword" },
          summary30s: { type: "text", analyzer: "portuguese_min" },
          summary2m: { type: "text", analyzer: "portuguese_min" },
          detail: { type: "text", analyzer: "portuguese_min" },
          technical: { type: "text", analyzer: "portuguese_min" },
          searchBlob: { type: "text", analyzer: "portuguese_min" },
          legalAlerts: { type: "text", analyzer: "portuguese_min" },
          facts: { type: "text", analyzer: "portuguese_min" },
          underInvestigation: { type: "text", analyzer: "portuguese_min" },
          narratives: { type: "text", analyzer: "portuguese_min" },
          entities: {
            type: "nested",
            properties: {
              id: { type: "keyword" },
              name: { type: "text", analyzer: "portuguese_min" },
              type: { type: "keyword" },
              status: { type: "keyword" },
              role: { type: "text", analyzer: "portuguese_min" },
              centrality: { type: "integer" },
              aliases: { type: "keyword" },
              sources: { type: "keyword" },
            },
          },
          documents: {
            type: "nested",
            properties: {
              id: { type: "keyword" },
              title: { type: "text", analyzer: "portuguese_min" },
              type: { type: "keyword" },
              source: { type: "keyword" },
              date: { type: "keyword" },
              relevance: { type: "keyword" },
              confidence: { type: "keyword" },
            },
          },
          timeline: {
            type: "nested",
            properties: {
              date: { type: "keyword" },
              type: { type: "keyword" },
              title: { type: "text", analyzer: "portuguese_min" },
              org: { type: "keyword" },
              impact: { type: "text", analyzer: "portuguese_min" },
            },
          },
          graph: {
            properties: {
              nodes: { type: "integer" },
              links: { type: "integer" },
            },
          },
        },
      },
    },
  });

  ensuredIndex = true;
}

export async function indexScandalDocument(document: ReturnType<typeof buildScandalSearchDocument>) {
  const current = getClient();
  if (!current) {
    return;
  }

  await ensureOpenSearchIndex();
  await current.index({
    index: OPENSEARCH_INDEX,
    id: document.id,
    refresh: process.env.OPENSEARCH_REFRESH === "true" ? "wait_for" : false,
    body: document,
  });
}

export async function bulkIndexScandals(documents: Array<ReturnType<typeof buildScandalSearchDocument>>) {
  const current = getClient();
  if (!current || documents.length === 0) {
    return;
  }

  await ensureOpenSearchIndex();
  const body = documents.flatMap((document) => [{ index: { _index: OPENSEARCH_INDEX, _id: document.id } }, document]);
  await current.bulk({ refresh: process.env.OPENSEARCH_REFRESH === "true" ? "wait_for" : false, body });
}

export async function searchScandals(query: string, size = 25) {
  const current = getClient();
  if (!current) {
    return [];
  }

  await ensureOpenSearchIndex();
  const response = await current.search({
    index: OPENSEARCH_INDEX,
    size,
    body: {
      query: {
        bool: {
          should: [
            { multi_match: { query, fields: ["title^4", "subtitle^3", "summary30s^3", "summary2m^2", "detail", "technical", "searchBlob"], type: "best_fields", fuzziness: "AUTO" } },
            { nested: { path: "entities", query: { multi_match: { query, fields: ["entities.name^3", "entities.role", "entities.aliases"], fuzziness: "AUTO" } } } },
            { nested: { path: "documents", query: { multi_match: { query, fields: ["documents.title^3", "documents.source"], fuzziness: "AUTO" } } } },
            { nested: { path: "timeline", query: { multi_match: { query, fields: ["timeline.title^2", "timeline.impact", "timeline.org"], fuzziness: "AUTO" } } } },
          ],
          minimum_should_match: 1,
        },
      },
      sort: [{ updatedAt: "desc" }],
    },
  });

  return response.body?.hits?.hits?.map((hit: any) => hit._source) ?? [];
}

export async function autocompleteScandals(query: string) {
  const results = await searchScandals(query, 8);
  return results.map((result: any) => ({
    id: result.id,
    label: result.title,
    subtitle: result.subtitle,
    href: `/escandalos/${result.slug || result.id}`,
  }));
}

export async function deleteScandalFromIndex(id: string) {
  const current = getClient();
  if (!current) {
    return;
  }

  await current.delete({ index: OPENSEARCH_INDEX, id, refresh: process.env.OPENSEARCH_REFRESH === "true" ? "wait_for" : false });
}

export async function pingOpenSearch() {
  const current = getClient();
  if (!current) {
    return null;
  }

  const info = await current.ping();
  return info ? "ok" : null;
}

export function getOpenSearchIndexName() {
  return OPENSEARCH_INDEX;
}
