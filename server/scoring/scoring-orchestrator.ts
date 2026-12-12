/**
 * Orquestrador do scoring v2.
 *
 * Indicadores públicos separados: completude da coleta e confirmação.
 * Integridade fora da nota (lista factual). Comportamento à parte.
 * `score_final` é composto legado de compatibilidade (API/banco/ordenação):
 * média completude/confirmação − penalidades, com teto por cobertura
 * aplicado POR ÚLTIMO e sem bônus — nunca passa do teto anunciado.
 */

import {
  ProfileScoreInput,
  ProfileScoreResult,
  ProfileScoreCap,
  ScoreCalculationAudit,
  ScoreConfiguration,
} from "./scoring-types";

import {
  calculateCoverageScore,
  calculateSourceQualityScore,
  calculateEvidenceScore,
  calculateConfirmationScore,
  buildIntegrityRecords,
  buildBehaviorIndicators,
  buildCollectionPeriod,
  calculateIntegrityRiskScore,
  calculateScoreConfidence,
  countCriticalMissingFields,
  countRelevantPartialFields,
  calculateCriticalMissingPenalty,
  calculatePartialPenalty,
  dedupeFields,
  getBand,
  getScoreLabel,
  clamp,
  round,
} from "./scoring-calculators";

import {
  DEFAULT_SCORE_CONFIG,
  SCORE_DISCLAIMER,
  getFieldWeight,
  getStatusCoverageMultiplier,
  getStatusEvidenceMultiplier,
} from "./scoring-config";

function capForCoverage(coverage: number, config: ScoreConfiguration): ProfileScoreCap {
  if (coverage < 25) {
    return { cap_applied: true, cap_reason: "coverage_below_25", cap_value: config.caps.coverage_below_25_cap };
  }
  if (coverage < 40) {
    return { cap_applied: true, cap_reason: "coverage_below_40", cap_value: config.caps.coverage_below_40_cap };
  }
  if (coverage < 60) {
    return { cap_applied: true, cap_reason: "coverage_below_60", cap_value: config.caps.coverage_below_60_cap };
  }
  return { cap_applied: false, cap_reason: null, cap_value: 100 };
}

export function calculateProfileScore(
  input: ProfileScoreInput,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): ProfileScoreResult {
  const fields = dedupeFields(input.fields);
  const coverage = calculateCoverageScore(fields, config);
  const sourceQuality = calculateSourceQualityScore(fields, config);
  const evidence = calculateEvidenceScore(fields, config);
  const confirmation = calculateConfirmationScore(fields, config);

  const completenessScore = coverage.weighted_coverage;
  const confirmationScore = confirmation.score;

  const criticalMissingCount = countCriticalMissingFields(fields, config);
  const partialCount = countRelevantPartialFields(fields, config);
  const criticalMissingPenalty = calculateCriticalMissingPenalty(criticalMissingCount, config);
  const partialPenalty = calculatePartialPenalty(partialCount, config);

  // Composto legado: bruto (antes de penalidades/teto) -> penalidades -> teto.
  // Sem bônus. Confirmação null (nenhum campo com dado) entra como 0 só aqui;
  // o indicador público continua null (ausência, não zero).
  const scoreFinalBruto =
    completenessScore * config.weights.completeness_score +
    (confirmationScore ?? 0) * config.weights.confirmation_score;
  const cap = capForCoverage(completenessScore, config);
  const scoreFinal = clamp(
    Math.min(scoreFinalBruto - criticalMissingPenalty - partialPenalty, cap.cap_value),
    0,
    100,
  );

  const scoreConfidence = calculateScoreConfidence(completenessScore, confirmationScore);

  return {
    completeness_score: round(completenessScore),
    confirmation_score: confirmationScore === null ? null : round(confirmationScore),
    coverage_score: round(completenessScore),
    source_quality_score: sourceQuality.score,
    evidence_score: evidence.score,
    integrity_risk_score: null,
    score_final_bruto: round(clamp(scoreFinalBruto, 0, 100)),
    score_final: round(scoreFinal),
    score_confidence: round(scoreConfidence),
    score_band: getBand(completenessScore),
    confidence_band: getBand(scoreConfidence),
    score_label: getScoreLabel(scoreConfidence),
    critical_missing_count: criticalMissingCount,
    partial_count: partialCount,
    fields_total: fields.length,
    fields_with_data: fields.filter((f) => getStatusCoverageMultiplier(f.status) > 0).length,
    missing_fields: coverage.missing_fields,
    partial_fields: coverage.partial_fields,
    integrity_records: buildIntegrityRecords(fields, config),
    behavior_indicators: buildBehaviorIndicators(fields),
    collection_period: buildCollectionPeriod(fields),
    cap,
    penalties_and_bonus: {
      critical_missing_penalty: criticalMissingPenalty,
      partial_penalty: partialPenalty,
      official_bonus: 0,
      total_adjustments: -(criticalMissingPenalty + partialPenalty),
    },
    calculation_version: config.version,
    calculated_at: new Date().toISOString(),
  };
}

