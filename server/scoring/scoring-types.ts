/**
 * Tipos e interfaces para o sistema de Score de Confiabilidade
 * Versão v1.0.0 - Sistema determinístico, auditável e reproduzível
 */

// ============================================================================
// STATUS E ENUM
// ============================================================================

export type FieldStatus =
  | "available"
  | "official_confirmed"
  | "cross_confirmed"
  | "editorial_only"
  | "inferred"
  | "partial"
  | "unavailable"
  | "not_found"
  | "pending"
  | "error";

export type SourceType =
  | "official_primary"
  | "official_secondary"
  | "judicial_public"
  | "transparency_public"
  | "electoral_official"
  | "registry_public"
  | "major_reliable_media"
  | "editorial_internal"
  | "manual_seed"
  | "ai_inference"
  | "unknown";

export type ScoreBand = "baixa" | "media" | "alta";

export type ScoreLabel = "leitura_preliminar" | "parcialmente_confirmada" | "leitura_robusta";

// ============================================================================
// STATUS MULTIPLICADORES
// ============================================================================

export const STATUS_COVERAGE_MULTIPLIERS: Record<FieldStatus, number> = {
  official_confirmed: 1.0,
  cross_confirmed: 1.0,
  available: 0.9,
  editorial_only: 0.7,
  inferred: 0.55,
  partial: 0.45,
  unavailable: 0.0,
  not_found: 0.0,
  pending: 0.0,
  error: 0.0,
};

export const STATUS_EVIDENCE_MULTIPLIERS: Record<FieldStatus, number> = {
  cross_confirmed: 1.0,
  official_confirmed: 0.9,
  available: 0.75,
  editorial_only: 0.45,
  inferred: 0.3,
  partial: 0.2,
  unavailable: 0.0,
  not_found: 0.0,
  pending: 0.0,
  error: 0.0,
};

export const SOURCE_TYPE_WEIGHTS: Record<SourceType, number> = {
  official_primary: 1.0,
  electoral_official: 1.0,
  official_secondary: 0.9,
  judicial_public: 0.95,
  transparency_public: 0.95,
  registry_public: 0.9,
  major_reliable_media: 0.75,
  editorial_internal: 0.5,
  manual_seed: 0.2,
  ai_inference: 0.15,
  unknown: 0.1,
};

// ============================================================================
// CAMPO E FONTE
// ============================================================================

export interface ProfileField {
  field_key: string;
  field_label: string;
  status: FieldStatus;
  value: string | number | boolean | null;
  weight: number; // peso do campo na cobertura geral
  is_critical: boolean; // se é campo crítico obrigatório
  is_integrity_field: boolean; // se é campo de integridade/risco
  sources?: FieldSource[];
}

export interface FieldSource {
  source_type: SourceType;
  source_name: string;
  source_url?: string;
  collected_at?: string;
}

// ============================================================================
// INPUT DE CÁLCULO
// ============================================================================

export interface ProfileScoreInput {
  politician_slug: string;
  fields: ProfileField[];
  // Dados opcionais para auditoria
  calculation_metadata?: {
    execution_id?: string;
    timestamp?: string;
    version?: string;
  };
}

// ============================================================================
// COMPONENTES DO SCORE
// ============================================================================

export interface CoverageScoreBreakdown {
  raw_coverage: number; // 0-100
  weighted_coverage: number; // com multiplicadores de status
  total_weight: number;
  filled_weight: number;
  fields_count: number;
  fields_filled: number;
  fields_partial: number;
}

export interface SourceQualityBreakdown {
  score: number; // 0-100
  weak_source_ratio: number; // 0-1
  penalty_applied: number; // -10, -18, ou 0
  sources_by_type: Record<SourceType, number>;
  total_fields_covered: number;
}

export interface EvidenceBreakdown {
  score: number; // 0-100
  confirmation_by_field: Map<string, number>;
  cross_confirmed_count: number;
  official_confirmed_count: number;
}

export interface IntegrityRiskBreakdown {
  score: number; // 0-100
  critical_fields: Record<string, number>; // field_key -> subscore (0-100)
  alert_count: number;
  alert_density: number; // 0-1
}

// ============================================================================
// OUTPUT DE CÁLCULO
// ============================================================================

