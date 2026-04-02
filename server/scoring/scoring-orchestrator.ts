/**
 * Orquestrador principal do scoring
 * Coordena todos os componentes, aplica regras de teto/penalidade/bônus e gera auditoria
 */

import {
  ProfileScoreInput,
  ProfileScoreResult,
  ProfileScoreCap,
  PenaltiesAndBonus,
  ScoreCalculationAudit,
  ScoreConfiguration,
} from "./scoring-types";

import {
  calculateCoverageScore,
  calculateSourceQualityScore,
  calculateEvidenceScore,
  calculateIntegrityRiskScore,
  calculateScoreConfidence,
  countCriticalMissingFields,
  countRelevantPartialFields,
  calculateCriticalMissingPenalty,
  calculatePartialPenalty,
  calculateOfficialBonus,
  getBand,
  getScoreLabel,
  clamp,
  round,
} from "./scoring-calculators";

import { DEFAULT_SCORE_CONFIG, SCORE_DISCLAIMER, CRITICAL_FIELDS } from "./scoring-config";

// ============================================================================
// FUNÇÃO PRINCIPAL DE ORQUESTRAÇÃO
// ============================================================================

/**
 * Calcula score de confiabilidade completo para um perfil
 *
 * Fluxo:
 * 1. Calcula 4 sub-scores
 * 2. Calcula score bruto (média ponderada)
 * 3. Aplica teto baseado em cobertura
 * 4. Calcula penalidades (campos críticos, partial)
 * 5. Aplica bônus (confirmações oficiais)
 * 6. Calcula confiança
 * 7. Retorna resultado + auditoria completa
 */
export function calculateProfileScore(
  input: ProfileScoreInput,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): ProfileScoreResult {
  const startTime = Date.now();

  // PASSO 1: Calcula componentes
  const coverageBreakdown = calculateCoverageScore(input.fields, config);
  const sourceQualityBreakdown = calculateSourceQualityScore(input.fields, config);
  const evidenceBreakdown = calculateEvidenceScore(input.fields, config);
  const integrityRiskBreakdown = calculateIntegrityRiskScore(input.fields);

  // PASSO 2: Calcula score bruto (sem teto, penalidades ou bônus)
  let scoreFinalBruto =
    coverageBreakdown.weighted_coverage * config.weights.coverage_score +
    sourceQualityBreakdown.score * config.weights.source_quality_score +
    evidenceBreakdown.score * config.weights.evidence_score +
    integrityRiskBreakdown.score * config.weights.integrity_risk_score;

  // PASSO 3: Aplica teto baseado em cobertura
  let cap: ProfileScoreCap = {
    cap_applied: false,
    cap_reason: null,
    cap_value: 100,
  };

  const coverage = coverageBreakdown.weighted_coverage;

  if (coverage < 25) {
    cap = {
      cap_applied: true,
      cap_reason: "coverage_below_25",
      cap_value: config.caps.coverage_below_25_cap,
    };
    scoreFinalBruto = Math.min(scoreFinalBruto, cap.cap_value);
  } else if (coverage < 40) {
    cap = {
      cap_applied: true,
      cap_reason: "coverage_below_40",
      cap_value: config.caps.coverage_below_40_cap,
    };
    scoreFinalBruto = Math.min(scoreFinalBruto, cap.cap_value);
  } else if (coverage < 60) {
    cap = {
      cap_applied: true,
      cap_reason: "coverage_below_60",
      cap_value: config.caps.coverage_below_60_cap,
    };
    scoreFinalBruto = Math.min(scoreFinalBruto, cap.cap_value);
  }

  // PASSO 4: Conta campos críticos ausentes e partial
  const criticalMissingCount = countCriticalMissingFields(input.fields, config);
  const partialCount = countRelevantPartialFields(input.fields, config);

  // PASSO 5: Calcula penalidades
  const criticalMissingPenalty = calculateCriticalMissingPenalty(
    criticalMissingCount,
    config
  );
  const partialPenalty = calculatePartialPenalty(partialCount, config);

  // PASSO 6: Calcula bônus
  const officialBonus = calculateOfficialBonus(input.fields);

  // PASSO 7: Aplica ajustes
  let scoreFinal =
    scoreFinalBruto - criticalMissingPenalty - partialPenalty + officialBonus;

  // Clamp final score entre 0 e 100
  scoreFinal = clamp(scoreFinal, 0, 100);

  // PASSO 8: Calcula confiança da nota
  const scoreConfidence = calculateScoreConfidence(
    coverageBreakdown.weighted_coverage,
    sourceQualityBreakdown.score,
    evidenceBreakdown.score
  );

  // PASSO 9: Determina bandas e rótulos
  const scoreBand = getBand(scoreFinal);
  const confidenceBand = getBand(scoreConfidence);
  const scoreLabel = getScoreLabel(scoreConfidence);

  // PASSO 10: Monta resultado
  const result: ProfileScoreResult = {
    // Componentes
    coverage_score: round(coverageBreakdown.weighted_coverage),
    source_quality_score: round(sourceQualityBreakdown.score),
    evidence_score: round(evidenceBreakdown.score),
    integrity_risk_score: round(integrityRiskBreakdown.score),

    // Scores finais
    score_final_bruto: round(scoreFinalBruto),
    score_final: round(scoreFinal),

    // Confiança
    score_confidence: round(scoreConfidence),

    // Bandas
    score_band: scoreBand,
    confidence_band: confidenceBand,
    score_label: scoreLabel,

    // Informações operacionais
    critical_missing_count: criticalMissingCount,
    partial_count: partialCount,
    fields_total: input.fields.length,
    fields_with_data: input.fields.filter(
      (f) => f.value && f.status !== "pending" && f.status !== "error"
    ).length,

    // Auditoria
    cap,
    penalties_and_bonus: {
      critical_missing_penalty: criticalMissingPenalty,
      partial_penalty: partialPenalty,
      official_bonus: officialBonus,
      total_adjustments: officialBonus - criticalMissingPenalty - partialPenalty,
    },

    // Metadata
    calculation_version: config.version,
    calculated_at: new Date().toISOString(),
  };

  return result;
}

