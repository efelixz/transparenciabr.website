/**
 * Funções puras de cálculo dos indicadores v2.
 *
 * Desenho v2 (docs/SCORE_METODOLOGIA_E_CORRECAO.md):
 * - Completude da coleta: cobertura ponderada de todos os campos avaliados.
 * - Confirmação: só sobre campos COM dado, fundindo status de confirmação e
 *   qualidade da MELHOR fonte do campo (50/50). Cada campo conta uma vez:
 *   duplicatas de field_key são deduplicadas e várias fontes no mesmo campo
 *   não inflam o resultado.
 * - Integridade não gera subscore: vira lista factual (buildIntegrityRecords).
 * - Comportamento (presença/votações/gastos) é indicador separado, só com
 *   dado numérico real já presente na estrutura do campo.
 */

import {
  ProfileField,
  FieldSource,
  CoverageScoreBreakdown,
  SourceQualityBreakdown,
  EvidenceBreakdown,
  ConfirmationBreakdown,
  IntegrityRecord,
  BehaviorIndicator,
  CollectionPeriod,
  ScoreConfiguration,
} from "./scoring-types";

import {
  getFieldWeight,
  getStatusCoverageMultiplier,
  getStatusEvidenceMultiplier,
  getSourceTypeWeight,
  isCriticalField,
  isIntegrityField,
  DEFAULT_SCORE_CONFIG,
} from "./scoring-config";

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round(value: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/** Melhor fonte do campo (maior peso); null se nenhuma fonte registrada. */
export function bestSource(field: ProfileField): FieldSource | null {
  if (!field.sources || field.sources.length === 0) return null;
  return [...field.sources].sort(
    (a, b) => getSourceTypeWeight(b.source_type) - getSourceTypeWeight(a.source_type),
  )[0];
}

function bestSourceWeight(field: ProfileField): number {
  const source = bestSource(field);
  return source ? getSourceTypeWeight(source.source_type) : 0;
}

/**
 * Cada campo conta uma vez: duplicatas do mesmo field_key são reduzidas à
 * entrada mais completa (maior multiplicador de cobertura; desempate pela
 * melhor fonte).
 */
export function dedupeFields(fields: ProfileField[]): ProfileField[] {
  const byKey = new Map<string, ProfileField>();
  for (const field of fields) {
    const current = byKey.get(field.field_key);
    if (!current) {
      byKey.set(field.field_key, field);
      continue;
    }
    const candidateRank = getStatusCoverageMultiplier(field.status);
    const currentRank = getStatusCoverageMultiplier(current.status);
    if (
      candidateRank > currentRank ||
      (candidateRank === currentRank && bestSourceWeight(field) > bestSourceWeight(current))
    ) {
      byKey.set(field.field_key, field);
    }
  }
  return [...byKey.values()];
}

function hasData(field: ProfileField): boolean {
  return getStatusCoverageMultiplier(field.status) > 0;
}

// ============================================================================
// 1. COMPLETUDE DA COLETA (cobertura ponderada)
// ============================================================================

export function calculateCoverageScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): CoverageScoreBreakdown {
  const unique = dedupeFields(fields);
  let totalWeight = 0;
  let filledWeight = 0;
  let fieldsFilled = 0;
  let fieldsPartial = 0;
  const missingFields: string[] = [];
  const partialFields: string[] = [];

  for (const field of unique) {
    const weight = getFieldWeight(field.field_key, config);
    totalWeight += weight;
    const multiplier = getStatusCoverageMultiplier(field.status);
    if (multiplier > 0) {
      filledWeight += weight * multiplier;
      if (field.status === "partial") {
        fieldsPartial += 1;
        partialFields.push(field.field_key);
      } else {
        fieldsFilled += 1;
      }
    } else {
      missingFields.push(field.field_key);
    }
  }

  const rawCoverage = totalWeight > 0 ? (filledWeight / totalWeight) * 100 : 0;
  return {
    raw_coverage: round(rawCoverage),
    weighted_coverage: round(rawCoverage),
    total_weight: totalWeight,
    filled_weight: round(filledWeight),
    fields_count: unique.length,
    fields_filled: fieldsFilled,
    fields_partial: fieldsPartial,
    missing_fields: missingFields,
    partial_fields: partialFields,
  };
}

