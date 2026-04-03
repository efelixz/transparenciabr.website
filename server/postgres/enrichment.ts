import { getPgPool } from "./client";
import { bumpCacheNamespaceVersion } from "../cache/redis";

type MissingFieldRow = {
  politician_id: string;
  slug: string;
  field_key: string;
};

export async function listMissingRequiredFields(limit = 500) {
  const pool = getPgPool();
  const result = await pool.query<MissingFieldRow>(
    `
      SELECT
        p.id::text AS politician_id,
        p.slug,
        rf.field_key
      FROM politicians p
      CROSS JOIN politician_required_fields rf
      LEFT JOIN politician_field_values pfv
        ON pfv.politician_id = p.id
       AND pfv.field_key = rf.field_key
      WHERE rf.is_required = true
      GROUP BY p.id, p.slug, rf.field_key
      HAVING COUNT(pfv.id) = 0
      ORDER BY p.id ASC, rf.field_key ASC
      LIMIT $1
    `,
    [Math.max(1, limit)],
  );

  return result.rows;
}

export async function enqueueMissingRequiredFields(limit = 2000) {
  const pool = getPgPool();
  const result = await pool.query<{ inserted_count: string }>(
    `
      WITH missing AS (
        SELECT
          p.id AS politician_id,
          rf.field_key
        FROM politicians p
        CROSS JOIN politician_required_fields rf
        LEFT JOIN politician_field_values pfv
          ON pfv.politician_id = p.id
         AND pfv.field_key = rf.field_key
        WHERE rf.is_required = true
        GROUP BY p.id, rf.field_key
        HAVING COUNT(pfv.id) = 0
        ORDER BY p.id ASC, rf.field_key ASC
        LIMIT $1
      ),
      inserted AS (
        INSERT INTO enrichment_jobs (politician_id, field_key, job_type, priority, status)
        SELECT
          m.politician_id,
          m.field_key,
          'fill_missing',
          100,
          'queued'
        FROM missing m
        WHERE NOT EXISTS (
          SELECT 1
          FROM enrichment_jobs ej
          WHERE ej.politician_id = m.politician_id
            AND ej.field_key = m.field_key
            AND ej.job_type = 'fill_missing'
            AND ej.status IN ('queued', 'running')
        )
        RETURNING id
      )
      SELECT COUNT(*)::text AS inserted_count
      FROM inserted
    `,
    [Math.max(1, limit)],
  );

  return Number(result.rows[0]?.inserted_count || 0);
}

export async function refreshProfileCache() {
  const pool = getPgPool();

  try {
    await pool.query("REFRESH MATERIALIZED VIEW CONCURRENTLY politician_profile_cache");
    return "concurrently" as const;
  } catch (_error) {
    await pool.query("REFRESH MATERIALIZED VIEW politician_profile_cache");
    return "blocking" as const;
  }
}

type EnrichmentJob = {
  id: number;
  politician_id: number;
  field_key: string;
};

type PoliticianSnapshot = {
  id: number;
  slug: string;
  display_name: string | null;
  full_name: string | null;
  office_title: string | null;
  party_acronym: string | null;
  state: string | null;
  photo_url: string | null;
  resumo: string | null;
  score_confiabilidade: number | null;
  nivel_confiabilidade: string | null;
  social_profiles_json: Record<string, unknown> | null;
  latest_news_json: Array<unknown> | null;
  detail_json: Record<string, unknown> | null;
};

function resolveFieldValue(snapshot: PoliticianSnapshot, fieldKey: string) {
  const detail = snapshot.detail_json || {};

  switch (fieldKey) {
    case "display_name":
      return snapshot.display_name;
    case "full_name":
      return snapshot.full_name || snapshot.display_name;
    case "office_title":
      return snapshot.office_title;
    case "party_acronym":
      return snapshot.party_acronym;
    case "state":
      return snapshot.state;
    case "photo_url":
      return snapshot.photo_url;
    case "resumo":
      return snapshot.resumo;
    case "score_confiabilidade":
      return snapshot.score_confiabilidade;
    case "nivel_confiabilidade":
      return snapshot.nivel_confiabilidade;
    case "redes_sociais":
      return snapshot.social_profiles_json || detail["redesSociais"] || [];
    case "noticias_relevantes":
      return snapshot.latest_news_json || detail["ultimasNoticias"] || [];
    case "historico_processos":
      return detail["historicoProcessosEInvestigacoes"] || detail["processos"] || [];
    case "cargos_atuais":
      return detail["cargosPoliticos"] || [];
    case "patrimonio_declared":
      return detail["patrimonioDeclarado"] || [];
    case "fontes_principais":
      return detail["dossieMeta"]?.["fontesObrigatorias"] || [];
    default:
      return detail[fieldKey] ?? null;
  }
}

function hasUsableValue(value: unknown) {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === "string") {
    return value.trim().length > 0;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return true;
}

