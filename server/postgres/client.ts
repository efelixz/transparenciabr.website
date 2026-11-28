import { Pool } from "pg";

let pool: Pool | null = null;

function buildConnectionString() {
  if (process.env.POSTGRES_URL) {
    return process.env.POSTGRES_URL;
  }

  const host = process.env.POSTGRES_HOST || "127.0.0.1";
  const port = process.env.POSTGRES_PORT || "5432";
  const user = process.env.POSTGRES_USER || "transbrasil";
  const password = process.env.POSTGRES_PASSWORD || "transbrasil";
  const database = process.env.POSTGRES_DB || "transbrasil";

  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
}

export function getPgPool() {
  if (pool) {
    return pool;
  }

  pool = new Pool({
    connectionString: buildConnectionString(),
    max: Number(process.env.POSTGRES_POOL_MAX || 20),
    idleTimeoutMillis: Number(process.env.POSTGRES_POOL_IDLE_MS || 30000),
    ssl:
      process.env.POSTGRES_SSL === "true"
        ? {
            rejectUnauthorized: process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED !== "false",
          }
        : false,
  });

  pool.on("error", (error) => {
    console.error("[postgres] erro no pool:", error);
  });

  return pool;
}

export async function pingPostgres() {
  const instance = getPgPool();
  const result = await instance.query("select now() as now");
  return result.rows[0]?.now ?? null;
}

export async function closePgPool() {
  if (!pool) {
    return;
  }
  await pool.end();
  pool = null;
}
