import { getPgPool } from "../postgres/client";
import { getScandalBySlug, getScandals, Scandal } from "../postgres/scandalAdapter";
import { buildScandalSearchDocument, bulkIndexScandals, indexScandalDocument, searchScandals } from "../platform/search/opensearch";
import { putJsonArtifact, putObjectArtifact, pingObjectStorage } from "../platform/storage/object-store";
import { pingNeo4j, syncScandalGraph } from "../platform/graph/neo4j";
import type {
  ScandalCaseDetail,
  ScandalDocument,
  ScandalEntity,
  ScandalGraphLink,
  ScandalGraphNode,
  ScandalMoneyFlowStep,
  ScandalTimelineEvent,
} from "@shared/api";

export interface ScandalIngestionPack {
  caseItem: ScandalCaseDetail;
  entities: ScandalEntity[];
  documents: ScandalDocument[];
  timeline: ScandalTimelineEvent[];
  graphNodes: ScandalGraphNode[];
  graphLinks: ScandalGraphLink[];
  moneyFlow: ScandalMoneyFlowStep[];
  searchDocument: ReturnType<typeof buildScandalSearchDocument>;
}

export interface ScandalIngestionResult {
  slug: string;
  status: "ok" | "partial" | "error";
  indexedAt: string;
  graphSynced: boolean;
  searchIndexed: boolean;
  artifactStored: boolean;
  details: {
    entities: number;
    documents: number;
    timeline: number;
    graphNodes: number;
    graphLinks: number;
    moneyFlow: number;
  };
  warnings: string[];
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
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
    papel: entity.papel || "Papel em consolidação.",
    statusJuridico: entity.statusJuridico || entity.nivelEvidencia || "investigado",
    grauCentralidade: Number(entity.grauCentralidade ?? Math.max(1, 100 - index * 7)),
    relacoesPrincipais: Array.isArray(entity.relacoesPrincipais) ? entity.relacoesPrincipais : [entity.papel || "Relacionado ao caso"],
    documentosCitados: Array.isArray(entity.documentosCitados) ? entity.documentosCitados : [],
    eventosRelacionados: Array.isArray(entity.eventosRelacionados) ? entity.eventosRelacionados : [],
    fontes: Array.isArray(entity.fontes) ? entity.fontes : [entity.fonte || "Base do dossiê"],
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
    data: document.data || caseItem.ultimaAtualizacao,
    orgaoFonte: document.orgaoFonte || caseItem.orgaosEnvolvidos[0] || "Fonte oficial",
    resumoIA: document.resumoIA || "Resumo gerado automaticamente a partir do conteúdo disponível.",
    trechosChave: Array.isArray(document.trechosChave) ? document.trechosChave : [document.resumoIA || "Trecho principal indisponível."],
    envolvidosCitados: Array.isArray(document.envolvidosCitados) ? document.envolvidosCitados : caseItem.envolvidos.slice(0, 4).map((item) => item.nome),
    grauRelevancia: document.grauRelevancia || "media",
    linkOrigem: document.linkOrigem || document.url || null,
    confiabilidade: document.confiabilidade || "media",
    textoOriginal: document.textoOriginal || null,
    textoExplicado: document.textoExplicado || document.resumoIA || null,
    versaoOriginal: document.versaoOriginal || null,
    versaoExplicada: document.versaoExplicada || null,
  };
}

function normalizeTimelineEvent(event: any, index: number, caseItem: ScandalCaseDetail): ScandalTimelineEvent {
  const allowed = new Set(["decisao", "denuncia", "prisao", "busca", "delacao", "recurso", "votacao", "relatorio", "bloqueio", "soltura", "anulacao", "condenacao", "audiencia", "documento"]);
  return {
    data: event.data || caseItem.ultimaAtualizacao,
    tipo: allowed.has(event.tipo) ? event.tipo : "outro",
    titulo: event.titulo || `Marco ${index + 1}`,
    descricao: event.descricao || "Evento consolidado a partir do dossiê disponível.",
    envolvidosRelacionados: Array.isArray(event.envolvidosRelacionados) ? event.envolvidosRelacionados : caseItem.envolvidos.slice(0, 4).map((item) => item.nome),
    documentoAssociado: event.documentoAssociado || caseItem.documentos[0]?.titulo || null,
    orgaoRelacionado: event.orgaoRelacionado || caseItem.orgaosEnvolvidos[0] || null,
    impacto: event.impacto || "Impacto processual e reputacional em acompanhamento.",
    iaExplica: event.iaExplica || "Resumo assistido da relação entre o evento e a evolução do caso.",
  };
}

