import { getPgPool } from "./client";

export interface Scandal {
  id: string;
  titulo: string;
  subtitulo: string;
  status: string;
  ultimaAtualizacao: string;
  valorEnvolvido: string;
  orgaosEnvolvidos: string[];
  resumo30s: string;
  explicacaoSimples: string;
  explicacaoDetalhada: string;
  explicacaoTecnica: string;
  fatosConfirmados: string[];
  emInvestigacao: string[];
  narrativasPoliticas: string[];
  timeline: any[];
  envolvidos: any[];
  votos: any[];
  documentos: any[];
  glossario: Record<string, string>;
  mudancasHoje: string[];
}

export async function getScandals() {
  const pool = getPgPool();
  const res = await pool.query(`SELECT * FROM scandals ORDER BY updated_at DESC`);
  return res.rows.map(row => ({
    id: row.slug,
    titulo: row.title,
    subtitulo: row.subtitle,
    status: row.status,
    ultimaAtualizacao: row.updated_at.toLocaleDateString('pt-BR'),
    valorEnvolvido: row.involved_value,
    orgaosEnvolvidos: row.involved_orgs || [],
    resumo30s: row.summary_30s,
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
    mudancasHoje: row.changes_today || []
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
    status: row.status,
    ultimaAtualizacao: row.updated_at.toLocaleDateString('pt-BR'),
    valorEnvolvido: row.involved_value,
    orgaosEnvolvidos: row.involved_orgs || [],
    resumo30s: row.summary_30s,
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
    mudancasHoje: row.changes_today || []
  };
}
