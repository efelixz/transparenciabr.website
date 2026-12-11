import "dotenv/config";
import type { PoliticianProfileDetail } from "@shared/api";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";
import { buildCoreFieldConsolidationFromRows } from "./coreFieldConsolidation";
import { getRelatedPoliticianSourcesById } from "./relatedPoliticianSources";

type BackfillPoliticianRow = {
  id: number;
  slug: string;
  source: string | null;
  external_id: string | null;
  source_house: string | null;
  display_name: string | null;
  full_name: string | null;
  office_title: string | null;
  party_acronym: string | null;
  party_name: string | null;
  state: string | null;
  region: string | null;
  electoral_state: string | null;
  photo_url: string | null;
  email: string | null;
  website: string | null;
  current_status: string | null;
  source_url: string | null;
  score_risco: string | number | null;
  nivel_risco: string | null;
  ideologia: string | null;
  resumo: string | null;
  social_profiles_json: unknown;
  latest_news_json: unknown;
  detail_json: Partial<PoliticianProfileDetail> | null;
  updated_at: string | null;
};

const CORE_FIELDS = [
  "display_name",
  "full_name",
  "office_title",
  "party_acronym",
  "state",
  "photo_url",
  "resumo",
  "ideologia",
  "historico",
  "cargos_politicos",
  "filiacao",
  "desempenho_eleitoral",
  "historico_processos",
  "historico_processos_investigacoes",
  "patrimonio_declared",
  "redes_sociais",
  "noticias_relevantes",
  "fontes_estruturadas",
  "fontes_principais",
  "cargos_atuais",
  "score_confiabilidade",
  "score_confiabilidade_publico",
  "nivel_confiabilidade",
  "idade",
  "naturalidade",
  "analise_noticias_escandalos",
  "ultimas_10_noticias",
  "processos",
  "doacoes_recebidas",
  "empresas_ligadas",
  "familiares_ligados",
  "contratos_publicos",
  "licitacoes",
  "historico_trabalho",
  "uso_verba_publica",
  "votacoes_comportamento",
  "movimentacoes_financeiras_suspeitas",
  "privilegios_regalias",
];

