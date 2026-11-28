import "dotenv/config";
import { getPgPool, closePgPool } from "./client";
import { hashCpf } from "../security/auth";

/** Migra CPFs legados em texto para cpf_hash e apaga o valor original. */
async function run() {
  if (!process.env.CPF_HASH_SECRET || process.env.CPF_HASH_SECRET === "change-this-to-a-long-random-secret") {
    throw new Error("Defina CPF_HASH_SECRET antes de migrar CPFs legados.");
  }
  const pool = getPgPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS cpf_hash TEXT");
    await client.query("CREATE UNIQUE INDEX IF NOT EXISTS users_cpf_hash_unique ON users(cpf_hash) WHERE cpf_hash IS NOT NULL");
    const { rows } = await client.query<{ id: string; cpf: string }>("SELECT id, cpf FROM users WHERE cpf IS NOT NULL AND cpf <> '' AND (cpf_hash IS NULL OR cpf_hash = '')");
    for (const row of rows) {
      await client.query("UPDATE users SET cpf_hash = $1, cpf = NULL, updated_at = now() WHERE id = $2", [hashCpf(row.cpf), row.id]);
    }
    await client.query("COMMIT");
    console.log(JSON.stringify({ migrated: rows.length }));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await closePgPool();
  }
}

run().catch((error) => {
  console.error("[cpf-migration] falha:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
