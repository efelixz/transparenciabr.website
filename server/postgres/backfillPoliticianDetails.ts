import "dotenv/config";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";
import {
  inferPoliticianIdeologyLabel,
  synthesizePoliticianDetail,
  type PoliticianDetailSynthesisRow,
} from "./politicianDetailSynthesis";

type BackfillRow = PoliticianDetailSynthesisRow & {
  id: number;
  completeness_percent: string | number | null;
};

function computeProfileStatus(detail: ReturnType<typeof synthesizePoliticianDetail>, scoreRisco: unknown) {
  const completeness = detail.dossieMeta?.completudePercentual ?? 0;
  const fontes = detail.camposEstruturados?.length ?? 0;
  const hasCore =
    Boolean(detail.sumarioIA) &&
    Boolean(detail.historico?.itens?.length) &&
    Boolean(detail.cargosPoliticos?.itens?.length) &&
    Boolean(detail.filiacao?.itens?.length);
  const hasScore = Number(scoreRisco) > 0;

  if (completeness >= 95 && hasScore && fontes >= 8) {
    return "ready_full";
  }

  if (completeness >= 70 && hasScore && hasCore && fontes >= 2) {
    return "ready_core";
  }

  if (completeness > 0 || fontes > 0 || hasCore) {
    return "partial";
  }

  return "pending";
}

async function run() {
  const pool = getPgPool();
  const batchSize = Math.min(Math.max(Number(process.env.DETAIL_BACKFILL_BATCH_SIZE || 500), 50), 2000);
  let processed = 0;
  let saved = 0;
  let failed = 0;

  try {
    while (true) {
      const result = await pool.query<BackfillRow>(
        `
          SELECT
            id,
            slug,
            source,
            external_id,
            source_house,
            display_name,
            full_name,
            office_title,
            party_acronym,
            party_name,
            state,
            region,
            electoral_state,
            email,
            website,
            current_status,
            source_url,
            score_risco,
            nivel_risco,
            ideologia,
            resumo,
            social_profiles_json,
            latest_news_json,
            detail_json,
            completeness_percent,
            updated_at
          FROM politicians
          WHERE detail_json IS NULL
             OR detail_json = '{}'::jsonb
             OR profile_status IS NULL
             OR profile_status = 'pending'
          ORDER BY id ASC
          LIMIT $1
        `,
        [batchSize],
      );

      if (result.rows.length === 0) {
        break;
      }

      for (const row of result.rows) {
        processed += 1;

        try {
          const detail = synthesizePoliticianDetail(row);
          const completeness = detail.dossieMeta?.completudePercentual ?? 0;
          const profileStatus = computeProfileStatus(detail, row.score_risco);
          const inferredIdeology = inferPoliticianIdeologyLabel({
            ideologia: row.ideologia ?? null,
            party_acronym: row.party_acronym ?? null,
          });

          await pool.query(
            `
              UPDATE politicians
              SET
                detail_json = $2::jsonb,
                completeness_percent = $3,
                enrichment_status = $4,
                profile_status = $5,
                ideologia = COALESCE(ideologia, NULLIF($6, 'indefinida'))
              WHERE id = $1
            `,
            [
              row.id,
              JSON.stringify(detail),
              completeness,
              completeness >= 100 ? "complete" : completeness > 0 ? "partial" : "pending",
              profileStatus,
              inferredIdeology,
            ],
          );

          saved += 1;
          if (processed % 250 === 0) {
            console.log("[detail-backfill] progresso", { processed, saved, failed });
          }
        } catch (error) {
          failed += 1;
          console.error("[detail-backfill] falha", row.slug, error);
        }
      }
    }

    await bumpCacheNamespaceVersion("politicians");
    console.log("[detail-backfill] concluido", { processed, saved, failed });
  } catch (error) {
    console.error("[detail-backfill] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
