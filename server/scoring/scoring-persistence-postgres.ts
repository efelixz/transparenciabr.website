import { getPgPool } from "../postgres/client";
import { ProfileScoreResult, ScoreCalculationAudit } from "./scoring-types";
import { DEFAULT_SCORE_CONFIG } from "./scoring-config";

const roundOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : Math.round(value);

export async function saveProfileScorePg(
  slugPolitician: string,
  scoreResult: ProfileScoreResult,
  audit?: ScoreCalculationAudit,
): Promise<{ success: boolean; error?: string }> {
  const pool = getPgPool();
  const client = await pool.connect();
  const criticalMissingCount = Math.round(scoreResult.critical_missing_count);
  const partialCount = Math.round(scoreResult.partial_count);

  try {
    await client.query("BEGIN");

    await client.query(
      `
        UPDATE politicians
        SET
          score_final = $1,
          score_final_bruto = $2,
          coverage_score = $3,
          source_quality_score = $4,
          evidence_score = $5,
          integrity_risk_score = $6,
          score_confidence = $7,
          score_band = $8,
          confidence_band = $9,
          score_label = $10,
          critical_missing_count = $11,
          partial_count = $12,
          score_risco = $16,
          nivel_risco = $8,
          score_confiabilidade = $17,
          nivel_confiabilidade = $8,
          profile_status = CASE
            WHEN COALESCE(completeness_percent, 0) >= 95
              AND $1 > 0
              AND (
                SELECT COUNT(DISTINCT COALESCE(pfv.source_name, pfv.source_url))
                FROM politician_field_values pfv
                WHERE pfv.politician_id = politicians.id
              ) >= 8
            THEN 'ready_full'
            WHEN COALESCE(completeness_percent, 0) >= 70
              AND $1 > 0
              AND (
                SELECT COUNT(DISTINCT COALESCE(pfv.source_name, pfv.source_url))
                FROM politician_field_values pfv
                WHERE pfv.politician_id = politicians.id
              ) >= 2
            THEN 'ready_core'
            WHEN COALESCE(completeness_percent, 0) > 0 THEN 'partial'
            ELSE COALESCE(profile_status, 'pending')
          END,
          score_calculation_version = $13,
          score_calculated_at = $14::timestamptz,
          updated_at = now()
        WHERE slug = $15
      `,
      [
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
          criticalMissingCount,
          partialCount,
        scoreResult.calculation_version,
        scoreResult.calculated_at,
        slugPolitician,
          Number(scoreResult.score_final),
          Number(scoreResult.score_final),
      ],
    );

    await client.query(
      `
        INSERT INTO politician_score_history (
          politician_id,
          politician_slug,
          score_type,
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
          final_score,
          level,
          calculation_version,
          calculated_at,
          calculation_audit_json
        )
        VALUES (
          (SELECT id FROM politicians WHERE slug = $1 LIMIT 1),
          $1,
          'confiabilidade',
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10,
          $11,
          $12,
          $13,
          $14,
          $15,
          $16,
          $17::timestamptz,
          $18
        )
      `,
      [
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
        criticalMissingCount,
        partialCount,
        scoreResult.score_final,
        scoreResult.score_band,
        scoreResult.calculation_version,
        scoreResult.calculated_at,
        audit ? JSON.stringify(audit) : null,
      ],
    );

    if (audit) {
      await client.query(
        `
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
          )
          VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10,
            $11, $12, $13, $14, $15,
            $16, $17, $18, $19, $20,
            $21, $22, $23, $24, $25,
            $26, $27::timestamptz
          )
        `,
        [
          slugPolitician,
          audit.coverage_breakdown.raw_coverage,
          audit.coverage_breakdown.weighted_coverage,
          audit.coverage_breakdown.total_weight,
          Math.round(audit.coverage_breakdown.filled_weight),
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
          Math.round(audit.score_result.score_final),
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
          audit.score_result.calculated_at,
        ],
      );
    }

    await client.query("COMMIT");
    return { success: true };
  } catch (error) {
    await client.query("ROLLBACK");
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    return { success: false, error: `Erro ao salvar score (postgres): ${message}` };
  } finally {
    client.release();
  }
}

