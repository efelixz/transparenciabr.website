/**
 * Barrel export para o sistema de scoring
 * Importar tudo que precisa da pasta scoring daqui
 */

// =============================================================================
// TIPOS
// =============================================================================

export {
  type ProfileField,
  type FieldSource,
  type ProfileScoreInput,
  type ProfileScoreResult,
  type CoverageScoreBreakdown,
  type SourceQualityBreakdown,
  type EvidenceBreakdown,
  type IntegrityRiskBreakdown,
  type ConfirmationBreakdown,
  type IntegrityRecord,
  type BehaviorIndicator,
  type ScoreCalculationAudit,
  type FieldStatus,
  type SourceType,
  type ScoreBand,
} from "./scoring-types";

// =============================================================================
// CONFIGURAÇÃO
// =============================================================================

export {
  FIELD_WEIGHTS,
  CRITICAL_FIELDS,
  INTEGRITY_FIELDS,
  DEFAULT_SCORE_CONFIG,
  SCORE_DISCLAIMER,
} from "./scoring-config";

// =============================================================================
// CALCULADORES
// =============================================================================

export {
  calculateCoverageScore,
  calculateSourceQualityScore,
  calculateEvidenceScore,
  calculateConfirmationScore,
  buildIntegrityRecords,
  buildBehaviorIndicators,
  buildCollectionPeriod,
  dedupeFields,
  calculateIntegrityRiskScore,
  calculateScoreConfidence,
} from "./scoring-calculators";

// =============================================================================
// ORQUESTRADOR
// =============================================================================

export {
  calculateProfileScore,
  calculateProfileScoreWithAudit,
  validateProfileScoreInput,
  buildScoreSummaryForDisplay,
} from "./scoring-orchestrator";

// =============================================================================
// PERSISTÊNCIA
// =============================================================================

export {
  saveProfileScore,
  getProfileScore,
  getProfileScoreHistory,
  getScoreAudit,
  listPoliticiansWithoutScore,
  getScoringStatistics,
  cleanupOldScores,
} from "./scoring-persistence";

// =============================================================================
// ROTAS
// =============================================================================

export {
  getScoreRoute,
  recalculateScoreRoute,
  getScoreHistoryRoute,
  getScoreAuditRoute,
  getScoringStatsRoute,
  batchRecalculateRoute,
  registerScoringRoutes,
} from "./scoring-routes";

// =============================================================================
// SCHEMA
// =============================================================================

export {
  SCORING_SCHEMA_ADDITIONS,
  applyScoringSchemaMigrations,
} from "./scoring-schema";

// =============================================================================
// EXEMPLOS
// =============================================================================

export {
  setupScoringDatabase,
  calculateSingleProfileScore,
  calculateBatchScores,
  displayProfileScore,
  displayScoreHistory,
  displayScoreAudit,
  displayScoringStatistics,
  findPoliticiansWithoutScore,
  runFullDemo,
} from "./examples";
