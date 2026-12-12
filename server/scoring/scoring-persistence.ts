/**
 * Camada de persistência do score no banco de dados
 */

import { ProfileScoreResult, ScoreCalculationAudit } from "./scoring-types";

const roundOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : Math.round(value);

type Database = any;

// ============================================================================
// SALVAR SCORE
// ============================================================================

export function saveProfileScore(
  db: Database,
  slugPolitician: string,
  scoreResult: ProfileScoreResult,
  audit?: ScoreCalculationAudit
): { success: boolean; error?: string } {
  try {
    // Atualiza registro principal
    const updateStmt = db.prepare(`
      UPDATE politicians
      SET score_final = ?,
          score_final_bruto = ?,
          coverage_score = ?,
          source_quality_score = ?,
          evidence_score = ?,
          integrity_risk_score = ?,
          score_confidence = ?,
          score_band = ?,
          confidence_band = ?,
          score_label = ?,
          critical_missing_count = ?,
          partial_count = ?,
          score_calculation_version = ?,
          score_calculated_at = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE slug = ?
    `);

    updateStmt.run(
      Math.round(scoreResult.score_final),
      Math.round(scoreResult.score_final_bruto),
      Math.round(scoreResult.coverage_score),
      roundOrNull(scoreResult.source_quality_score),
      roundOrNull(scoreResult.evidence_score),
      roundOrNull(scoreResult.integrity_risk_score),
      Math.round(scoreResult.score_confidence),
      scoreResult.score_band,
      scoreResult.confidence_band,
      scoreResult.score_label,
      scoreResult.critical_missing_count,
      scoreResult.partial_count,
      scoreResult.calculation_version,
      scoreResult.calculated_at,
      slugPolitician
    );

    // Salva histórico
    const historyStmt = db.prepare(`
      INSERT INTO politician_score_history (
        politician_slug,
        score_final,
        score_final_bruto,
        coverage_score,
        source_quality_score,
        evidence_score,
        integrity_risk_score,
        score_confidence,
        score_band,
        confidence_band,
        score_label,
        critical_missing_count,
        partial_count,
        calculation_version,
        calculated_at,
        calculation_audit_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    historyStmt.run(
      slugPolitician,
      Math.round(scoreResult.score_final),
      Math.round(scoreResult.score_final_bruto),
      Math.round(scoreResult.coverage_score),
      roundOrNull(scoreResult.source_quality_score),
      roundOrNull(scoreResult.evidence_score),
      roundOrNull(scoreResult.integrity_risk_score),
      Math.round(scoreResult.score_confidence),
      scoreResult.score_band,
      scoreResult.confidence_band,
      scoreResult.score_label,
      scoreResult.critical_missing_count,
      scoreResult.partial_count,
      scoreResult.calculation_version,
      scoreResult.calculated_at,
      audit ? JSON.stringify(audit) : null
    );

    // Salva auditoria detalhada se fornecida
    if (audit) {
      const auditStmt = db.prepare(`
        INSERT INTO score_calculation_audit (
          politician_slug,
          coverage_score_raw,
          coverage_score_weighted,
          coverage_total_weight,
          coverage_filled_weight,
          source_quality_score,
          source_quality_weak_ratio,
          source_quality_penalty_applied,
          evidence_score,
          evidence_cross_confirmed_count,
          evidence_official_confirmed_count,
          integrity_risk_score,
          integrity_alert_count,
          integrity_alert_density,
          score_final_bruto,
          score_final,
          score_confidence,
          cap_applied,
          cap_reason,
          cap_value,
          critical_missing_penalty,
          partial_penalty,
          official_bonus,
          fields_total,
          fields_with_data,
          calculation_version,
          calculated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      auditStmt.run(
        slugPolitician,
        audit.coverage_breakdown.raw_coverage,
        audit.coverage_breakdown.weighted_coverage,
        audit.coverage_breakdown.total_weight,
        audit.coverage_breakdown.filled_weight,
        audit.source_quality_breakdown.score,
        audit.source_quality_breakdown.weak_source_ratio,
        audit.source_quality_breakdown.penalty_applied,
        audit.evidence_breakdown.score,
        audit.evidence_breakdown.cross_confirmed_count,
        audit.evidence_breakdown.official_confirmed_count,
        audit.integrity_risk_breakdown.score,
        audit.integrity_risk_breakdown.alert_count,
        audit.integrity_risk_breakdown.alert_density,
        audit.score_result.score_final_bruto,
        audit.score_result.score_final,
        audit.score_result.score_confidence,
        audit.score_result.cap.cap_applied ? 1 : 0,
        audit.score_result.cap.cap_reason,
        audit.score_result.cap.cap_value,
        audit.score_result.penalties_and_bonus.critical_missing_penalty,
        audit.score_result.penalties_and_bonus.partial_penalty,
        audit.score_result.penalties_and_bonus.official_bonus,
        audit.score_result.fields_total,
        audit.score_result.fields_with_data,
        audit.score_result.calculation_version,
        audit.score_result.calculated_at
      );
    }

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    return {
      success: false,
      error: `Erro ao salvar score: ${message}`,
    };
  }
}

// ============================================================================
// RECUPERAR SCORE
// ============================================================================

export function getProfileScore(
  db: Database,
  slugPolitician: string
): (ProfileScoreResult & { slug: string; last_calculation: string }) | null {
  try {
    const stmt = db.prepare(`
      SELECT 
        slug,
        score_final,
        score_final_bruto,
        coverage_score,
        source_quality_score,
        evidence_score,
        integrity_risk_score,
        score_confidence,
        score_band,
        confidence_band,
        score_label,
        critical_missing_count,
        partial_count,
        score_calculation_version,
        score_calculated_at
      FROM politicians
      WHERE slug = ?
    `);

    const row = stmt.get(slugPolitician) as any;

    if (!row || row.score_final === null || row.score_final === undefined) {
      return null;
    }

    return {
      slug: row.slug,
      score_final: row.score_final || 0,
      score_final_bruto: row.score_final_bruto || 0,
      coverage_score: row.coverage_score || 0,
      completeness_score: row.coverage_score || 0,
      confirmation_score: null,
      source_quality_score: row.source_quality_score ?? null,
      evidence_score: row.evidence_score ?? null,
      integrity_risk_score: row.integrity_risk_score ?? null,
      score_confidence: row.score_confidence || 0,
      score_band: row.score_band || "media",
      confidence_band: row.confidence_band || "media",
      score_label: row.score_label || "parcialmente_confirmada",
      critical_missing_count: row.critical_missing_count || 0,
      partial_count: row.partial_count || 0,
      calculation_version: row.score_calculation_version || "v1.0.0",
      calculated_at: row.score_calculated_at || new Date().toISOString(),
      cap: { cap_applied: false, cap_reason: null, cap_value: 100 },
      penalties_and_bonus: {
        critical_missing_penalty: 0,
        partial_penalty: 0,
        official_bonus: 0,
        total_adjustments: 0,
      },
      fields_total: 0,
      fields_with_data: 0,
      missing_fields: [],
      partial_fields: [],
      integrity_records: [],
      behavior_indicators: [],
      collection_period: { earliest_collected_at: null, latest_collected_at: null, note: "" },
      last_calculation: row.score_calculated_at || "nunca",
    };
  } catch (error) {
    console.error(`Erro ao recuperar score de ${slugPolitician}:`, error);
    return null;
  }
}

// ============================================================================
// RECUPERAR HISTÓRICO DEscore
// ============================================================================

export function getProfileScoreHistory(
  db: Database,
  slugPolitician: string,
  limit: number = 10
): Array<any> {
  try {
    const stmt = db.prepare(`
      SELECT * FROM politician_score_history
      WHERE politician_slug = ?
      ORDER BY calculated_at DESC
      LIMIT ?
    `);

    return stmt.all(slugPolitician, limit) as Array<any>;
  } catch (error) {
    console.error(`Erro ao recuperar histórico de ${slugPolitician}:`, error);
    return [];
  }
}

// ============================================================================
// RECUPERAR AUDITORIA COMPLETA
// ============================================================================

export function getScoreAudit(
  db: Database,
  slugPolitician: string
): ScoreCalculationAudit | null {
  try {
    const stmt = db.prepare(`
      SELECT calculation_audit_json
      FROM politician_score_history
      WHERE politician_slug = ?
      ORDER BY calculated_at DESC
      LIMIT 1
    `);

    const row = stmt.get(slugPolitician) as any;

    if (!row || !row.calculation_audit_json) {
      return null;
    }

    return JSON.parse(row.calculation_audit_json) as ScoreCalculationAudit;
  } catch (error) {
    console.error(`Erro ao recuperar auditoria de ${slugPolitician}:`, error);
    return null;
  }
}

// ============================================================================
// LISTAR POLÍTICOS SEM SCORE
// ============================================================================

export function listPoliticiansWithoutScore(
  db: Database,
  limit: number = 100
): Array<{ slug: string; display_name: string }> {
  try {
    const stmt = db.prepare(`
      SELECT slug, display_name
      FROM politicians
      WHERE score_final IS NULL
      LIMIT ?
    `);

    return stmt.all(limit) as Array<{ slug: string; display_name: string }>;
  } catch (error) {
    console.error("Erro ao listar políticos sem score:", error);
    return [];
  }
}

// ============================================================================
// ESTATÍSTICAS DE SCORING
// ============================================================================

export function getScoringStatistics(
  db: Database
): {
  total_politicians: number;
  with_score: number;
  without_score: number;
  average_score: number;
  distribution: Record<string, number>;
} {
  try {
    // Total
    const totalStmt = db.prepare("SELECT COUNT(*) as count FROM politicians");
    const totalRow = totalStmt.get() as any;
    const totalPoliticians = totalRow.count || 0;

    // Com score
    const withScoreStmt = db.prepare(
      "SELECT COUNT(*) as count FROM politicians WHERE score_final IS NOT NULL"
    );
    const withScoreRow = withScoreStmt.get() as any;
    const withScore = withScoreRow.count || 0;

    // Média
    const avgStmt = db.prepare(
      "SELECT AVG(score_final) as avg FROM politicians WHERE score_final IS NOT NULL"
    );
    const avgRow = avgStmt.get() as any;
    const averageScore = avgRow.avg || 0;

    // Distribuição por banda
    const distStmt = db.prepare(`
      SELECT 
        score_band,
        COUNT(*) as count
      FROM politicians
      WHERE score_final IS NOT NULL
      GROUP BY score_band
    `);
    const distRows = distStmt.all() as Array<any>;
    const distribution: Record<string, number> = {};
    for (const row of distRows) {
      distribution[row.score_band || "sem_banda"] = row.count || 0;
    }

    return {
      total_politicians: totalPoliticians,
      with_score: withScore,
      without_score: totalPoliticians - withScore,
      average_score: Math.round(averageScore * 100) / 100,
      distribution,
    };
  } catch (error) {
    console.error("Erro ao obter estatísticas de scoring:", error);
    return {
      total_politicians: 0,
      with_score: 0,
      without_score: 0,
      average_score: 0,
      distribution: {},
    };
  }
}

// ============================================================================
// LIMPAR SCORES ANTIGOS (para cleanup)
// ============================================================================

export function cleanupOldScores(
  db: Database,
  daysToKeep: number = 30
): { deleted: number } {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const stmt = db.prepare(`
      DELETE FROM politician_score_history
      WHERE calculated_at < ?
    `);

    const result = stmt.run(cutoffDate.toISOString());

    return { deleted: result.changes };
  } catch (error) {
    console.error("Erro ao limpar scores antigos:", error);
    return { deleted: 0 };
  }
}
