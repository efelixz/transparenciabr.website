import "dotenv/config";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";

function buildWhereForBatch(startId: number, endId: number) {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (startId > 0) {
    params.push(startId);
    clauses.push(`p.id >= $${params.length}`);
  }
  if (endId > 0) {
    params.push(endId);
    clauses.push(`p.id <= $${params.length}`);
  }

  return {
    where: clauses.length > 0 ? `AND ${clauses.join(" AND ")}` : "",
    params,
  };
}

async function run() {
  const pool = getPgPool();
  const startId = Number(process.env.CLEANUP_BATCH_START_ID || 0);
  const endId = Number(process.env.CLEANUP_BATCH_END_ID || 0);
  const { where, params } = buildWhereForBatch(startId, endId);

  try {
    const result = await pool.query<{ deleted_count: string }>(
      `
        WITH doomed AS (
          SELECT pfv.id
          FROM politician_field_values pfv
          JOIN politicians p
            ON p.id = pfv.politician_id
          WHERE (
            pfv.field_value_json::text ILIKE '%Nao informado na base integrada%'
            OR pfv.field_value_json::text ILIKE '%Nao informada na base integrada%'
            OR pfv.field_value_json::text ILIKE '%Nao divulgado em base publica integrada%'
            OR pfv.field_value_json::text ILIKE '%"value":"pendente"%'
            OR pfv.field_value_json::text ILIKE '%"value": "pendente"%'
          )
          ${where}
        ),
        deleted AS (
          DELETE FROM politician_field_values
          WHERE id IN (SELECT id FROM doomed)
          RETURNING id
        )
        SELECT COUNT(*)::text AS deleted_count
        FROM deleted
      `,
      params,
    );

    await bumpCacheNamespaceVersion("politicians");
    console.log(
      "[cleanup-placeholder-field-values] concluido",
      {
        startId,
        endId,
        deleted: Number(result.rows[0]?.deleted_count || 0),
      },
    );
  } catch (error) {
    console.error("[cleanup-placeholder-field-values] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
