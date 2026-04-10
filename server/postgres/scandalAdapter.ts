import { getPgPool } from "./client";
import type { ScandalCaseDetail } from "@shared/api";
import type { ScandalStatus } from "@shared/api";

export interface Scandal extends ScandalCaseDetail {
  apelidoOperacao?: string | null;
  processos?: string[];
  fluxoFinanceiro?: any[];
  reacoesPublicas?: any[];
}

export function normalizeScandalStatus(value: unknown): ScandalStatus {
  const normalized = String(value || "investigacao").toLowerCase();
  if (normalized === "denunciado" || normalized === "julgamento" || normalized === "condenado" || normalized === "anulado" || normalized === "arquivado" || normalized === "encerrado") {
    return normalized;
  }

  return "investigacao";
}

export async function getScandals() {
  const pool = getPgPool();
  const res = await pool.query(`SELECT * FROM scandals ORDER BY updated_at DESC`);
  return res.rows.map(row => ({
    id: row.slug,
    titulo: row.title,
    subtitulo: row.subtitle,
    status: normalizeScandalStatus(row.status),
    ultimaAtualizacao: row.updated_at.toLocaleDateString('pt-BR'),
    valorEnvolvido: row.involved_value,
    orgaosEnvolvidos: row.involved_orgs || [],
    resumo30s: row.summary_30s,
    apelidoOperacao: row.operation_alias || row.apelido_operacao || null,
    cidade: row.city || row.cidade || null,
    estado: row.state || row.estado || null,
    tipoFraude: row.fraud_type || row.tipo_fraude || null,
    faseProcessual: row.process_stage || row.fase_processual || null,
    explicacaoSimples: row.explanation_simple,
    explicacaoDetalhada: row.explanation_detailed,
    explicacaoTecnica: row.explanation_technical,
    fatosConfirmados: row.confirmed_facts || [],
    emInvestigacao: row.under_investigation || [],
    narrativasPoliticas: row.political_narratives || [],
    timeline: row.timeline_json || [],
    envolvidos: row.involved_entities_json || [],
    votos: row.votes_json || [],
    documentos: row.documents_json || [],
    glossario: row.glossary_json || {},
    mudancasHoje: row.changes_today || [],
    processos: row.processes_json || [],
    fluxoFinanceiro: row.fluxo_financeiro_json || [],
    reacoesPublicas: row.reacoes_publicas_json || []
  }));
}

export async function getScandalBySlug(slug: string) {
  const pool = getPgPool();
  const res = await pool.query(`SELECT * FROM scandals WHERE slug = $1`, [slug]);
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  return {
    id: row.slug,
    titulo: row.title,
    subtitulo: row.subtitle,
    status: normalizeScandalStatus(row.status),
    ultimaAtualizacao: row.updated_at.toLocaleDateString('pt-BR'),
    valorEnvolvido: row.involved_value,
    orgaosEnvolvidos: row.involved_orgs || [],
    resumo30s: row.summary_30s,
    apelidoOperacao: row.operation_alias || row.apelido_operacao || null,
    cidade: row.city || row.cidade || null,
    estado: row.state || row.estado || null,
    tipoFraude: row.fraud_type || row.tipo_fraude || null,
    faseProcessual: row.process_stage || row.fase_processual || null,
    explicacaoSimples: row.explanation_simple,
    explicacaoDetalhada: row.explanation_detailed,
    explicacaoTecnica: row.explanation_technical,
    fatosConfirmados: row.confirmed_facts || [],
    emInvestigacao: row.under_investigation || [],
    narrativasPoliticas: row.political_narratives || [],
    timeline: row.timeline_json || [],
    envolvidos: row.involved_entities_json || [],
    votos: row.votes_json || [],
    documentos: row.documents_json || [],
    glossario: row.glossary_json || {},
    mudancasHoje: row.changes_today || [],
    processos: row.processes_json || [],
    fluxoFinanceiro: row.fluxo_financeiro_json || [],
    reacoesPublicas: row.reacoes_publicas_json || []
  };
}
