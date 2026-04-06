import "dotenv/config";
import { closePgPool, getPgPool } from "./client";

type BatchConfig = {
  batchSize: number;
  batchNumber: number;
};

function readConfig(): BatchConfig {
  const batchSize = Math.min(Math.max(Number(process.env.AUDIT_BATCH_SIZE || 10000), 1000), 20000);
  const batchNumber = Math.max(Number(process.env.AUDIT_BATCH_NUMBER || 1), 1);
  return {
    batchSize,
    batchNumber,
  };
}

async function run() {
  const pool = getPgPool();
  const { batchSize, batchNumber } = readConfig();
  const offset = (batchNumber - 1) * batchSize;

  try {
    const batchResult = await pool.query<{
      id: number;
      slug: string;
      source: string | null;
      source_house: string | null;
    }>(
      `
        SELECT id, slug, source, source_house
        FROM politicians
        ORDER BY id ASC
        OFFSET $1
        LIMIT $2
      `,
      [offset, batchSize],
    );

    const batch = batchResult.rows;
    const ids = batch.map((row) => row.id);

    if (ids.length === 0) {
      console.log(
        JSON.stringify(
          {
            batchNumber,
            batchSize,
            offset,
            totalInBatch: 0,
            message: "Nenhum politico encontrado neste lote.",
          },
          null,
          2,
        ),
      );
      return;
    }

    const overview = await pool.query(
      `
        WITH batch AS (
          SELECT id, slug, source, source_house
          FROM politicians
          WHERE id = ANY($1::int[])
        ),
        source_counts AS (
          SELECT
            b.id,
            COUNT(DISTINCT COALESCE(pfv.source_name, pfv.source_url))::int AS distinct_sources
          FROM batch b
          LEFT JOIN politician_field_values pfv
            ON pfv.politician_id = b.id
          GROUP BY b.id
        )
        SELECT
          COUNT(*)::int AS total_in_batch,
          COUNT(*) FILTER (WHERE COALESCE(sc.distinct_sources, 0) = 0)::int AS sem_fontes,
          COUNT(*) FILTER (WHERE COALESCE(sc.distinct_sources, 0) = 1)::int AS uma_fonte,
          COUNT(*) FILTER (WHERE COALESCE(sc.distinct_sources, 0) = 2)::int AS duas_fontes,
          COUNT(*) FILTER (WHERE COALESCE(sc.distinct_sources, 0) >= 3)::int AS tres_ou_mais_fontes
        FROM batch b
        LEFT JOIN source_counts sc
          ON sc.id = b.id
      `,
      [ids],
    );

    const sourceMix = await pool.query(
      `
        SELECT
          COALESCE(source, 'desconhecida') AS source,
          COALESCE(source_house, 'desconhecida') AS source_house,
          COUNT(*)::int AS total
        FROM politicians
        WHERE id = ANY($1::int[])
        GROUP BY source, source_house
        ORDER BY total DESC, source ASC
      `,
      [ids],
    );

    const missingFields = await pool.query(
      `
        WITH batch AS (
          SELECT id, slug
          FROM politicians
          WHERE id = ANY($1::int[])
        ),
        missing AS (
          SELECT
            rf.field_key,
            b.slug
          FROM batch b
          CROSS JOIN politician_required_fields rf
          LEFT JOIN politician_field_values pfv
            ON pfv.politician_id = b.id
           AND pfv.field_key = rf.field_key
          WHERE rf.is_required = true
          GROUP BY rf.field_key, b.slug
          HAVING COUNT(pfv.id) = 0
        )
        SELECT
          field_key,
          COUNT(*)::int AS missing_count,
          ARRAY(
            SELECT slug
            FROM missing m2
            WHERE m2.field_key = missing.field_key
            ORDER BY slug ASC
            LIMIT 5
          ) AS sample_slugs
        FROM missing
        GROUP BY field_key
        ORDER BY missing_count DESC, field_key ASC
        LIMIT 25
      `,
      [ids],
    );

    const placeholderValues = await pool.query(
      `
        SELECT
          field_key,
          COUNT(*)::int AS placeholder_count,
          MIN(field_value_json::text) AS sample_value
        FROM politician_field_values
        WHERE politician_id = ANY($1::int[])
          AND (
            field_value_json::text ILIKE '%Nao informado na base integrada%'
            OR field_value_json::text ILIKE '%Nao informada na base integrada%'
            OR field_value_json::text ILIKE '%pendente%'
          )
        GROUP BY field_key
        ORDER BY placeholder_count DESC, field_key ASC
        LIMIT 25
      `,
      [ids],
    );

    const failures = await pool.query(
      `
        SELECT
          COALESCE(source_name, 'fonte_nao_identificada') AS source_name,
          COALESCE(error_message, 'sem_mensagem') AS error_message,
          COUNT(*)::int AS total
        FROM politician_field_attempts
        WHERE politician_id = ANY($1::int[])
          AND attempt_status IN ('failed', 'skipped')
        GROUP BY source_name, error_message
        ORDER BY total DESC, source_name ASC
        LIMIT 25
      `,
      [ids],
    );

    console.log(
      JSON.stringify(
        {
          batchNumber,
          batchSize,
          offset,
          firstId: batch[0]?.id ?? null,
          lastId: batch[batch.length - 1]?.id ?? null,
          overview: overview.rows[0] ?? null,
          sourceMix: sourceMix.rows,
          missingFields: missingFields.rows,
          placeholderValues: placeholderValues.rows,
          failures: failures.rows,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    console.error("[audit-batch] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

void run();
