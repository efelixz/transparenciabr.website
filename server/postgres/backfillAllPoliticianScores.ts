import "dotenv/config";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";
import { calculateProfileScoreWithAudit } from "../scoring/scoring-orchestrator";
import { buildProfileFieldsFromEvidenceSnapshot, loadEvidenceRowsForPoliticians, type PoliticianScoreRow } from "../scoring/profile-field-builder";
import { saveProfileScorePg } from "../scoring/scoring-persistence-postgres";

async function run() {
  const pool = getPgPool();
  const batchSize = Math.min(Math.max(Number(process.env.SCORE_BACKFILL_BATCH_SIZE || 500), 10), 2000);
  const startId = Number(process.env.SCORE_BACKFILL_START_ID || 0);
  const endId = Number(process.env.SCORE_BACKFILL_END_ID || 0);
  let processed = 0;
  let saved = 0;
  let failed = 0;

  try {
    while (true) {
      const params: unknown[] = [];
      const where: string[] = [
        `(score_final IS NULL OR score_confiabilidade IS NULL OR score_risco IS NULL OR nivel_confiabilidade IS NULL OR nivel_risco IS NULL)`,
      ];
      if (startId > 0) {
        params.push(startId);
        where.push(`id >= $${params.length}`);
      }
      if (endId > 0) {
        params.push(endId);
        where.push(`id <= $${params.length}`);
      }
      params.push(batchSize);
      const result = await pool.query<PoliticianScoreRow>(
        `
          SELECT *
          FROM politicians
          WHERE ${where.join(" AND ")}
          ORDER BY id ASC
          LIMIT $${params.length}
        `,
        params,
      );

      if (result.rows.length === 0) {
        break;
      }

      const politicians = result.rows;
      const evidenceByPolitician = await loadEvidenceRowsForPoliticians(
        politicians
          .map((politician) => Number(politician.id))
          .filter((id) => Number.isFinite(id)),
      );

      for (const politician of politicians) {
        processed += 1;
        try {
          const fields = buildProfileFieldsFromEvidenceSnapshot(
            politician,
            evidenceByPolitician.get(Number(politician.id)) ?? [],
          );
          const input = {
            politician_slug: politician.slug,
            fields,
          };
          const scoreResult = calculateProfileScoreWithAudit(input);
          const saveResult = await saveProfileScorePg(politician.slug, scoreResult.score_result, scoreResult);

          if (!saveResult.success) {
            failed += 1;
            console.error("[score-backfill] falha ao salvar", politician.slug, saveResult.error);
            continue;
          }

          saved += 1;
          if (processed % 250 === 0) {
            console.log("[score-backfill] progresso", { processed, saved, failed });
          }
        } catch (error) {
          failed += 1;
          console.error("[score-backfill] falha ao calcular", politician.slug, error);
        }
      }
    }

    await bumpCacheNamespaceVersion("politicians");
    console.log("[score-backfill] concluido", { processed, saved, failed });
  } catch (error) {
    console.error("[score-backfill] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