function normalizeCaseItem(caseItem: Scandal): ScandalCaseDetail {
  return {
    ...caseItem,
    status: caseItem.status as ScandalCaseDetail["status"],
    apelidoOperacao: caseItem.apelidoOperacao || null,
    cidade: caseItem.cidade || null,
    estado: caseItem.estado || null,
    tipoFraude: caseItem.tipoFraude || null,
    faseProcessual: caseItem.faseProcessual || null,
    processos: caseItem.processos || [],
    fluxoFinanceiro: caseItem.fluxoFinanceiro || [],
    reacoesPublicas: caseItem.reacoesPublicas || [],
  };
}

function buildGraphArtifacts(caseItem: ScandalCaseDetail, entities: ScandalEntity[], documents: ScandalDocument[], timeline: ScandalTimelineEvent[], moneyFlow: ScandalMoneyFlowStep[]) {
  const nodes: ScandalGraphNode[] = [
    { id: `case:${caseItem.id}`, label: caseItem.titulo, kind: "case", group: "caso", size: 22, status: caseItem.status },
    ...entities.map((entity) => ({ id: `entity:${entity.id}`, label: entity.nome, kind: entity.tipo, group: entity.tipo, size: Math.max(8, Math.min(18, entity.grauCentralidade / 8)), status: entity.statusJuridico })),
    ...documents.slice(0, 12).map((document) => ({ id: `doc:${document.id}`, label: document.titulo, kind: "evento" as const, group: "documento", size: document.grauRelevancia === "alta" ? 12 : 9, status: document.confiabilidade })),
    ...timeline.slice(0, 12).map((event, index) => ({ id: `event:${index}`, label: event.titulo, kind: "evento" as const, group: event.tipo, size: 7, status: event.tipo })),
    ...moneyFlow.map((step, index) => ({ id: `flow:${index}`, label: step.destino, kind: "conta" as const, group: step.tipo, size: 8, status: step.tipo })),
  ];

  const links: ScandalGraphLink[] = [
    ...entities.map((entity) => ({
      source: `case:${caseItem.id}`,
      target: `entity:${entity.id}`,
      relation: "ligado a",
      label: entity.papel,
      kind: entity.tipo === "empresa" ? "financa" : "institucional",
      confirmacao: entity.statusJuridico === "confirmado" ? "confirmado" : entity.statusJuridico === "contestado" ? "contestado" : "investigado",
      temporalidade: caseItem.ultimaAtualizacao,
    })),
    ...documents.slice(0, 12).map((document) => ({
      source: `entity:${slugify(document.envolvidosCitados[0] || caseItem.titulo)}`,
      target: `doc:${document.id}`,
      relation: "citado em",
      label: document.tipo,
      kind: "juridico" as const,
      confirmacao: "confirmado" as const,
      temporalidade: document.data,
    })),
    ...timeline.slice(0, 12).map((event, index) => ({
      source: `case:${caseItem.id}`,
      target: `event:${index}`,
      relation: "gerou",
      label: event.tipo,
      kind: "temporal" as const,
      confirmacao: "confirmado" as const,
      temporalidade: event.data,
    })),
    ...moneyFlow.map((step, index) => ({
      source: `case:${caseItem.id}`,
      target: `flow:${index}`,
      relation: step.tipo,
      label: step.tipo,
      kind: "financa" as const,
      confirmacao: "investigado" as const,
      temporalidade: step.data || caseItem.ultimaAtualizacao,
    })),
  ];

  return { nodes, links };
}