export function calculateProfileScoreWithAudit(
  input: ProfileScoreInput,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): ScoreCalculationAudit {
  const fields = dedupeFields(input.fields);
  const scoreResult = calculateProfileScore(input, config);
  const coverageBreakdown = calculateCoverageScore(fields, config);
  const sourceQualityBreakdown = calculateSourceQualityScore(fields, config);
  const evidenceBreakdown = calculateEvidenceScore(fields, config);
  const confirmationBreakdown = calculateConfirmationScore(fields, config);
  const integrityRecords = buildIntegrityRecords(fields, config);
  const behaviorIndicators = buildBehaviorIndicators(fields);

  const fieldsAnalyzed = fields.map((field) => ({
    field_key: field.field_key,
    field_label: field.field_label,
    status: field.status,
    weight: getFieldWeight(field.field_key, config),
    is_critical: field.is_critical,
    coverage_multiplier: getStatusCoverageMultiplier(field.status),
    evidence_multiplier: getStatusEvidenceMultiplier(field.status),
    sources_count: field.sources?.length || 0,
  }));

  const sourcesCountMap: Record<string, number> = {};
  for (const field of fields) {
    for (const source of field.sources ?? []) {
      sourcesCountMap[source.source_type] = (sourcesCountMap[source.source_type] || 0) + 1;
    }
  }

  const intermediateSteps = [
    {
      step: "completeness",
      value: coverageBreakdown.weighted_coverage,
      description: `Completude da coleta: peso preenchido ${coverageBreakdown.filled_weight}/${coverageBreakdown.total_weight}; ausentes: ${coverageBreakdown.missing_fields.join(", ") || "nenhum"}`,
    },
    {
      step: "confirmation",
      value: confirmationBreakdown.score ?? 0,
      description:
        confirmationBreakdown.score === null
          ? "Confirmação: nenhum campo com dado (indicador ausente, não zero)"
          : `Confirmação sobre ${confirmationBreakdown.fields_considered} campos com dado (status + melhor fonte, 50/50); ${confirmationBreakdown.fields_without_source} sem fonte registrada`,
    },
    {
      step: "integrity_records",
      value: integrityRecords.length,
      description: "Registros factuais de integridade listados à parte, sem subscore e fora da nota",
    },
    {
      step: "legacy_composite_raw",
      value: scoreResult.score_final_bruto,
      description: "Composto legado bruto (completude × 50% + confirmação × 50%), antes de penalidades e teto",
    },
    {
      step: "penalties",
      value: scoreResult.penalties_and_bonus.total_adjustments,
      description: `Penalidades: críticos ausentes −${scoreResult.penalties_and_bonus.critical_missing_penalty}, parciais −${scoreResult.penalties_and_bonus.partial_penalty}; sem bônus`,
    },
    {
      step: "cap_last",
      value: scoreResult.score_final,
      description: scoreResult.cap.cap_reason
        ? `Teto por cobertura aplicado por último: máximo ${scoreResult.cap.cap_value} (${scoreResult.cap.cap_reason})`
        : "Sem teto (cobertura ≥ 60%)",
    },
  ];

  const reasons: string[] = [];
  if (coverageBreakdown.weighted_coverage < 50) {
    reasons.push(`Coleta incompleta (${round(coverageBreakdown.weighted_coverage)}% de completude)`);
  }
  if (scoreResult.critical_missing_count > 0) {
    reasons.push(`${scoreResult.critical_missing_count} campos críticos ainda não coletados`);
  }
  if (confirmationBreakdown.fields_without_source > 0) {
    reasons.push(`${confirmationBreakdown.fields_without_source} campos com dado sem fonte registrada`);
  }
  if (confirmationBreakdown.score === null) {
    reasons.push("Nenhum campo com dado para confirmar");
  }

  return {
    score_result: scoreResult,
    coverage_breakdown: coverageBreakdown,
    confirmation_breakdown: confirmationBreakdown,
    source_quality_breakdown: sourceQualityBreakdown,
    evidence_breakdown: evidenceBreakdown,
    integrity_records: integrityRecords,
    behavior_indicators: behaviorIndicators,
    integrity_risk_breakdown: calculateIntegrityRiskScore(fields, config),
    fields_analyzed: fieldsAnalyzed,
    sources_summary: {
      total_count: fields.reduce((sum, f) => sum + (f.sources?.length || 0), 0),
      by_type: sourcesCountMap as ScoreCalculationAudit["sources_summary"]["by_type"],
    },
    intermediate_steps: intermediateSteps,
    summary_reason:
      reasons.length > 0
        ? reasons.join("; ")
        : "Coleta completa e campos confirmados nas fontes registradas",
    disclaimer: SCORE_DISCLAIMER,
  };
}

