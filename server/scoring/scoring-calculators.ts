/**
 * Funções puras de cálculo dos componentes do score
 * Cada função é determinística, stateless e auditável
 */

import {
  ProfileField,
  FieldStatus,
  CoverageScoreBreakdown,
  SourceQualityBreakdown,
  EvidenceBreakdown,
  IntegrityRiskBreakdown,
  ScoreConfiguration,
  ProfileScoreInput,
} from "./scoring-types";

import {
  getFieldWeight,
  getStatusCoverageMultiplier,
  getStatusEvidenceMultiplier,
  getSourceTypeWeight,
  isCriticalField,
  isIntegrityField,
  INTEGRITY_FIELD_WEIGHTS,
  INTEGRITY_SUBSCORES,
  DEFAULT_SCORE_CONFIG,
} from "./scoring-config";

// ============================================================================
// 1. COVERAGE SCORE
// ============================================================================

/**
 * Calcula score de cobertura do perfil
 *
 * Fórmula:
 * coverage_score = (sum(weight × multiplier) / sum(weight)) × 100
 *
 * Multiplicadores por status:
 * - available/official_confirmed/cross_confirmed = peso integral
 * - partial = 0.45
 * - unavailable/not_found/pending/error = 0
 */
export function calculateCoverageScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): CoverageScoreBreakdown {
  let totalWeight = 0;
  let filledWeight = 0;
  let fieldsCount = 0;
  let fieldsFilled = 0;
  let fieldsPartial = 0;

  for (const field of fields) {
    const weight = getFieldWeight(field.field_key, config);
    totalWeight += weight;
    fieldsCount += 1;

    // Aplica multiplicador baseado no status
    const multiplier = getStatusCoverageMultiplier(field.status);

    if (multiplier > 0) {
      filledWeight += weight * multiplier;

      if (field.status === "partial") {
        fieldsPartial += 1;
      } else {
        fieldsFilled += 1;
      }
    }
  }

  // Evita divisão por zero
  const rawCoverage = totalWeight > 0 ? (filledWeight / totalWeight) * 100 : 0;
  const weightedCoverage = Math.round(rawCoverage * 100) / 100; // 2 casas decimais

  return {
    raw_coverage: Math.round(rawCoverage * 100) / 100,
    weighted_coverage: weightedCoverage,
    total_weight: totalWeight,
    filled_weight: filledWeight,
    fields_count: fieldsCount,
    fields_filled: fieldsFilled,
    fields_partial: fieldsPartial,
  };
}

// ============================================================================
// 2. SOURCE QUALITY SCORE
// ============================================================================

/**
 * Mede qualidade das fontes utilizadas
 *
 * Fórmula:
 * quality = (sum(peso_fonte × campos_abastecidos) / sum(campos_relevantes)) × 100
 *
 * Aplicar penalidades se muitas fontes fracas:
 * - >40% fontes fracas => -10
 * - >70% fontes fracas => -18
 */
export function calculateSourceQualityScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): SourceQualityBreakdown {
  const sourceTypeCount: Record<string, number> = {};
  let totalFieldsCovered = 0;
  let totalSourceWeight = 0;

  // Conta campos cobertos e pesos das fontes
  for (const field of fields) {
    if (!field.sources || field.sources.length === 0) {
      continue;
    }

    totalFieldsCovered += 1;

    // Para cada fonte, soma seu peso
    for (const source of field.sources) {
      const sourceWeight = getSourceTypeWeight(source.source_type);
      totalSourceWeight += sourceWeight;

      if (!sourceTypeCount[source.source_type]) {
        sourceTypeCount[source.source_type] = 0;
      }
      sourceTypeCount[source.source_type] += 1;
    }
  }

  // Evita divisão por zero
  let rawScore = totalFieldsCovered > 0 ? (totalSourceWeight / totalFieldsCovered) * 100 : 0;
  rawScore = Math.min(100, Math.max(0, rawScore)); // Clamp 0-100

  // Calcula proporção de fontes fracas
  const weakSourceTypes = ["manual_seed", "editorial_internal", "ai_inference"];
  let weakSourceCount = 0;

  for (const type of weakSourceTypes) {
    weakSourceCount += sourceTypeCount[type] || 0;
  }

  const weakSourceRatio = totalFieldsCovered > 0 ? weakSourceCount / totalFieldsCovered : 0;

  // Aplica penalidades
  let penaltyApplied = 0;
  const threshold1 = config.weak_source_thresholds.moderate_penalty; // 0.40
  const threshold2 = config.weak_source_thresholds.severe_penalty; // 0.70

  if (weakSourceRatio > threshold2) {
    penaltyApplied = -18;
  } else if (weakSourceRatio > threshold1) {
    penaltyApplied = -10;
  }

  let finalScore = rawScore + penaltyApplied;
  finalScore = Math.min(100, Math.max(0, finalScore)); // Clamp

  return {
    score: Math.round(finalScore * 100) / 100,
    weak_source_ratio: Math.round(weakSourceRatio * 10000) / 10000,
    penalty_applied: penaltyApplied,
    sources_by_type: sourceTypeCount as Record<string, number>,
    total_fields_covered: totalFieldsCovered,
  };
}

