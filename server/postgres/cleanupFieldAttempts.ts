import "dotenv/config";
import { closePgPool, getPgPool } from "./client";

async function run() {
  const pool = getPgPool();
  const startId = Number(process.env.CLEANUP_ATTEMPTS_START_ID || 0);
  const endId = Number(process.env.CLEANUP_ATTEMPTS_END_ID || 0);

  const params: unknown[] = [];
  const predicates = [
    `(attempt_status IN ('failed', 'skipped'))`,
  ];

  if (startId > 0) {
    params.push(startId);
    predicates.push(`politician_id >= $${params.length}`);
  }
  if (endId > 0) {
    params.push(endId);
    predicates.push(`politician_id <= $${params.length}`);
  }

  try {
    const result = await pool.query<{ deleted_count: string }>(
      `
        WITH deleted AS (
          DELETE FROM politician_field_attempts
          WHERE ${predicates.join(" AND ")}
          RETURNING id
        )
        SELECT COUNT(*)::text AS deleted_count
        FROM deleted
      `,
      params,
    );

    console.log("[cleanup-field-attempts] concluido", {
      startId,
      endId,
      deleted: Number(result.rows[0]?.deleted_count || 0),
    });
  } catch (error) {
    console.error("[cleanup-field-attempts] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

void run();