// ============================================================================
// 2. CONFIRMAÇÃO (evidência + qualidade da melhor fonte, campos com dado)
// ============================================================================

/**
 * Metade "fonte" da confirmação: peso da melhor fonte de cada campo com
 * dado, ponderado pelo peso do campo. Campo com dado e sem fonte registrada
 * contribui 0 nesta metade (explicitado em fields_without_source da
 * confirmação). Sem penalidade extra por fonte fraca: o peso baixo da fonte
 * já é a penalidade — subtrair de novo contaria duas vezes.
 */
export function calculateSourceQualityScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): SourceQualityBreakdown {
  const filled = dedupeFields(fields).filter(hasData);
  const sourcesByType: Record<string, number> = {};
  let totalWeight = 0;
  let weightedBest = 0;
  let fieldsCovered = 0;
  let weakBestCount = 0;
  const weakTypes = new Set(["manual_seed", "editorial_internal", "ai_inference", "unknown"]);

  for (const field of filled) {
    const weight = getFieldWeight(field.field_key, config);
    totalWeight += weight;
    const source = bestSource(field);
    if (source) {
      fieldsCovered += 1;
      weightedBest += weight * getSourceTypeWeight(source.source_type);
      sourcesByType[source.source_type] = (sourcesByType[source.source_type] || 0) + 1;
      if (weakTypes.has(source.source_type)) weakBestCount += 1;
    }
  }

  return {
    score: totalWeight > 0 ? round(clamp((weightedBest / totalWeight) * 100, 0, 100)) : null,
    // Proporção de campos com dado cuja MELHOR fonte é fraca (0-1, nunca >1).
    weak_source_ratio: filled.length > 0 ? round(weakBestCount / filled.length, 4) : 0,
    penalty_applied: 0,
    sources_by_type: sourcesByType as SourceQualityBreakdown["sources_by_type"],
    total_fields_covered: fieldsCovered,
  };
}

/** Metade "status" da confirmação, só sobre campos com dado. */
export function calculateEvidenceScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): EvidenceBreakdown {
  const filled = dedupeFields(fields).filter(hasData);
  const confirmationByField: Record<string, number> = {};
  let totalWeight = 0;
  let evidenceWeight = 0;
  let crossConfirmedCount = 0;
  let officialConfirmedCount = 0;

  for (const field of filled) {
    const weight = getFieldWeight(field.field_key, config);
    totalWeight += weight;
    const factor = getStatusEvidenceMultiplier(field.status);
    evidenceWeight += weight * factor;
    confirmationByField[field.field_key] = factor;
    if (field.status === "cross_confirmed") crossConfirmedCount += 1;
    else if (field.status === "official_confirmed") officialConfirmedCount += 1;
  }

  return {
    score: totalWeight > 0 ? round(clamp((evidenceWeight / totalWeight) * 100, 0, 100)) : null,
    confirmation_by_field: confirmationByField,
    cross_confirmed_count: crossConfirmedCount,
    official_confirmed_count: officialConfirmedCount,
  };
}

/**
 * Confirmação v2 = média das duas metades acima. Como ambas usam o mesmo
 * denominador (peso dos campos com dado), equivale a ponderar cada campo com
 * dado por 0,5 × status + 0,5 × melhor fonte — uma vez por campo.
 * null quando nenhum campo tem dado (ausência, não zero).
 */
export function calculateConfirmationScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): ConfirmationBreakdown {
  const filled = dedupeFields(fields).filter(hasData);
  const bestSourceByField: Record<string, string | null> = {};
  let fieldsWithoutSource = 0;
  for (const field of filled) {
    const source = bestSource(field);
    bestSourceByField[field.field_key] = source ? source.source_name : null;
    if (!source) fieldsWithoutSource += 1;
  }

  const sourceQuality = calculateSourceQualityScore(fields, config).score;
  const evidence = calculateEvidenceScore(fields, config).score;
  const score =
    sourceQuality === null || evidence === null
      ? null
      : round(clamp((sourceQuality + evidence) / 2, 0, 100));

  return {
    score,
    fields_considered: filled.length,
    fields_without_source: fieldsWithoutSource,
    best_source_by_field: bestSourceByField,
  };
}