// ============================================================================
// FUNÇÃO DE AUDITORIA COMPLETA
// ============================================================================

export function calculateProfileScoreWithAudit(
  input: ProfileScoreInput,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): ScoreCalculationAudit {
  // Calcula score
  const scoreResult = calculateProfileScore(input, config);

  // Gera breakdowns reutilizando cálculos
  const coverageBreakdown = calculateCoverageScore(input.fields, config);
  const sourceQualityBreakdown = calculateSourceQualityScore(input.fields, config);
  const evidenceBreakdown = calculateEvidenceScore(input.fields, config);
  const integrityRiskBreakdown = calculateIntegrityRiskScore(input.fields);

  // Monta detalhes dos campos
  const fieldsAnalyzed = input.fields.map((field) => {
    return {
      field_key: field.field_key,
      field_label: field.field_label,
      status: field.status,
      weight: field.weight,
      is_critical: field.is_critical,
      coverage_multiplier: field.status === "partial" ? 0.45 : (field.value ? 1.0 : 0),
      evidence_multiplier: evidenceBreakdown.confirmation_by_field.get(field.field_key) || 0,
      sources_count: field.sources?.length || 0,
    };
  });

  // Monta sumário de fontes
  const sourcesCountMap: Record<string, number> = {};
  for (const field of input.fields) {
    if (!field.sources) continue;
    for (const source of field.sources) {
      sourcesCountMap[source.source_type] =
        (sourcesCountMap[source.source_type] || 0) + 1;
    }
  }

  // Monta passos intermediários
  const intermediateSteps = [
    {
      step: "coverage_calculation",
      value: coverageBreakdown.weighted_coverage,
      description: `Cobertura: ${coverageBreakdown.filled_weight}/${coverageBreakdown.total_weight} weight`,
    },
    {
      step: "source_quality_calculation",
      value: sourceQualityBreakdown.score,
      description: `Qualidade: ${sourceQualityBreakdown.total_fields_covered} campos cobertos`,
    },
    {
      step: "evidence_calculation",
      value: evidenceBreakdown.score,
      description: `Evidência: ${evidenceBreakdown.cross_confirmed_count} campos confirmados`,
    },
    {
      step: "integrity_calculation",
      value: integrityRiskBreakdown.score,
      description: `Integridade: ${integrityRiskBreakdown.alert_count} alertas`,
    },
    {
      step: "raw_score",
      value: scoreResult.score_final_bruto,
      description: "Score bruto antes de ajustes",
    },
    {
      step: "cap_application",
      value: scoreResult.cap.cap_applied ? scoreResult.cap.cap_value : scoreResult.score_final_bruto,
      description: scoreResult.cap.cap_reason
        ? `Teto aplicado: ${scoreResult.cap.cap_reason}`
        : "Sem teto",
    },
    {
      step: "penalties_and_bonus",
      value: scoreResult.score_final,
      description: `Penalidades: -${scoreResult.penalties_and_bonus.critical_missing_penalty + scoreResult.penalties_and_bonus.partial_penalty}, Bônus: +${scoreResult.penalties_and_bonus.official_bonus}`,
    },
  ];

  // Monta motivo resumido
  const reasons: string[] = [];

  if (coverageBreakdown.weighted_coverage < 50) {
    reasons.push(`Perfil com cobertura baixa (${round(coverageBreakdown.weighted_coverage)}%)`);
  }

  if (scoreResult.critical_missing_count > 0) {
    reasons.push(`${scoreResult.critical_missing_count} campos críticos ausentes`);
  }

  if (sourceQualityBreakdown.penalty_applied < 0) {
    reasons.push(
      `Fontes com qualidade limitada (-${Math.abs(sourceQualityBreakdown.penalty_applied)} pts)`
    );
  }

  if (scoreResult.score_confidence < 50) {
    reasons.push("Confiança média da nota");
  }

  const summaryReason =
    reasons.length > 0 ? reasons.join("; ") : "Perfil com dados robustos e bem documentados";

  // Monta auditoria completa
  const audit: ScoreCalculationAudit = {
    score_result: scoreResult,
    coverage_breakdown: coverageBreakdown,
    source_quality_breakdown: sourceQualityBreakdown,
    evidence_breakdown: evidenceBreakdown,
    integrity_risk_breakdown: integrityRiskBreakdown,
    fields_analyzed: fieldsAnalyzed,
    sources_summary: {
      total_count: input.fields.reduce(
        (sum, f) => sum + (f.sources?.length || 0),
        0
      ),
      by_type: sourcesCountMap as Record<string, number>,
    },
    intermediate_steps: intermediateSteps,
    summary_reason: summaryReason,
    disclaimer: SCORE_DISCLAIMER,
  };

  return audit;
}