export function buildScoreSummaryForDisplay(auditResult: ScoreCalculationAudit): object {
  const result = auditResult.score_result;
  const sources = auditResult.sources_summary;
  const sourcesList = Object.entries(sources.by_type)
    .filter(([, count]) => count > 0)
    .map(([sourceType, count]) => `${sourceType.replace(/_/g, " ")} (${count})`);

  const isPreliminary = result.completeness_score < 25 || result.score_confidence < 40;

  return {
    politician_slug: "",
    completeness_score: result.completeness_score,
    confirmation_score: result.confirmation_score,
    integrity_records: result.integrity_records,
    behavior_indicators: result.behavior_indicators,
    score_final: result.score_final,
    score_band: result.score_band,
    score_confidence: result.score_confidence,
    confidence_band: result.confidence_band,
    score_label: result.score_label,
    coverage_percentage: Math.round(result.coverage_score),
    sources_used: sourcesList.length > 0 ? sourcesList.join(", ") : "Sem fontes registradas",
    critical_missing_count: result.critical_missing_count,
    last_updated: result.calculated_at,
    summary_reason: auditResult.summary_reason,
    disclaimer: auditResult.disclaimer,
    is_preliminary: isPreliminary,
    is_low_confidence: result.score_confidence < 50,
    should_show_warning: isPreliminary || result.critical_missing_count >= 4,
  };
}

export function validateProfileScoreInput(input: ProfileScoreInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!input.politician_slug) errors.push("politician_slug é obrigatório");
  if (!Array.isArray(input.fields)) {
    errors.push("fields deve ser um array");
  } else if (input.fields.length === 0) {
    errors.push("fields não pode ser vazio");
  }
  for (const [idx, field] of (input.fields ?? []).entries()) {
    if (!field.field_key) errors.push(`Campo ${idx}: field_key obrigatório`);
    if (!field.field_label) errors.push(`Campo ${idx}: field_label obrigatório`);
    if (!field.status) errors.push(`Campo ${idx}: status obrigatório`);
    if (field.weight === undefined || field.weight < 0) {
      errors.push(`Campo ${idx}: weight inválido`);
    }
  }
  return { valid: errors.length === 0, errors };
}
