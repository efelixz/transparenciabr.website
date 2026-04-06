import { getPgPool } from "../postgres/client";
import {
  CRITICAL_FIELDS,
  FIELD_WEIGHTS,
  INTEGRITY_FIELDS,
  REQUIRED_FIELD_GROUPS,
  REQUIRED_PROFILE_FIELDS,
} from "./scoring-config";
import type { FieldSource, FieldStatus, ProfileField, SourceType } from "./scoring-types";

export type PoliticianScoreRow = Record<string, unknown> & {
  id?: number | null;
  slug: string;
  source?: string | null;
  source_url?: string | null;
  updated_at?: string | Date | null;
};

export type PoliticianFieldEvidenceRow = {
  politician_id: number;
  field_key: string;
  field_value_json: unknown;
  source_name: string | null;
  source_url: string | null;
  source_type: string | null;
  source_tier: string | null;
  source_weight: number | string | null;
  source_priority: number | string | null;
  conflict_status: string | null;
  is_verified: boolean | null;
  confidence_score: number | string | null;
};

const SCORE_FIELD_ALIASES: Record<string, string[]> = {
  nome_completo: ["full_name", "display_name"],
  full_name: ["full_name", "display_name"],
  cargo_principal: ["office_title", "cargos_politicos", "cargos_atuais"],
  situacao_atual: [],
  partido: ["party_acronym"],
  regiao: [],
  filiacao: ["filiacao", "party_acronym"],
  cargos_politicos: ["cargos_politicos", "cargos_atuais", "office_title"],
  historico: ["historico", "resumo"],
  base_eleitoral: [],
  desempenho_eleitoral: ["desempenho_eleitoral"],
  numero_candidatura: [],
  id_tse: [],
  situacao_eleitoral: [],
  patrimonio_tse: ["patrimonio_declared"],
  empresas_ligadas: ["empresas_ligadas"],
  contratos_publicos: ["contratos_publicos"],
  licitacoes: ["licitacoes"],
  doacoes_recebidas: ["doacoes_recebidas"],
  uso_verba_publica: ["uso_verba_publica"],
  processos: ["processos", "historico_processos_investigacoes"],
  historico_investigacoes: ["historico_processos_investigacoes"],
  movimentacoes_financeiras_suspeitas: ["movimentacoes_financeiras_suspeitas"],
  privilegios_regalias: ["privilegios_regalias"],
  deteccao_proxy_empresa_fachada: [],
  familiares_ligados: ["familiares_ligados"],
  historico_trabalho: ["historico_trabalho"],
  votacoes_comportamento: ["votacoes_comportamento"],
  presenca_plenario: [],
  agendas_economicas: [],
  noticias_veiculos_confiaveis: ["ultimas_10_noticias", "analise_noticias_escandalos"],
  fontes_utilizadas: ["fontes_estruturadas", "fontes_principais"],
  data_atualizacao: [],
  status_coleta_por_campo: [],
  confianca_por_campo: ["score_confiabilidade_publico", "nivel_confiabilidade"],
};

function hasUsableValue(value: unknown) {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === "string") {
    return value.trim().length > 0;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return true;
}

function toNumber(value: unknown) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function firstDefined(...values: unknown[]): unknown {
  for (const value of values) {
    if (hasUsableValue(value)) {
      return value;
    }
  }
  return null;
}