// ============================================================================
// 3. INTEGRIDADE: lista factual, sem subscore
// ============================================================================

function proceduralStatusOf(field: ProfileField): string | null {
  const value = field.value as unknown;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of ["procedural_status", "status_processual", "situacao_processual"]) {
      const raw = record[key];
      if (typeof raw === "string" && raw.trim()) return raw.trim();
    }
  }
  return null;
}

/**
 * Campos de integridade COM dado coletado, como registros factuais com
 * fonte/data/status de coleta. Não infere alerta, gravidade nem status
 * jurídico do conteúdo: monitoramento ≠ investigação ≠ condenação, e só a
 * coleta pode classificar. Campo sem dado não vira registro nem "sem alerta".
 */
export function buildIntegrityRecords(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): IntegrityRecord[] {
  return dedupeFields(fields)
    .filter((field) => isIntegrityField(field.field_key, config) && hasData(field))
    .map((field) => {
      const source = bestSource(field);
      return {
        field_key: field.field_key,
        field_label: field.field_label,
        collection_status: field.status,
        procedural_status: proceduralStatusOf(field),
        source_name: source?.source_name ?? null,
        source_url: source?.source_url ?? null,
        collected_at: source?.collected_at ?? null,
      };
    });
}

/**
 * @deprecated v1 calculava um subscore de integridade quase constante.
 * Na v2 não há subscore: retorna score null e a contagem de registros.
 */
export function calculateIntegrityRiskScore(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
) {
  const records = buildIntegrityRecords(fields, config);
  const integrityFields = dedupeFields(fields).filter((f) =>
    isIntegrityField(f.field_key, config),
  );
  return {
    score: null,
    critical_fields: {} as Record<string, number>,
    alert_count: records.length,
    alert_density:
      integrityFields.length > 0 ? round(records.length / integrityFields.length, 4) : 0,
  };
}

// ============================================================================
// 4. COMPORTAMENTO: indicadores separados, só com dado numérico real
// ============================================================================

function numericValue(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function structuredNumber(
  value: unknown,
  keys: string[],
): { value: number; period: string | null } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    const parsed = numericValue(record[key]);
    if (parsed !== null) {
      const periodRaw =
        record.reference_period ?? record.periodo ?? record.period ?? record.ano;
      return {
        value: parsed,
        period:
          typeof periodRaw === "string" && periodRaw.trim()
            ? periodRaw.trim()
            : typeof periodRaw === "number"
              ? String(periodRaw)
              : null,
      };
    }
  }
  return null;
}

const BEHAVIOR_DEFS: Array<{
  key: BehaviorIndicator["key"];
  label: string;
  unit: string;
  fieldKeys: string[];
  structuredKeys: string[];
  valid: (value: number) => boolean;
}> = [
  {
    key: "presenca_plenario",
    label: "Presença em plenário registrada",
    unit: "%",
    fieldKeys: ["presenca_plenario", "presenca_plenario_percentual"],
    structuredKeys: ["percentual", "percent", "presenca_percentual", "value"],
    valid: (v) => v >= 0 && v <= 100,
  },
  {
    key: "votacoes",
    label: "Votações registradas",
    unit: "votações",
    fieldKeys: ["votacoes_comportamento"],
    structuredKeys: ["total_votacoes", "votacoes_total", "total"],
    valid: (v) => v >= 0,
  },
  {
    key: "gastos",
    label: "Uso de verba pública registrado",
    unit: "R$",
    fieldKeys: ["uso_verba_publica", "despesas_gabinete"],
    structuredKeys: ["valor_total", "total", "valor"],
    valid: (v) => v >= 0,
  },
];