function buildMoneyFlow(caseItem: ScandalCaseDetail): ScandalMoneyFlowStep[] {
  if (Array.isArray(caseItem.fluxoFinanceiro) && caseItem.fluxoFinanceiro.length > 0) {
    return caseItem.fluxoFinanceiro;
  }

  const firstEntity = caseItem.envolvidos.find((entity) => entity.tipo === "empresa") || caseItem.envolvidos.find((entity) => entity.tipo === "operador") || caseItem.envolvidos[0];

  return [
    {
      id: `${caseItem.id}-flow-1`,
      origem: caseItem.orgaosEnvolvidos[0] || "Origem pública",
      intermediario: firstEntity?.nome || null,
      destino: caseItem.titulo,
      valor: caseItem.valorEnvolvido,
      data: caseItem.ultimaAtualizacao,
      tipo: "desvio",
      observacoes: "Trajeto consolidado a partir da narrativa central do caso.",
      ativoAdquirido: "Ativo ou vantagem vinculada ao dossiê",
    },
    {
      id: `${caseItem.id}-flow-2`,
      origem: firstEntity?.nome || caseItem.titulo,
      intermediario: "Conta de passagem",
      destino: "Ativo oculto / lavagem",
      valor: caseItem.valorEnvolvido,
      data: caseItem.ultimaAtualizacao,
      tipo: "lavagem",
      observacoes: "Camada de ocultação patrimonial inferida dos elementos disponíveis.",
      ativoAdquirido: "Bem ou contrato vinculado ao dossiê",
    },
  ];
}

function recordIngestionRun(slug: string, status: ScandalIngestionResult["status"], payload: ScandalIngestionResult) {
  const pool = getPgPool();
  return pool.query(
    `
      INSERT INTO scandal_ingestion_runs (
        slug,
        status,
        search_indexed,
        graph_synced,
        artifact_stored,
        entities_total,
        documents_total,
        timeline_total,
        graph_nodes_total,
        graph_links_total,
        money_flow_total,
        warnings_json,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, now())
    `,
    [
      slug,
      status,
      payload.searchIndexed,
      payload.graphSynced,
      payload.artifactStored,
      payload.details.entities,
      payload.details.documents,
      payload.details.timeline,
      payload.details.graphNodes,
      payload.details.graphLinks,
      payload.details.moneyFlow,
      JSON.stringify(payload.warnings),
    ],
  );
}

async function persistEditorialQueue(caseItem: ScandalCaseDetail, documents: ScandalDocument[]) {
  const pool = getPgPool();
  const uncertainDocuments = documents.filter((document) => document.confiabilidade !== "alta" || document.grauRelevancia !== "alta");
  const uncertainEntities = caseItem.envolvidos.filter((entity) => entity.statusJuridico !== "confirmado");

  for (const document of uncertainDocuments) {
    await pool.query(
      `
        INSERT INTO scandal_editorial_queue (slug, item_type, item_id, severity, payload_json, created_at)
        VALUES ($1, 'document', $2, $3, $4::jsonb, now())
        ON CONFLICT (slug, item_type, item_id) DO UPDATE SET
          severity = EXCLUDED.severity,
          payload_json = EXCLUDED.payload_json,
          updated_at = now()
      `,
      [caseItem.id, document.id, document.confiabilidade, JSON.stringify(document)],
    );
  }

  for (const entity of uncertainEntities) {
    await pool.query(
      `
        INSERT INTO scandal_editorial_queue (slug, item_type, item_id, severity, payload_json, created_at)
        VALUES ($1, 'entity', $2, $3, $4::jsonb, now())
        ON CONFLICT (slug, item_type, item_id) DO UPDATE SET
          severity = EXCLUDED.severity,
          payload_json = EXCLUDED.payload_json,
          updated_at = now()
      `,
      [caseItem.id, entity.id, entity.statusJuridico, JSON.stringify(entity)],
    );
  }
}