// ============================================================================
// 3. EVIDENCE SCORE
// ============================================================================

/**
 * Mede grau de confirmação dos dados
 *
 * Fórmula:
 * evidence = (sum(weight × fator_confirmacao) / sum(weight)) × 100
 *
 * Fatores por status:
 * - cross_confirmed = 1.00
 * - official_confirmed = 0.90
 * - available = 0.75
 * etc.
 */
export function calculateEvidenceScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): EvidenceBreakdown {
  const confirmationByField: Map<string, number> = new Map();
  let totalWeight = 0;
  let evidenceWeight = 0;
  let crossConfirmedCount = 0;
  let officialConfirmedCount = 0;

  for (const field of fields) {
    const weight = getFieldWeight(field.field_key, config);
    totalWeight += weight;

    const confirmationFactor = getStatusEvidenceMultiplier(field.status);
    evidenceWeight += weight * confirmationFactor;

    confirmationByField.set(field.field_key, confirmationFactor);

    if (field.status === "cross_confirmed") {
      crossConfirmedCount += 1;
    } else if (field.status === "official_confirmed") {
      officialConfirmedCount += 1;
    }
  }

  const rawScore = totalWeight > 0 ? (evidenceWeight / totalWeight) * 100 : 0;
  const score = Math.round(rawScore * 100) / 100;

  return {
    score: Math.min(100, Math.max(0, score)),
    confirmation_by_field: confirmationByField,
    cross_confirmed_count: crossConfirmedCount,
    official_confirmed_count: officialConfirmedCount,
  };
}

// ============================================================================
// 4. INTEGRITY RISK SCORE
// ============================================================================

/**
 * Mede risco reputacional e integridade
 *
 * Para cada campo crítico, atribui subscore:
 * - 85 = sem alerta
 * - 50 = insuficiente
 * - 40 = alerta leve
 * - 25 = alerta moderado
 * - 10 = alerta relevante
 * - 0 = múltiplos alertas
 *
 * Fórmula:
 * integrity = (sum(subscore × peso) / sum(peso)) × 100
 */
export function calculateIntegrityRiskScore(
  fields: ProfileField[]
): IntegrityRiskBreakdown {
  const criticalFields: Record<string, number> = {};
  let totalWeight = 0;
  let scoreSum = 0;
  let alertCount = 0;

  for (const field of fields) {
    if (!isIntegrityField(field.field_key)) {
      continue;
    }

    const fieldWeight = INTEGRITY_FIELD_WEIGHTS[field.field_key] || 1;
    totalWeight += fieldWeight;

    // Determine subscore based on field status
    let subscore =
      INTEGRITY_SUBSCORES[(field.status as keyof typeof INTEGRITY_SUBSCORES) || "informacao_insuficiente"] ||
      INTEGRITY_SUBSCORES.informacao_insuficiente;

    // Se field tem dados e status é "pending" ou "error", treat as insuficiente
    if ((field.status === "pending" || field.status === "error") && !field.value) {
      subscore = INTEGRITY_SUBSCORES.informacao_insuficiente;
    }

    // Se tem alerta (value com informações negativas), diminui score
    if (field.status === "available" && field.value) {
      // Text analysis simples: se começa com "alerta", "investigação", "processo"
      const strValue = JSON.stringify(field.value).toLowerCase();
      if (
        strValue.includes("alerta") ||
        strValue.includes("investigação") ||
        strValue.includes("processo")
      ) {
        subscore = INTEGRITY_SUBSCORES.alerta_leve;
        alertCount += 1;
      }
    }

    criticalFields[field.field_key] = subscore;
    scoreSum += subscore * fieldWeight;
  }

  const rawScore = totalWeight > 0 ? scoreSum / totalWeight : 85; // Default sem alertas
  const score = Math.round(rawScore * 100) / 100;
  const alertDensity = Object.keys(criticalFields).length > 0 ? alertCount / Object.keys(criticalFields).length : 0;

  return {
    score: Math.min(100, Math.max(0, score)),
    critical_fields: criticalFields,
    alert_count: alertCount,
    alert_density: Math.round(alertDensity * 10000) / 10000,
  };
}