export interface ProfileScoreCap {
  cap_applied: boolean;
  cap_reason:
    | "coverage_below_25"
    | "coverage_below_40"
    | "coverage_below_60"
    | null;
  cap_value: number;
}

export interface PenaltiesAndBonus {
  critical_missing_penalty: number;
  partial_penalty: number;
  official_bonus: number;
  total_adjustments: number;
}

export interface ProfileScoreResult {
  // Scores componentes
  coverage_score: number; // 0-100
  source_quality_score: number; // 0-100
  evidence_score: number; // 0-100
  integrity_risk_score: number; // 0-100

  // Score final
  score_final_bruto: number; // antes de penalidades, bônus e teto
  score_final: number; // 0-100, score final real exibido

  // Confiança da nota
  score_confidence: number; // 0-100

  // Bandas/classificações
  score_band: ScoreBand; // baixa (0-39), media (40-69), alta (70-100)
  confidence_band: ScoreBand;
  score_label: ScoreLabel;

  // Informações operacionais
  critical_missing_count: number;
  partial_count: number;
  fields_total: number;
  fields_with_data: number;

  // Auditoria detalhada
  cap: ProfileScoreCap;
  penalties_and_bonus: PenaltiesAndBonus;

  // Identificação e timestamp
  calculation_version: string; // ex: v1.0.0
  calculated_at: string; // ISO timestamp
}

// ============================================================================
// AUDITORIA COMPLETA
// ============================================================================

export interface ScoreCalculationAudit {
  score_result: ProfileScoreResult;

  // Breakdown completo
  coverage_breakdown: CoverageScoreBreakdown;
  source_quality_breakdown: SourceQualityBreakdown;
  evidence_breakdown: EvidenceBreakdown;
  integrity_risk_breakdown: IntegrityRiskBreakdown;

  // Campos analisados
  fields_analyzed: Array<{
    field_key: string;
    field_label: string;
    status: FieldStatus;
    weight: number;
    is_critical: boolean;
    coverage_multiplier: number;
    evidence_multiplier: number;
    sources_count: number;
  }>;

  // Fontes usadas
  sources_summary: {
    total_count: number;
    by_type: Record<SourceType, number>;
  };

  // Cálculos intermediários
  intermediate_steps: {
    step: string;
    value: number;
    description: string;
  }[];

  // Motivo resumido da nota
  summary_reason: string;

  // Disclaimer obrigatório
  disclaimer: string;
}

// ============================================================================
// CONFIGURAÇÃO GLOBAL
// ============================================================================

export interface ScoreConfiguration {
  version: string;
  weights: {
    coverage_score: number; // 0.30
    source_quality_score: number; // 0.25
    evidence_score: number; // 0.20
    integrity_risk_score: number; // 0.25
  };

  score_confidence_weights: {
    coverage: number; // 0.45
    source_quality: number; // 0.30
    evidence: number; // 0.25
  };

  caps: {
    coverage_below_25_cap: number; // 59
    coverage_below_40_cap: number; // 69
    coverage_below_60_cap: number; // 79
  };

  penalties: {
    critical_missing_per_field: number; // 3
    partial_max_penalty: number; // 20
    partial_per_field: number; // 0.8
  };

  weak_source_thresholds: {
    moderate_penalty: number; // 0.40 -> -10
    severe_penalty: number; // 0.70 -> -18
  };

  custom_field_weights?: Record<string, number>;
  critical_field_list?: string[];
  integrity_field_list?: string[];
}

// ============================================================================
// SUMÁRIO PARA EXIBIÇÃO
// ============================================================================

export interface ProfileScoreSummary {
  politician_slug: string;
  score_final: number;
  score_band: ScoreBand;
  score_confidence: number;
  confidence_band: ScoreBand;
  score_label: ScoreLabel;

  coverage_percentage: number;
  sources_used: string; // ex: "Câmara, TSE, Wikidata (3 fontes)"
  critical_missing_count: number;
  last_updated: string;

  summary_reason: string;
  disclaimer: string;

  // Links e ações
  audit_link?: string;
  details_link?: string;

  // Estados de UI
  is_preliminary: boolean;
  is_low_confidence: boolean;
  should_show_warning: boolean;
}
