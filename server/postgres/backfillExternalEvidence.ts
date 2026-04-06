import "dotenv/config";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";
import { OfficialBrazilianSources, StructuredDataSources, type SourceAttempt } from "../dossier/dossier-sources";
import { resolveSourceGovernance } from "./sourceGovernance";

type PoliticianRow = {
  id: number;
  slug: string;
  display_name: string | null;
  full_name: string | null;
  office_title: string | null;
  current_status: string | null;
  updated_at: string | null;
  distinct_sources: string | number | null;
};

const MAX_BATCH_SIZE = 200;

function toNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function uniqueAttempts(attempts: SourceAttempt[]) {
  const seen = new Set<string>();
  return attempts.filter((attempt) => {
    const key = [
      attempt.field,
      attempt.source,
      attempt.sourceUrl ?? "",
      attempt.value ?? "",
    ].join("|");
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function fieldKeyFromAttempt(attempt: SourceAttempt) {
  switch (attempt.field) {
    case "nascimento_data":
      return "nascimento_data";
    case "naturalidade":
      return "naturalidade";
    case "email":
      return "email";
    case "site":
      return "website";
    case "ocupacao":
    case "occupation":
      return "historico_trabalho";
    default:
      return null;
  }
}

function sourcePriorityForTier(tier: string) {
  switch (tier) {
    case "A":
      return 10;
    case "B":
      return 20;
    case "C":
      return 30;
    case "D":
      return 40;
    default:
      return 50;
  }
}

async function enrichRow(row: PoliticianRow) {
  const label = row.full_name || row.display_name || "";
  if (!label.trim()) {
    return { savedValues: 0, savedAttempts: 0 };
  }

  const pool = getPgPool();
  const attempts = uniqueAttempts([
    ...(await StructuredDataSources.searchWikidata(label)),
    ...(await StructuredDataSources.searchWikipedia(label)),
    ...(await OfficialBrazilianSources.searchCamara(label, true)),
    ...(await OfficialBrazilianSources.searchSenado(label)),
  ]);

  let savedValues = 0;
  let savedAttempts = 0;

  for (const attempt of attempts) {
    const fieldKey = fieldKeyFromAttempt(attempt);
    const governance = await resolveSourceGovernance({
      source: attempt.source,
      sourceUrl: attempt.sourceUrl,
    });

    await pool.query(
      `
        INSERT INTO politician_field_attempts (
          politician_id,
          field_key,
          attempt_status,
          source_name,
          source_url,
          error_message,
          attempted_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)
      `,
      [
        row.id,
        fieldKey ?? attempt.field,
        attempt.found && attempt.value ? "success" : "failed",
        governance.sourceName,
        attempt.sourceUrl ?? null,
        attempt.error ?? null,
        attempt.timestamp,
      ],
    );
    savedAttempts += 1;

    if (!fieldKey || !attempt.found || !attempt.value) {
      continue;
    }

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
          $1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10,'none',$11,$12,$13::timestamptz,$14::timestamptz,md5($3::text)
        )
        ON CONFLICT (politician_id, field_key, source_url) DO UPDATE SET
          field_value_json = EXCLUDED.field_value_json,
          source_id = EXCLUDED.source_id,
          source_name = EXCLUDED.source_name,
          source_type = EXCLUDED.source_type,
          source_tier = EXCLUDED.source_tier,
          source_weight = EXCLUDED.source_weight,
          source_priority = EXCLUDED.source_priority,
          is_verified = EXCLUDED.is_verified,
          confidence_score = EXCLUDED.confidence_score,
          updated_at = EXCLUDED.updated_at,
          value_hash = EXCLUDED.value_hash
      `,
      [
        row.id,
        fieldKey,
        JSON.stringify(attempt.value),
        governance.sourceId,
        governance.sourceName,
        attempt.sourceUrl ?? governance.sourceUrl ?? null,
        governance.sourceType,
        governance.sourceTier,
        governance.reliabilityWeight,
        sourcePriorityForTier(governance.sourceTier),
        governance.sourceTier === "A" || governance.sourceTier === "B",
        Math.max(governance.reliabilityWeight, attempt.confidence),
        attempt.timestamp,
        attempt.timestamp,
      ],
    );
    savedValues += 1;
  }

  return { savedValues, savedAttempts };
}

async function run() {
  const pool = getPgPool();
  const batchSize = Math.min(Math.max(Number(process.env.EXTERNAL_EVIDENCE_BATCH_SIZE || 50), 5), MAX_BATCH_SIZE);
  const startId = Number(process.env.EXTERNAL_EVIDENCE_START_ID || 0);
  const endId = Number(process.env.EXTERNAL_EVIDENCE_END_ID || 0);
  const slugFilter = String(process.env.EXTERNAL_EVIDENCE_SLUGS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  let processed = 0;
  let savedValues = 0;
  let savedAttempts = 0;
  let failed = 0;

  try {
    const params: unknown[] = [];
    let whereClause = `
      WHERE COALESCE(src.distinct_sources, 0) < 3
    `;

    if (slugFilter.length > 0) {
      params.push(slugFilter);
      whereClause += ` AND p.slug = ANY($${params.length}::text[])`;
    }
    if (startId > 0) {
      params.push(startId);
      whereClause += ` AND p.id >= $${params.length}`;
    }
    if (endId > 0) {
      params.push(endId);
      whereClause += ` AND p.id <= $${params.length}`;
    }

    params.push(batchSize);

    const result = await pool.query<PoliticianRow>(
      `
        WITH src AS (
          SELECT
            politician_id,
            COUNT(DISTINCT COALESCE(source_name, source_url))::int AS distinct_sources
          FROM politician_field_values
          GROUP BY politician_id
        )
        SELECT
          p.id,
          p.slug,
          p.display_name,
          p.full_name,
          p.office_title,
          p.current_status,
          p.updated_at,
          COALESCE(src.distinct_sources, 0) AS distinct_sources
        FROM politicians p
        LEFT JOIN src
          ON src.politician_id = p.id
        ${whereClause}
        ORDER BY COALESCE(src.distinct_sources, 0) ASC, p.updated_at DESC NULLS LAST, p.id DESC
        LIMIT $${params.length}
      `,
      params,
    );

    for (const row of result.rows) {
      processed += 1;
      try {
        const saved = await enrichRow(row);
        savedValues += saved.savedValues;
        savedAttempts += saved.savedAttempts;
      } catch (error) {
        failed += 1;
        console.error("[external-evidence-backfill] falha", row.slug, error);
      }

      if (processed % 25 === 0) {
        console.log("[external-evidence-backfill] progresso", {
          processed,
          savedValues,
          savedAttempts,
          failed,
        });
      }
    }

    await bumpCacheNamespaceVersion("politicians");
    console.log("[external-evidence-backfill] concluido", {
      processed,
      savedValues,
      savedAttempts,
      failed,
    });
  } catch (error) {
    console.error("[external-evidence-backfill] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