export async function getProfileScorePg(slugPolitician: string) {
  const pool = getPgPool();
  const row = (
    await pool.query<any>(
      `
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
        WHERE slug = $1
        LIMIT 1
      `,
      [slugPolitician],
    )
  ).rows[0];

  if (!row || row.score_final === null || row.score_final === undefined) {
    return null;
  }

  // Extras v2 (confirmação, registros, comportamento, teto/penalidades) vivem
  // no JSON de auditoria do histórico — sem coluna nova, histórico preservado.
  const audit = await getScoreAuditPg(slugPolitician).catch(() => null);
  const auditResult =
    audit && audit.score_result?.calculation_version === (row.score_calculation_version || "v1.0.0")
      ? audit.score_result
      : null;

  return {
    slug: row.slug,
    completeness_score: auditResult?.completeness_score ?? Number(row.coverage_score || 0),
    confirmation_score: auditResult?.confirmation_score ?? null,
    score_final: Number(row.score_final || 0),
    score_final_bruto: Number(row.score_final_bruto || 0),
    coverage_score: Number(row.coverage_score || 0),
    source_quality_score: row.source_quality_score === null ? null : Number(row.source_quality_score),
    evidence_score: row.evidence_score === null ? null : Number(row.evidence_score),
    integrity_risk_score: row.integrity_risk_score === null ? null : Number(row.integrity_risk_score),
    score_confidence: Number(row.score_confidence || 0),
    score_band: row.score_band || "media",
    confidence_band: row.confidence_band || "media",
    score_label: row.score_label || "parcialmente_confirmada",
    critical_missing_count: Number(row.critical_missing_count || 0),
    partial_count: Number(row.partial_count || 0),
    calculation_version: row.score_calculation_version || "v1.0.0",
    calculated_at: row.score_calculated_at || new Date().toISOString(),
    cap: auditResult?.cap ?? { cap_applied: false, cap_reason: null, cap_value: 100 },
    penalties_and_bonus: auditResult?.penalties_and_bonus ?? {
      critical_missing_penalty: 0,
      partial_penalty: 0,
      official_bonus: 0,
      total_adjustments: 0,
    },
    fields_total: auditResult?.fields_total ?? 0,
    fields_with_data: auditResult?.fields_with_data ?? 0,
    missing_fields: auditResult?.missing_fields ?? [],
    partial_fields: auditResult?.partial_fields ?? [],
    integrity_records: auditResult?.integrity_records ?? [],
    behavior_indicators: auditResult?.behavior_indicators ?? [],
    collection_period: auditResult?.collection_period ?? {
      earliest_collected_at: null,
      latest_collected_at: null,
      note: "Período de coleta não registrado neste cálculo.",
    },
    last_calculation: row.score_calculated_at || "nunca",
  };
}

export async function getProfileScoreHistoryPg(slugPolitician: string, limit = 10) {
  const pool = getPgPool();
  const result = await pool.query(
    `
      SELECT * FROM politician_score_history
      WHERE politician_slug = $1
      ORDER BY calculated_at DESC
      LIMIT $2
    `,
    [slugPolitician, Math.min(Math.max(limit, 1), 100)],
  );

  return result.rows;
}

export async function getScoreAuditPg(slugPolitician: string) {
  const pool = getPgPool();
  const row = (
    await pool.query<{ calculation_audit_json: string | null }>(
      `
        SELECT calculation_audit_json
        FROM politician_score_history
        WHERE politician_slug = $1
        ORDER BY calculated_at DESC
        LIMIT 1
      `,
      [slugPolitician],
    )
  ).rows[0];

  if (!row?.calculation_audit_json) {
    return null;
  }

  try {
    return JSON.parse(row.calculation_audit_json);
  } catch {
    return null;
  }
}

export async function getScoringStatisticsPg() {
  const pool = getPgPool();
  const [totalRow, withScoreRow, avgRow, distRows] = await Promise.all([
    pool.query<{ count: string }>("SELECT COUNT(*)::text as count FROM politicians"),
    pool.query<{ count: string }>(
      "SELECT COUNT(*)::text as count FROM politicians WHERE score_final IS NOT NULL",
    ),
    pool.query<{ avg: string | null }>(
      "SELECT AVG(score_final)::text as avg FROM politicians WHERE score_final IS NOT NULL",
    ),
    pool.query<{ score_band: string | null; count: string }>(
      `
        SELECT score_band, COUNT(*)::text as count
        FROM politicians
        WHERE score_final IS NOT NULL
        GROUP BY score_band
      `,
    ),
  ]);

  const total = Number(totalRow.rows[0]?.count || 0);
  const withScore = Number(withScoreRow.rows[0]?.count || 0);
  const avg = Number(avgRow.rows[0]?.avg || 0);
  const distribution: Record<string, number> = {};

  for (const row of distRows.rows) {
    distribution[row.score_band || "sem_banda"] = Number(row.count || 0);
  }

  return {
    total_politicians: total,
    with_score: withScore,
    without_score: Math.max(total - withScore, 0),
    average_score: Math.round(avg * 100) / 100,
    distribution,
  };
}

export async function listPoliticiansWithoutScorePg(limit = 100) {
  const pool = getPgPool();
  const result = await pool.query<{ slug: string; display_name: string }>(
    `
      SELECT slug, display_name
      FROM politicians
      WHERE score_final IS NULL
      LIMIT $1
    `,
    [Math.min(Math.max(limit, 1), 500)],
  );
  return result.rows;
}

/** Perfis com score de versão anterior à atual (recálculo em lote pós-deploy). */
export async function listPoliticiansWithOutdatedScorePg(limit = 100) {
  const pool = getPgPool();
  const result = await pool.query<{ slug: string; display_name: string }>(
    `
      SELECT slug, display_name
      FROM politicians
      WHERE score_final IS NOT NULL
        AND COALESCE(score_calculation_version, '') <> $1
      LIMIT $2
    `,
    [DEFAULT_SCORE_CONFIG.version, Math.min(Math.max(limit, 1), 500)],
  );
  return result.rows;
}
