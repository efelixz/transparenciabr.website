import neo4j, { Driver, Session } from "neo4j-driver";
import type {
  ScandalCaseDetail,
  ScandalDocument,
  ScandalEntity,
  ScandalGraphLink,
  ScandalGraphNode,
  ScandalMoneyFlowStep,
  ScandalTimelineEvent,
} from "@shared/api";

const NEO4J_URI = process.env.NEO4J_URI || "neo4j://127.0.0.1:7687";
const NEO4J_USER = process.env.NEO4J_USER || "neo4j";
const NEO4J_PASSWORD = process.env.NEO4J_PASSWORD || "neo4j";
const NEO4J_DATABASE = process.env.NEO4J_DATABASE || "neo4j";

let driver: Driver | null = null;
let constraintsReady = false;

function isNeo4jEnabled() {
  return (process.env.NEO4J_ENABLED || "false") === "true";
}

function getDriver() {
  if (!isNeo4jEnabled()) {
    return null;
  }

  if (driver) {
    return driver;
  }

  driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD), {
    disableLosslessIntegers: true,
    connectionTimeout: Number(process.env.NEO4J_CONNECTION_TIMEOUT_MS || 15000),
  });

  return driver;
}

function withSession<T>(work: (session: Session) => Promise<T>) {
  const current = getDriver();
  if (!current) {
    return null;
  }

  const session = current.session({ database: NEO4J_DATABASE });
  return work(session).finally(() => session.close());
}

function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function tx(value: string | null | undefined) {
  return value ?? null;
}

function normalizeTimelineType(type: ScandalTimelineEvent["tipo"]) {
  return type || "outro";
}

function normalizeEntityType(type: ScandalEntity["tipo"] | string) {
  return type || "pessoa";
}

async function ensureSchema() {
  const current = getDriver();
  if (!current || constraintsReady) {
    return;
  }

  const session = current.session({ database: NEO4J_DATABASE });
  try {
    await session.run(`CREATE CONSTRAINT scandal_case_id IF NOT EXISTS FOR (c:ScandalCase) REQUIRE c.id IS UNIQUE`);
    await session.run(`CREATE CONSTRAINT scandal_entity_id IF NOT EXISTS FOR (e:ScandalEntity) REQUIRE e.id IS UNIQUE`);
    await session.run(`CREATE CONSTRAINT scandal_document_id IF NOT EXISTS FOR (d:ScandalDocument) REQUIRE d.id IS UNIQUE`);
    await session.run(`CREATE CONSTRAINT scandal_event_id IF NOT EXISTS FOR (e:ScandalEvent) REQUIRE e.id IS UNIQUE`);
    await session.run(`CREATE CONSTRAINT scandal_account_id IF NOT EXISTS FOR (a:ScandalAccount) REQUIRE a.id IS UNIQUE`);
    constraintsReady = true;
  } finally {
    await session.close();
  }
}

export async function pingNeo4j() {
  const current = getDriver();
  if (!current) {
    return null;
  }

  await ensureSchema();
  return withSession(async (session) => {
    const result = await session.executeRead((txc) => txc.run("RETURN 1 AS ok"));
    return result.records[0]?.get("ok") ?? null;
  });
}