async function recomputeCompleteness(politicianId: number) {
  const pool = getPgPool();
  await pool.query(
    `
      WITH agg AS (
        SELECT
          p.id AS politician_id,
          ROUND(
            (
              COUNT(DISTINCT CASE WHEN pfv.id IS NOT NULL THEN rf.field_key END)::numeric /
              NULLIF(COUNT(DISTINCT rf.field_key), 0)
            ) * 100,
            2
          ) AS completeness
        FROM politicians p
        CROSS JOIN politician_required_fields rf
        LEFT JOIN politician_field_values pfv
          ON pfv.politician_id = p.id
         AND pfv.field_key = rf.field_key
        WHERE p.id = $1
          AND rf.is_required = true
        GROUP BY p.id
      )
      UPDATE politicians p
      SET
        completeness_percent = COALESCE(agg.completeness, 0),
        enrichment_status = CASE
          WHEN COALESCE(agg.completeness, 0) >= 100 THEN 'complete'
          WHEN COALESCE(agg.completeness, 0) > 0 THEN 'partial'
          ELSE 'pending'
        END,
        updated_at = now()
      FROM agg
      WHERE p.id = agg.politician_id
    `,
    [politicianId],
  );
}

async function invalidatePoliticianCaches() {
  await bumpCacheNamespaceVersion("politicians");
}

export async function processQueuedEnrichmentJobs(batchSize = 100) {
  const pool = getPgPool();
  const client = await pool.connect();

  const summary = {
    picked: 0,
    completed: 0,
    skipped: 0,
    failed: 0,
  };

  let jobs: EnrichmentJob[] = [];

  try {
    await client.query("BEGIN");

    const picked = await client.query<EnrichmentJob>(
      `
        SELECT id, politician_id, field_key
        FROM enrichment_jobs
        WHERE status = 'queued'
          AND job_type = 'fill_missing'
          AND run_after <= now()
        ORDER BY priority ASC, created_at ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED
      `,
      [Math.max(1, batchSize)],
    );

    jobs = picked.rows;
    summary.picked = jobs.length;

    if (jobs.length > 0) {
      await client.query(
        `
          UPDATE enrichment_jobs
          SET
            status = 'running',
            started_at = now(),
            attempts = attempts + 1
          WHERE id = ANY($1::int[])
        `,
        [jobs.map((job) => job.id)],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    client.release();
    throw error;
  }

  client.release();

  for (const job of jobs) {
    try {
      const politicianResult = await pool.query<PoliticianSnapshot>(
        `
          SELECT
            id,
            slug,
            display_name,
            full_name,
            office_title,
            party_acronym,
            state,
            photo_url,
            resumo,
            score_confiabilidade,
            nivel_confiabilidade,
            social_profiles_json,
            latest_news_json,
            detail_json
          FROM politicians
          WHERE id = $1
          LIMIT 1
        `,
        [job.politician_id],
      );

      const snapshot = politicianResult.rows[0];
      if (!snapshot) {
        await pool.query(
          `
            UPDATE enrichment_jobs
            SET status = 'failed', finished_at = now(), error_message = 'Politico nao encontrado'
            WHERE id = $1
          `,
          [job.id],
        );
        summary.failed += 1;
        continue;
      }

      const fieldValue = resolveFieldValue(snapshot, job.field_key);
      if (!hasUsableValue(fieldValue)) {
        await pool.query(
          `
            UPDATE enrichment_jobs
            SET status = 'skipped', finished_at = now(), error_message = 'Sem valor consolidado disponivel'
            WHERE id = $1
          `,
          [job.id],
        );
        summary.skipped += 1;
        continue;
      }

      await pool.query(
        `
          INSERT INTO politician_field_values (
            politician_id,
            field_key,
            field_value_json,
            source_name,
            source_url,
            source_type,
            source_priority,
            is_verified,
            confidence_score,
            collected_at,
            updated_at,
            value_hash
          )
          VALUES (
            $1,
            $2,
            $3::jsonb,
            'consolidated_profile',
            'internal://consolidated-profile',
            'official',
            100,
            false,
            0.6,
            now(),
            now(),
            md5($3::text)
          )
          ON CONFLICT (politician_id, field_key, source_url) DO UPDATE SET
            field_value_json = EXCLUDED.field_value_json,
            updated_at = now(),
            value_hash = EXCLUDED.value_hash
        `,
        [job.politician_id, job.field_key, JSON.stringify(fieldValue)],
      );

      await recomputeCompleteness(job.politician_id);

      await pool.query(
        `
          UPDATE enrichment_jobs
          SET status = 'done', finished_at = now(), error_message = null
          WHERE id = $1
        `,
        [job.id],
      );

      await invalidatePoliticianCaches();
      summary.completed += 1;
    } catch (error) {
      await pool.query(
        `
          UPDATE enrichment_jobs
          SET status = 'failed', finished_at = now(), error_message = $2
          WHERE id = $1
        `,
        [job.id, error instanceof Error ? error.message : "Falha no processamento"],
      );
      summary.failed += 1;
    }
  }

  return summary;
}