function getFieldCandidate(politician: PoliticianScoreRow, fieldKey: string): unknown {
  switch (fieldKey) {
    case "nome_completo":
    case "full_name":
      return firstDefined(politician.nome_completo, politician.full_name, politician.display_name);
    case "id_publico":
      return firstDefined(politician.id_publico, politician.id, politician.slug);
    case "cargo_principal":
      return firstDefined(
        politician.cargo_principal,
        politician.office_title,
        politician.cargo_em_exercicio,
        politician.cargo,
      );
    case "situacao_atual":
      return firstDefined(
        politician.situacao_atual,
        politician.current_status,
        politician.status_mandato,
        politician.status_dossie,
      );
    case "partido":
      return firstDefined(
        politician.partido,
        politician.party_acronym,
        politician.party_name,
        politician.partido_sigla,
        politician.partido_nome,
      );
    case "regiao":
      return firstDefined(politician.regiao, politician.region);
    case "filiacao":
      return firstDefined(
        politician.filiacao,
        politician.filiacao_atual_sigla,
        politician.filiacao_atual_nome,
        politician.party_acronym,
        politician.party_name,
      );
    case "cargos_politicos":
      return firstDefined(politician.cargos_politicos, politician.office_title, politician.cargo_principal);
    case "historico":
      return firstDefined(
        politician.historico,
        politician.resumo,
        politician.carreira_politica_resumo,
        politician.historico_profissional,
        politician.detail_json,
      );
    case "base_eleitoral":
      return firstDefined(politician.base_eleitoral, politician.base_eleitoral_resumo, politician.electoral_state, politician.state);
    case "desempenho_eleitoral":
      return firstDefined(politician.desempenho_eleitoral, politician.desempenho, politician.total_votos, politician.detail_json);
    case "numero_candidatura":
      return firstDefined(politician.numero_candidatura, politician.numero_urna, politician.detail_json);
    case "id_tse":
      return firstDefined(politician.id_tse, politician.tse_id, politician.detail_json);
    case "situacao_eleitoral":
      return firstDefined(politician.situacao_eleitoral, politician.situacao_candidatura, politician.situacao_turno, politician.detail_json);
    case "patrimonio_tse":
      return firstDefined(politician.patrimonio_tse, politician.patrimonio_total_declarado, politician.detail_json);
    case "empresas_ligadas":
      return firstDefined(politician.empresas_ligadas, politician.empresas, politician.id_receita_cnpj_relacionado, politician.detail_json);
    case "contratos_publicos":
      return firstDefined(politician.contratos_publicos, politician.contratos, politician.detail_json);
    case "licitacoes":
      return firstDefined(politician.licitacoes, politician.licitacoes_vencidas, politician.detail_json);
    case "doacoes_recebidas":
      return firstDefined(politician.doacoes_recebidas, politician.doacoes, politician.receita_total, politician.detail_json);
    case "uso_verba_publica":
      return firstDefined(politician.uso_verba_publica, politician.verba, politician.detail_json);
    case "processos":
      return firstDefined(politician.processos, politician.processos_count, politician.processos_judiciais, politician.detail_json);
    case "historico_investigacoes":
      return firstDefined(politician.historico_investigacoes, politician.investigacoes, politician.investigacoes_count, politician.detail_json);
    case "movimentacoes_financeiras_suspeitas":
      return firstDefined(politician.movimentacoes_financeiras_suspeitas, politician.movimentacoes_suspeitas, politician.detail_json);
    case "privilegios_regalias":
      return firstDefined(politician.privilegios_regalias, politician.detail_json);
    case "deteccao_proxy_empresa_fachada":
      return firstDefined(politician.deteccao_proxy_empresa_fachada, politician.empresas_fachada_flag, politician.detail_json);
    case "familiares_ligados":
      return firstDefined(politician.familiares_ligados, politician.detail_json);
    case "historico_trabalho":
      return firstDefined(politician.historico_trabalho, politician.historico_profissional, politician.ocupacoes_anteriores, politician.detail_json);
    case "votacoes_comportamento":
      return firstDefined(politician.votacoes_comportamento, politician.detail_json);
    case "presenca_plenario":
      return firstDefined(politician.presenca_plenario, politician.presenca_plenario_percentual, politician.detail_json);
    case "agendas_economicas":
      return firstDefined(politician.agendas_economicas, politician.agendas_economicas_resumo, politician.detail_json);
    case "noticias_veiculos_confiaveis":
      return firstDefined(politician.noticias_veiculos_confiaveis, politician.latest_news_json, politician.noticias_negativas);
    case "fontes_utilizadas":
      return firstDefined(politician.fontes_utilizadas, politician.source, politician.source_url, politician.fonte_principal, politician.fonte_nome);
    case "data_atualizacao":
      return firstDefined(politician.data_atualizacao, politician.updated_at, politician.atualizado_em);
    case "status_coleta_por_campo":
      return firstDefined(politician.status_coleta_por_campo, politician.detail_status, politician.status_verificacao, politician.enrichment_status, "pendente");
    case "confianca_por_campo":
      return firstDefined(politician.confianca_por_campo, politician.score_risco, politician.score_confiabilidade);
    default:
      return politician[fieldKey];
  }
}