export async function syncScandalGraph(caseItem: ScandalCaseDetail, payload: {
  entities: ScandalEntity[];
  documents: ScandalDocument[];
  timeline: ScandalTimelineEvent[];
  nodes: ScandalGraphNode[];
  links: ScandalGraphLink[];
  moneyFlow: ScandalMoneyFlowStep[];
}) {
  const current = getDriver();
  if (!current) {
    return;
  }

  await ensureSchema();
  const session = current.session({ database: NEO4J_DATABASE });

  try {
    await session.executeWrite(async (txc) => {
      await txc.run(
        `
          MERGE (c:ScandalCase {id: $caseId})
          SET c.title = $title,
              c.subtitle = $subtitle,
              c.status = $status,
              c.updatedAt = $updatedAt,
              c.amount = $amount,
              c.summary30s = $summary30s,
              c.summary2m = $summary2m,
              c.detail = $detail,
              c.technical = $technical,
              c.city = $city,
              c.state = $state,
              c.fraudType = $fraudType,
              c.processStage = $processStage,
              c.operationAlias = $operationAlias
        `,
        {
          caseId: caseItem.id,
          title: caseItem.titulo,
          subtitle: caseItem.subtitulo,
          status: caseItem.status,
          updatedAt: caseItem.ultimaAtualizacao,
          amount: caseItem.valorEnvolvido,
          summary30s: caseItem.resumo30s,
          summary2m: caseItem.explicacaoSimples,
          detail: caseItem.explicacaoDetalhada,
          technical: caseItem.explicacaoTecnica,
          city: tx(caseItem.cidade),
          state: tx(caseItem.estado),
          fraudType: tx(caseItem.tipoFraude),
          processStage: tx(caseItem.faseProcessual),
          operationAlias: tx(caseItem.apelidoOperacao),
        },
      );

      await txc.run(
        `
          UNWIND $entities AS entity
          MERGE (e:ScandalEntity {id: entity.id})
          SET e.name = entity.name,
              e.type = entity.type,
              e.status = entity.status,
              e.role = entity.role,
              e.centrality = entity.centrality,
              e.organization = entity.organization,
              e.jobTitle = entity.jobTitle,
              e.aliases = entity.aliases,
              e.sources = entity.sources
          WITH e, entity
          MATCH (c:ScandalCase {id: $caseId})
          MERGE (c)-[r:RELATED_TO {kind: 'entity'}]->(e)
          SET r.role = entity.role,
              r.status = entity.status,
              r.updatedAt = $updatedAt
        `,
        {
          caseId: caseItem.id,
          updatedAt: caseItem.ultimaAtualizacao,
          entities: payload.entities.map((entity) => ({
            id: `entity:${entity.id}`,
            name: entity.nome,
            type: normalizeEntityType(entity.tipo),
            status: entity.statusJuridico,
            role: entity.papel,
            centrality: entity.grauCentralidade,
            organization: entity.organizacao || null,
            jobTitle: entity.cargo || null,
            aliases: entity.aliases,
            sources: entity.fontes,
          })),
        },
      );

      await txc.run(
        `
          UNWIND $documents AS document
          MERGE (d:ScandalDocument {id: document.id})
          SET d.title = document.title,
              d.type = document.type,
              d.source = document.source,
              d.date = document.date,
              d.relevance = document.relevance,
              d.confidence = document.confidence,
              d.processNumber = document.processNumber,
              d.summary = document.summary
          WITH d, document
          MATCH (c:ScandalCase {id: $caseId})
          MERGE (c)-[r:HAS_DOCUMENT]->(d)
          SET r.updatedAt = $updatedAt
        `,
        {
          caseId: caseItem.id,
          updatedAt: caseItem.ultimaAtualizacao,
          documents: payload.documents.map((document) => ({
            id: `doc:${document.id}`,
            title: document.titulo,
            type: document.tipo,
            source: document.orgaoFonte,
            date: document.data,
            relevance: document.grauRelevancia,
            confidence: document.confiabilidade,
            processNumber: document.numeroProcesso || null,
            summary: document.resumoIA,
          })),
        },
      );

      await txc.run(
        `
          UNWIND $timeline AS event
          MERGE (ev:ScandalEvent {id: event.id})
          SET ev.title = event.title,
              ev.type = event.type,
              ev.date = event.date,
              ev.description = event.description,
              ev.org = event.org,
              ev.impact = event.impact
          WITH ev, event
          MATCH (c:ScandalCase {id: $caseId})
          MERGE (c)-[r:HAS_EVENT]->(ev)
          SET r.updatedAt = $updatedAt
        `,
        {
          caseId: caseItem.id,
          updatedAt: caseItem.ultimaAtualizacao,
          timeline: payload.timeline.map((event, index) => ({
            id: `event:${slugify(`${caseItem.id}-${event.data}-${index}-${event.titulo}`)}`,
            title: event.titulo,
            type: normalizeTimelineType(event.tipo),
            date: event.data,
            description: event.descricao,
            org: event.orgaoRelacionado || null,
            impact: event.impacto || null,
          })),
        },
      );

      await txc.run(
        `
          UNWIND $flows AS flow
          MERGE (f:ScandalAccount {id: flow.id})
          SET f.origin = flow.origin,
              f.intermediary = flow.intermediary,
              f.destination = flow.destination,
              f.amount = flow.amount,
              f.date = flow.date,
              f.type = flow.type,
              f.notes = flow.notes,
              f.asset = flow.asset
          WITH f, flow
          MATCH (c:ScandalCase {id: $caseId})
          MERGE (c)-[r:HAS_FINANCIAL_FLOW]->(f)
          SET r.updatedAt = $updatedAt
        `,
        {
          caseId: caseItem.id,
          updatedAt: caseItem.ultimaAtualizacao,
          flows: payload.moneyFlow.map((flow, index) => ({
            id: `flow:${slugify(`${caseItem.id}-${index}-${flow.origem}-${flow.destino}`)}`,
            origin: flow.origem,
            intermediary: flow.intermediario || null,
            destination: flow.destino,
            amount: flow.valor || caseItem.valorEnvolvido,
            date: flow.data || caseItem.ultimaAtualizacao,
            type: flow.tipo,
            notes: flow.observacoes || null,
            asset: flow.ativoAdquirido || null,
          })),
        },
      );

      await txc.run(
        `
          UNWIND $links AS link
          MATCH (c:ScandalCase {id: $caseId})
          MATCH (a {id: link.source})
          MATCH (b {id: link.target})
          MERGE (a)-[r:SCANDAL_RELATION {sourceCase: $caseId, relation: link.relation}]->(b)
          SET r.label = link.label,
              r.kind = link.kind,
              r.confirmation = link.confirmation,
              r.temporality = link.temporality,
              r.updatedAt = $updatedAt
        `,
        {
          caseId: caseItem.id,
          updatedAt: caseItem.ultimaAtualizacao,
          links: payload.links.map((link) => ({
            source: link.source,
            target: link.target,
            relation: link.relation,
            label: link.label,
            kind: link.kind,
            confirmation: link.confirmacao,
            temporality: link.temporalidade || null,
          })),
        },
      );

      await txc.run(
        `
          UNWIND $nodes AS node
          CALL {
            WITH node
            WITH node WHERE node.kind IN ['conta', 'contrato', 'imovel', 'evento']
            MERGE (n:ScandalNode {id: node.id})
            SET n.label = node.label,
                n.kind = node.kind,
                n.group = node.group,
                n.size = node.size,
                n.status = node.status
            RETURN count(*) AS merged
          }
        `,
        { nodes: payload.nodes },
      );
    });
  } finally {
    await session.close();
  }
}

export async function queryScandalGraph(query: string, limit = 50) {
  const current = getDriver();
  if (!current) {
    return [];
  }

  await ensureSchema();
  const session = current.session({ database: NEO4J_DATABASE });
  try {
    const result = await session.run(
      `
        MATCH (n)
        WHERE toLower(coalesce(n.name, n.title, n.label, '')) CONTAINS toLower($query)
           OR toLower(coalesce(n.role, n.summary30s, n.summary, '')) CONTAINS toLower($query)
        RETURN n
        LIMIT $limit
      `,
      { query, limit },
    );
    return result.records.map((record) => record.get("n"));
  } finally {
    await session.close();
  }
}

export async function closeNeo4jDriver() {
  if (!driver) {
    return;
  }

  await driver.close();
  driver = null;
  constraintsReady = false;
}