/**
 * Extrai presença/votações/gastos apenas quando o campo já traz número
 * (primitivo ou objeto estruturado com chave conhecida). Texto livre,
 * objeto genérico (ex.: detail_json) ou ausência não viram indicador.
 * Nunca somados a completude/confirmação.
 */
export function buildBehaviorIndicators(fields: ProfileField[]): BehaviorIndicator[] {
  const unique = dedupeFields(fields);
  const indicators: BehaviorIndicator[] = [];
  for (const def of BEHAVIOR_DEFS) {
    const field = unique.find((f) => def.fieldKeys.includes(f.field_key) && hasData(f));
    if (!field) continue;
    const primitive = numericValue(field.value as unknown);
    const structured =
      primitive === null ? structuredNumber(field.value as unknown, def.structuredKeys) : null;
    const value = primitive ?? structured?.value ?? null;
    if (value === null || !def.valid(value)) continue;
    const source = bestSource(field);
    indicators.push({
      key: def.key,
      label: def.label,
      value: round(value),
      unit: def.unit,
      source_name: source?.source_name ?? null,
      source_url: source?.source_url ?? null,
      reference_period: field.reference_period ?? structured?.period ?? null,
      collected_at: source?.collected_at ?? null,
    });
  }
  return indicators;
}

// ============================================================================
// 5. PERÍODO DE COLETA E CONFIANÇA DA LEITURA
// ============================================================================

export function buildCollectionPeriod(fields: ProfileField[]): CollectionPeriod {
  const dates = dedupeFields(fields)
    .flatMap((f) => f.sources ?? [])
    .map((s) => s.collected_at)
    .filter((d): d is string => Boolean(d) && Number.isFinite(Date.parse(d as string)))
    .sort();
  return {
    earliest_collected_at: dates[0] ?? null,
    latest_collected_at: dates[dates.length - 1] ?? null,
    note:
      dates.length > 0
        ? "Datas de coleta registradas nas fontes dos campos."
        : "Sem data de coleta registrada nas fontes: retrato dos campos coletados até o cálculo, sem janela fixa.",
  };
}

/**
 * Confiança da leitura v2: o menor entre completude e confirmação — a
 * leitura só é tão confiável quanto sua perna mais fraca. Não é somada a
 * nenhum indicador. Sem campo com dado, confirmação é null e a confiança é 0.
 */
export function calculateScoreConfidence(
  completenessScore: number,
  confirmationScore: number | null,
): number {
  return round(clamp(Math.min(completenessScore, confirmationScore ?? 0), 0, 100));
}

// ============================================================================
// PENALIDADES (só do composto legado; sem bônus na v2)
// ============================================================================

export function countCriticalMissingFields(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): number {
  return dedupeFields(fields).filter(
    (f) => isCriticalField(f.field_key, config) && !hasData(f),
  ).length;
}

export function countRelevantPartialFields(
  fields: ProfileField[],
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): number {
  return dedupeFields(fields).filter(
    (f) =>
      (isCriticalField(f.field_key, config) || isIntegrityField(f.field_key, config)) &&
      f.status === "partial",
  ).length;
}

export function calculateCriticalMissingPenalty(
  criticalMissingCount: number,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): number {
  return criticalMissingCount * config.penalties.critical_missing_per_field;
}

export function calculatePartialPenalty(
  partialCount: number,
  config: ScoreConfiguration = DEFAULT_SCORE_CONFIG,
): number {
  return Math.min(
    config.penalties.partial_max_penalty,
    partialCount * config.penalties.partial_per_field,
  );
}

/** @deprecated v2 aboliu o bônus (furava o teto e premiava de novo o já contado). */
export function calculateOfficialBonus(): number {
  return 0;
}

export function getBand(score: number): "baixa" | "media" | "alta" {
  if (score < 40) return "baixa";
  if (score < 70) return "media";
  return "alta";
}

export function getScoreLabel(
  scoreConfidence: number,
): "leitura_preliminar" | "parcialmente_confirmada" | "leitura_robusta" {
  if (scoreConfidence < 40) return "leitura_preliminar";
  if (scoreConfidence < 70) return "parcialmente_confirmada";
  return "leitura_robusta";
}