// ============================================================================
// HELPER: Monta sumário para exibição
// ============================================================================

export function buildScoreSummaryForDisplay(
  auditResult: ScoreCalculationAudit
): object {
  const result = auditResult.score_result;
  const sources = auditResult.sources_summary;

  // Lista de tipos de fonte para display
  const sourcesList: string[] = [];
  for (const [sourceType, count] of Object.entries(sources.by_type)) {
    if (count > 0) {
      sourcesList.push(`${sourceType.replace(/_/g, " ")} (${count})`);
    }
  }

  const isPreliminary = result.score_confidence < 40 || result.coverage_score < 25;
  const isLowConfidence = result.score_confidence < 50;
  const shouldShowWarning = isPreliminary || result.critical_missing_count >= 4;

  return {
    // Scores principais
    politician_slug: "", // Será preenchido pelo caller
    score_final: result.score_final,
    score_band: result.score_band,
    score_confidence: result.score_confidence,
    confidence_band: result.confidence_band,
    score_label: result.score_label,

    // Detalhes de preenchimento
    coverage_percentage: Math.round(result.coverage_score),
    sources_used: sourcesList.length > 0 ? sourcesList.join(", ") : "Sem fontes registradas",
    critical_missing_count: result.critical_missing_count,
    last_updated: result.calculated_at,

    // Explicação
    summary_reason: auditResult.summary_reason,
    disclaimer: auditResult.disclaimer,

    // Estados da UI
    is_preliminary: isPreliminary,
    is_low_confidence: isLowConfidence,
    should_show_warning: shouldShowWarning,
  };
}

// ============================================================================
// HELPER: Validação de entrada
// ============================================================================

export function validateProfileScoreInput(input: ProfileScoreInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!input.politician_slug) {
    errors.push("politician_slug é obrigatório");
  }

  if (!Array.isArray(input.fields)) {
    errors.push("fields deve ser um array");
  } else if (input.fields.length === 0) {
    errors.push("fields não pode ser vazio");
  }

  for (const [idx, field] of input.fields.entries()) {
    if (!field.field_key) {
      errors.push(`Campo ${idx}: field_key obrigatório`);
    }
    if (!field.field_label) {
      errors.push(`Campo ${idx}: field_label obrigatório`);
    }
    if (!field.status) {
      errors.push(`Campo ${idx}: status obrigatório`);
    }
    if (field.weight === undefined || field.weight < 0) {
      errors.push(`Campo ${idx}: weight inválido`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