function sourceNameForField(fieldKey: string): string {
  if (["patrimonio_tse", "numero_candidatura", "id_tse", "situacao_eleitoral", "desempenho_eleitoral"].includes(fieldKey)) {
    return "TSE";
  }
  if (["contratos_publicos", "licitacoes", "uso_verba_publica"].includes(fieldKey)) {
    return "Portal da Transparencia";
  }
  if (["processos", "historico_investigacoes"].includes(fieldKey)) {
    return "Bases judiciais";
  }
  return "Base consolidada";
}

function fallbackStatus(value: unknown, preferOfficial = false): FieldStatus {
  if (!hasUsableValue(value)) {
    return "not_found";
  }
  if (typeof value === "string") {
    const normalized = value.toLowerCase();
    if (normalized.includes("parcial") || normalized.includes("incompleto")) {
      return "partial";
    }
  }
  return preferOfficial ? "official_confirmed" : "available";
}

function mapEvidenceSourceType(row: PoliticianFieldEvidenceRow): SourceType {
  const sourceType = String(row.source_type || "").toLowerCase();
  const sourceTier = String(row.source_tier || "").toUpperCase();
  const sourceName = String(row.source_name || "").toLowerCase();

  if (sourceName.includes("tse")) {
    return "electoral_official";
  }

  if (
    sourceName.includes("stf") ||
    sourceName.includes("stj") ||
    sourceName.includes("tribunal") ||
    sourceName.includes("justica")
  ) {
    return "judicial_public";
  }

  if (
    sourceName.includes("transparencia") ||
    sourceName.includes("cgu") ||
    sourceName.includes("tcu")
  ) {
    return "transparency_public";
  }

  if (sourceType === "news" || sourceTier === "C") {
    return "major_reliable_media";
  }

  if (sourceType === "editorial") {
    return "editorial_internal";
  }

  if (sourceType === "discovery") {
    return "unknown";
  }

  if (sourceTier === "A") {
    return "official_primary";
  }

  if (sourceTier === "B") {
    return "official_secondary";
  }

  return "unknown";
}