export async function ingestScandalCase(rawCase: Scandal, options?: { forceReindex?: boolean }) {
  const caseItem = normalizeCaseItem(rawCase);
  const entities = (caseItem.envolvidos || []).map((entity, index) => normalizeEntity(entity, index));
  const documents = (caseItem.documentos || []).map((document, index) => normalizeDocument(document, index, caseItem));
  const timeline = (caseItem.timeline || []).map((event, index) => normalizeTimelineEvent(event, index, caseItem));
  const moneyFlow = buildMoneyFlow(caseItem);
  const { nodes, links } = buildGraphArtifacts(caseItem, entities, documents, timeline, moneyFlow);
  const searchDocument = buildScandalSearchDocument(caseItem, {
    entities,
    documents,
    timeline,
    graphNodes: nodes,
    graphLinks: links,
  });

  const warnings: string[] = [];
  const artifactPayload = {
    case: caseItem,
    entities,
    documents,
    timeline,
    graph: { nodes, links },
    moneyFlow,
    searchDocument,
    generatedAt: new Date().toISOString(),
  };

  let searchIndexed = false;
  let graphSynced = false;
  let artifactStored = false;

  try {
    await ensureOpenSearchIndex();
    await indexScandalDocument(searchDocument);
    searchIndexed = true;
  } catch (error) {
    warnings.push(`OpenSearch: ${(error as Error).message}`);
  }

  try {
    await syncScandalGraph(caseItem, { entities, documents, timeline, nodes, links, moneyFlow });
    graphSynced = true;
  } catch (error) {
    warnings.push(`Neo4j: ${(error as Error).message}`);
  }

  try {
    await putJsonArtifact(`scandals/${caseItem.id}/manifest.json`, artifactPayload);
    await putObjectArtifact(`scandals/${caseItem.id}/raw.json`, JSON.stringify(caseItem, null, 2), "application/json; charset=utf-8");
    artifactStored = true;
  } catch (error) {
    warnings.push(`ObjectStorage: ${(error as Error).message}`);
  }

  const payload: ScandalIngestionResult = {
    slug: caseItem.id,
    status: warnings.length === 0 ? "ok" : warnings.length === 3 ? "error" : "partial",
    indexedAt: new Date().toISOString(),
    graphSynced,
    searchIndexed,
    artifactStored,
    details: {
      entities: entities.length,
      documents: documents.length,
      timeline: timeline.length,
      graphNodes: nodes.length,
      graphLinks: links.length,
      moneyFlow: moneyFlow.length,
    },
    warnings,
  };

  await recordIngestionRun(caseItem.id, payload.status, payload);
  await persistEditorialQueue(caseItem, documents);

  return payload;
}

export async function ingestAllScandals() {
  const scandals = await getScandals();
  const results: ScandalIngestionResult[] = [];

  for (const scandal of scandals) {
    results.push(await ingestScandalCase(scandal));
  }

  return results;
}

export async function reindexScandalFromSlug(slug: string) {
  const scandal = (await getScandalBySlug(slug)) || null;
  if (!scandal) {
    throw new Error(`Escândalo não encontrado: ${slug}`);
  }

  return ingestScandalCase(scandal, { forceReindex: true });
}

export async function platformHealthSnapshot() {
  const [postgres, neo4jStatus, openSearchStatus, objectStorageStatus] = await Promise.allSettled([
    getPgPool().query("select now() as now").then((result) => result.rows[0]?.now ?? null),
    pingNeo4j(),
    pingOpenSearch(),
    pingObjectStorage(),
  ]);

  return {
    postgres: postgres.status === "fulfilled" ? postgres.value : null,
    neo4j: neo4jStatus.status === "fulfilled" ? neo4jStatus.value : null,
    opensearch: openSearchStatus.status === "fulfilled" ? openSearchStatus.value : null,
    objectStorage: objectStorageStatus.status === "fulfilled" ? objectStorageStatus.value : null,
    at: new Date().toISOString(),
  };
}

export async function smartScandalSearch(query: string, limit = 25) {
  const dedicated = await searchScandals(query, limit);
  if (dedicated.length > 0) {
    return dedicated;
  }

  const scandals = await getScandals();
  const tokens = query
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return scandals.filter((scandal) => {
    const blob = [
      scandal.id,
      scandal.titulo,
      scandal.subtitulo,
      scandal.resumo30s,
      scandal.explicacaoSimples,
      scandal.explicacaoDetalhada,
      scandal.explicacaoTecnica,
      scandal.orgaosEnvolvidos.join(" "),
      scandal.fatosConfirmados.join(" "),
      scandal.emInvestigacao.join(" "),
      scandal.narrativasPoliticas.join(" "),
    ]
      .join(" ")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    return tokens.every((token) => blob.includes(token));
  });
}