// ============================================================================
// 5. SCORE CONFIDENCE
// ============================================================================

/**
 * Mede confiança na nota do score
 *
 * Fórmula:
 * confidence =
 *   coverage × 0.45 +
 *   source_quality × 0.30 +
 *   evidence × 0.25
 */
export function calculateScoreConfidence(
  coverageScore: number,
  sourceQualityScore: number,
  evidenceScore: number
): number {
  const confidence =
    coverageScore * 0.45 + sourceQualityScore * 0.3 + evidenceScore * 0.25;

  return Math.round(confidence * 100) / 100;
}

// ============================================================================
// FUNÇÕES AUXILIARES: PENALIDADES E BÔNUS
// ============================================================================

export function countCriticalMissingFields(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): number {
  return fields.filter((f) => {
    const isCritical = isCriticalField(f.field_key, config);
    const isEmpty =
      !f.value ||
      f.status === "unavailable" ||
      f.status === "not_found" ||
      f.status === "pending" ||
      f.status === "error";

    return isCritical && isEmpty;
  }).length;
}

export function countRelevantPartialFields(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): number {
  return fields.filter((f) => {
    const isRelevant = isCriticalField(f.field_key, config) || isIntegrityField(f.field_key);
    return isRelevant && f.status === "partial";
  }).length;
}

export function calculateCriticalMissingPenalty(
  criticalMissingCount: number,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): number {
  return criticalMissingCount * config.penalties.critical_missing_per_field;
}

export function calculatePartialPenalty(
  partialCount: number,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG
): number {
  const penalty = Math.min(
    config.penalties.partial_max_penalty,
    partialCount * config.penalties.partial_per_field
  );
  return penalty;
}

export function calculateOfficialBonus(
  fields: ProfileField[]
): number {
  let bonus = 0;

  // Procura confirmações oficiais específicas
  for (const field of fields) {
    if (field.status === "official_confirmed" || field.status === "cross_confirmed") {
      const fieldKey = field.field_key.toLowerCase();

      if (fieldKey.includes("patrimonio") && fieldKey.includes("tse")) {
        bonus += Math.min(6, 6); // +6
      } else if (fieldKey.includes("processo")) {
        bonus += Math.min(8, 8 - bonus); // +8
      } else if (fieldKey.includes("contrato") && fieldKey.includes("transparency")) {
        bonus += Math.min(8, 8 - bonus); // +8
      } else if (fieldKey.includes("empresa")) {
        bonus += Math.min(6, 6 - bonus); // +6
      } else if (fieldKey.includes("doacao") && fieldKey.includes("eleitoral")) {
        bonus += Math.min(6, 6 - bonus); // +6
      }
    }
  }

  // Limita bônus máximo em 20
  return Math.min(20, bonus);
}

// ============================================================================
// HELPERS: BANDAS E RÓTULOS
// ============================================================================

export function getBand(score: number): "baixa" | "media" | "alta" {
  if (score < 40) return "baixa";
  if (score < 70) return "media";
  return "alta";
}

export function getScoreLabel(
  scoreConfidence: number
): "leitura_preliminar" | "parcialmente_confirmada" | "leitura_robusta" {
  if (scoreConfidence < 40) return "leitura_preliminar";
  if (scoreConfidence < 70) return "parcialmente_confirmada";
  return "leitura_robusta";
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round(value: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}