function buildSources(rows: PoliticianFieldEvidenceRow[]): FieldSource[] {
  const seen = new Set<string>();
  const ordered = [...rows].sort((left, right) => {
    const leftPriority = toNumber(left.source_priority) ?? 999;
    const rightPriority = toNumber(right.source_priority) ?? 999;
    if (leftPriority !== rightPriority) {
      return leftPriority - rightPriority;
    }
    const leftConfidence = toNumber(left.confidence_score) ?? 0;
    const rightConfidence = toNumber(right.confidence_score) ?? 0;
    return rightConfidence - leftConfidence;
  });

  const sources: FieldSource[] = [];
  for (const row of ordered) {
    const key = `${row.source_name || ""}|${row.source_url || ""}|${row.source_type || ""}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    sources.push({
      source_type: mapEvidenceSourceType(row),
      source_name: row.source_name || "Fonte nao identificada",
      source_url: row.source_url || undefined,
    });
  }
  return sources;
}

function buildFieldStatus(rows: PoliticianFieldEvidenceRow[], fallbackValue: unknown, preferOfficial = false): FieldStatus {
  const usableRows = rows.filter((row) => hasUsableValue(row.field_value_json));
  if (usableRows.length === 0) {
    return fallbackStatus(fallbackValue, preferOfficial);
  }

  if (usableRows.some((row) => row.conflict_status === "conflicting_sources")) {
    return "partial";
  }

  const sources = buildSources(usableRows);
  const strongRows = usableRows.filter(
    (row) => row.is_verified || ["A", "B"].includes(String(row.source_tier || "").toUpperCase()),
  );
  const distinctStrongSources = new Set(
    strongRows.map((row) => `${row.source_name || ""}|${row.source_url || ""}`),
  );
  const distinctValueKeys = new Set(
    strongRows.map((row) => JSON.stringify(row.field_value_json ?? null)),
  );

  if (distinctStrongSources.size >= 2 && distinctValueKeys.size <= 1) {
    return "cross_confirmed";
  }

  if (strongRows.length > 0) {
    return "official_confirmed";
  }

  const editorialOnly = sources.every((source) =>
    ["editorial_internal", "unknown"].includes(source.source_type),
  );
  if (editorialOnly) {
    return "editorial_only";
  }

  const lowConfidence = usableRows.every((row) => (toNumber(row.confidence_score) ?? 0) < 0.45);
  if (lowConfidence) {
    return "partial";
  }

  return "available";
}

function pickEvidenceValue(rows: PoliticianFieldEvidenceRow[], fallbackValue: unknown) {
  const usableRows = rows
    .filter((row) => hasUsableValue(row.field_value_json))
    .sort((left, right) => {
      const leftPriority = toNumber(left.source_priority) ?? 999;
      const rightPriority = toNumber(right.source_priority) ?? 999;
      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority;
      }
      const leftVerified = left.is_verified ? 1 : 0;
      const rightVerified = right.is_verified ? 1 : 0;
      if (leftVerified !== rightVerified) {
        return rightVerified - leftVerified;
      }
      const leftConfidence = toNumber(left.confidence_score) ?? 0;
      const rightConfidence = toNumber(right.confidence_score) ?? 0;
      return rightConfidence - leftConfidence;
    });

  return usableRows[0]?.field_value_json ?? fallbackValue;
}

function mapFieldSources(fieldKey: string, rows: PoliticianFieldEvidenceRow[], status: FieldStatus): FieldSource[] {
  if (rows.length > 0) {
    return buildSources(rows);
  }

  if (status === "not_found") {
    return [];
  }

  return [
    {
      source_type: "official_secondary",
      source_name: sourceNameForField(fieldKey),
    },
  ];
}

export function buildProfileFieldsFromEvidenceSnapshot(
  politician: PoliticianScoreRow,
  evidenceRows: PoliticianFieldEvidenceRow[],
): ProfileField[] {
  const evidenceByField = new Map<string, PoliticianFieldEvidenceRow[]>();
  for (const row of evidenceRows) {
    const bucket = evidenceByField.get(row.field_key) ?? [];
    bucket.push(row);
    evidenceByField.set(row.field_key, bucket);
  }

  return REQUIRED_PROFILE_FIELDS.map((fieldKey) => {
    const fallbackValue = getFieldCandidate(politician, fieldKey);
    const mappedEvidence = (SCORE_FIELD_ALIASES[fieldKey] ?? []).flatMap(
      (alias) => evidenceByField.get(alias) ?? [],
    );
    const directEvidence = evidenceByField.get(fieldKey) ?? [];
    const candidates = [...directEvidence, ...mappedEvidence];
    const preferOfficial = ["nome_completo", "patrimonio_tse", "id_tse", "numero_candidatura"].includes(fieldKey);
    const status = buildFieldStatus(candidates, fallbackValue, preferOfficial);
    const value = pickEvidenceValue(candidates, fallbackValue);

    return {
      field_key: fieldKey,
      field_label: fieldKey.replace(/_/g, " "),
      status,
      value: value === undefined ? null : (value as string | number | boolean | null),
      weight: FIELD_WEIGHTS[fieldKey] ?? 1,
      is_critical: CRITICAL_FIELDS.includes(fieldKey),
      is_integrity_field: INTEGRITY_FIELDS.includes(fieldKey),
      sources: mapFieldSources(fieldKey, candidates, status),
    };
  });
}

export async function loadEvidenceRowsForPoliticians(
  politicianIds: number[],
): Promise<Map<number, PoliticianFieldEvidenceRow[]>> {
  const ids = politicianIds.filter((id) => Number.isFinite(id));
  const rowsByPolitician = new Map<number, PoliticianFieldEvidenceRow[]>();

  if (ids.length === 0) {
    return rowsByPolitician;
  }

  const pool = getPgPool();
  const result = await pool.query<PoliticianFieldEvidenceRow>(
    `
      SELECT
        politician_id,
        field_key,
        field_value_json,
        source_name,
        source_url,
        source_type,
        source_tier,
        source_weight,
        source_priority,
        conflict_status,
        is_verified,
        confidence_score
      FROM politician_field_values
      WHERE politician_id = ANY($1::int[])
      ORDER BY politician_id ASC, field_key ASC, source_priority ASC NULLS LAST, confidence_score DESC NULLS LAST
    `,
    [ids],
  );

  for (const row of result.rows) {
    const bucket = rowsByPolitician.get(row.politician_id) ?? [];
    bucket.push(row);
    rowsByPolitician.set(row.politician_id, bucket);
  }

  return rowsByPolitician;
}

export async function buildProfileFieldsForPolitician(
  politician: PoliticianScoreRow,
): Promise<ProfileField[]> {
  if (!politician.id || !Number.isFinite(Number(politician.id))) {
    return buildProfileFieldsFromEvidenceSnapshot(politician, []);
  }

  const evidenceRows = await loadEvidenceRowsForPoliticians([Number(politician.id)]);
  return buildProfileFieldsFromEvidenceSnapshot(
    politician,
    evidenceRows.get(Number(politician.id)) ?? [],
  );
}

export function buildRequiredFieldAudit(fields: ProfileField[]) {
  const byKey = new Map(fields.map((field) => [field.field_key, field]));
  const missingRequiredFields: string[] = [];
  const partialRequiredFields: string[] = [];
  const filledRequiredFields: string[] = [];

  for (const fieldKey of REQUIRED_PROFILE_FIELDS) {
    const field = byKey.get(fieldKey);
    const status = field?.status ?? "not_found";

    if (status === "not_found" || status === "unavailable" || status === "pending" || status === "error") {
      missingRequiredFields.push(fieldKey);
      continue;
    }

    if (status === "partial") {
      partialRequiredFields.push(fieldKey);
      continue;
    }

    filledRequiredFields.push(fieldKey);
  }

  const groups = REQUIRED_FIELD_GROUPS.map((group) => {
    const groupMissing = group.fields.filter((fieldKey) => missingRequiredFields.includes(fieldKey));
    const groupPartial = group.fields.filter((fieldKey) => partialRequiredFields.includes(fieldKey));
    const groupFilled = group.fields.filter((fieldKey) => filledRequiredFields.includes(fieldKey));

    return {
      group: group.group,
      priority: group.priority,
      total: group.fields.length,
      filled: groupFilled.length,
      partial: groupPartial.length,
      missing: groupMissing.length,
      missing_fields: groupMissing,
      partial_fields: groupPartial,
    };
  });

  return {
    total_required_fields: REQUIRED_PROFILE_FIELDS.length,
    filled_required_fields_count: filledRequiredFields.length,
    partial_required_fields_count: partialRequiredFields.length,
    missing_required_fields_count: missingRequiredFields.length,
    missing_required_fields: missingRequiredFields,
    partial_required_fields: partialRequiredFields,
    groups,
  };
}