async function run() {
  const pool = getPgPool();
  const batchSize = Math.min(Math.max(Number(process.env.CORE_FIELD_BACKFILL_BATCH_SIZE || 250), 25), 1000);
  const startId = Number(process.env.CORE_FIELD_BACKFILL_START_ID || 0);
  const endId = Number(process.env.CORE_FIELD_BACKFILL_END_ID || 0);
  const forceRefresh = String(process.env.CORE_FIELD_FORCE_REFRESH || "").toLowerCase() === "true";
  const fieldFilter = String(process.env.CORE_FIELD_ONLY || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const targetFields = fieldFilter.length > 0 ? CORE_FIELDS.filter((field) => fieldFilter.includes(field)) : CORE_FIELDS;
  const slugFilter = String(process.env.CORE_FIELD_BACKFILL_SLUGS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  let forceCursorId = 0;
  let processed = 0;
  let savedValues = 0;
  let savedAttempts = 0;
  let failed = 0;

  try {
    while (true) {
      const params: unknown[] = [];
      let slugCondition = "";
      if (slugFilter.length > 0) {
        params.push(slugFilter);
        slugCondition = `WHERE p.slug = ANY($${params.length}::text[])`;
      }
      if (startId > 0) {
        params.push(startId);
        slugCondition = slugCondition
          ? `${slugCondition} AND p.id >= $${params.length}`
          : `WHERE p.id >= $${params.length}`;
      }
      if (endId > 0) {
        params.push(endId);
        slugCondition = slugCondition
          ? `${slugCondition} AND p.id <= $${params.length}`
          : `WHERE p.id <= $${params.length}`;
      }
      if (forceRefresh && forceCursorId > 0) {
        params.push(forceCursorId);
        slugCondition = slugCondition
          ? `${slugCondition} AND p.id > $${params.length}`
          : `WHERE p.id > $${params.length}`;
      }
      params.push(batchSize);

      const limitParam = params.length;

      const result = await pool.query<BackfillPoliticianRow>(
        forceRefresh
          ? `
              SELECT
                p.id,
                p.slug,
                p.source,
                p.external_id,
                p.source_house,
                p.display_name,
                p.full_name,
                p.office_title,
                p.party_acronym,
                p.party_name,
                p.state,
                p.region,
                p.electoral_state,
                p.photo_url,
                p.email,
                p.website,
                p.current_status,
                p.source_url,
                p.score_risco,
                p.nivel_risco,
                p.ideologia,
                p.resumo,
                p.social_profiles_json,
                p.latest_news_json,
                p.detail_json,
                p.updated_at
              FROM politicians p
              ${slugCondition}
              ORDER BY p.id ASC
              LIMIT $${limitParam}
            `
          : `
              WITH prioritized AS (
                SELECT
                  p.id,
                  COUNT(DISTINCT pfv.source_name)::int AS source_count
                FROM politicians p
                LEFT JOIN politician_field_values pfv
                  ON pfv.politician_id = p.id
                 AND pfv.field_key IN ('full_name', 'office_title', 'party_acronym', 'state')
                ${slugCondition}
                GROUP BY p.id
                HAVING COUNT(DISTINCT pfv.source_name) < 2
              )
              SELECT
                p.id,
                p.slug,
                p.source,
                p.external_id,
                p.source_house,
                p.display_name,
                p.full_name,
                p.office_title,
                p.party_acronym,
                p.party_name,
                p.state,
                p.region,
                p.electoral_state,
                p.photo_url,
                p.email,
                p.website,
                p.current_status,
                p.source_url,
                p.score_risco,
                p.nivel_risco,
                p.ideologia,
                p.resumo,
                p.social_profiles_json,
                p.latest_news_json,
                p.detail_json,
                p.updated_at
              FROM politicians p
              JOIN prioritized pr
                ON pr.id = p.id
              ORDER BY pr.source_count ASC, p.updated_at DESC NULLS LAST, p.id DESC
              LIMIT $${limitParam}
            `,
        params,
      );

      if (result.rows.length === 0) {
        break;
      }

      if (forceRefresh) {
        forceCursorId = result.rows[result.rows.length - 1]?.id ?? forceCursorId;
      }

      for (const row of result.rows) {
        processed += 1;

        try {
          const relatedRows = await getRelatedPoliticianSourcesById(row.id);
          const consolidation = await buildCoreFieldConsolidationFromRows(
            relatedRows.length > 0 ? relatedRows : [row],
            targetFields,
          );

          for (const field of consolidation.fieldValues) {
            await pool.query(
              `
                INSERT INTO politician_field_values (
                  politician_id,
                  field_key,
                  field_value_json,
                  source_id,
                  source_name,
                  source_url,
                  source_type,
                  source_tier,
                  source_weight,
                  source_priority,
                  conflict_status,
                  is_verified,
                  confidence_score,
                  collected_at,
                  updated_at,
                  value_hash
                )
                VALUES (
                  $1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now(),now(),md5($3::text)
                )
                ON CONFLICT (politician_id, field_key, source_url) DO UPDATE SET
                  field_value_json = EXCLUDED.field_value_json,
                  source_id = EXCLUDED.source_id,
                  source_name = EXCLUDED.source_name,
                  source_type = EXCLUDED.source_type,
                  source_tier = EXCLUDED.source_tier,
                  source_weight = EXCLUDED.source_weight,
                  source_priority = EXCLUDED.source_priority,
                  conflict_status = EXCLUDED.conflict_status,
                  is_verified = EXCLUDED.is_verified,
                  confidence_score = EXCLUDED.confidence_score,
                  updated_at = now(),
                  value_hash = EXCLUDED.value_hash
              `,
              [
                row.id,
                field.fieldKey,
                JSON.stringify(field.fieldValue),
                field.sourceId,
                field.sourceName,
                field.sourceUrl,
                field.sourceType,
                field.sourceTier,
                field.sourceWeight,
                field.sourcePriority,
                field.conflictStatus,
                field.isVerified,
                field.confidenceScore,
              ],
            );
            savedValues += 1;
          }

          for (const attempt of consolidation.attempts) {
            if (attempt.attemptStatus === "skipped") {
              continue;
            }

            await pool.query(
              `
                INSERT INTO politician_field_attempts (
                  politician_id,
                  field_key,
                  attempt_status,
                  source_name,
                  source_url,
                  error_message
                )
                VALUES ($1,$2,$3,$4,$5,$6)
              `,
              [row.id, attempt.fieldKey, attempt.attemptStatus, attempt.sourceName, attempt.sourceUrl, attempt.errorMessage],
            );
            savedAttempts += 1;
          }
        } catch (error) {
          failed += 1;
          console.error("[core-field-backfill] falha", row.slug, error);
        }

        if (processed % 100 === 0) {
          console.log("[core-field-backfill] progresso", { processed, savedValues, savedAttempts, failed });
        }
      }
    }

    await bumpCacheNamespaceVersion("politicians");
    console.log("[core-field-backfill] concluido", { processed, savedValues, savedAttempts, failed });
  } catch (error) {
    console.error("[core-field-backfill] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
