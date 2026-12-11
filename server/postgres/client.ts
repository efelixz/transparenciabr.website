import { Pool, type PoolConfig } from "pg";

let pool: Pool | null = null;

function buildConnectionString(env: NodeJS.ProcessEnv = process.env) {
  if (env.DATABASE_URL) {
    return env.DATABASE_URL;
  }

  if (env.POSTGRES_URL) {
    return env.POSTGRES_URL;
  }

  const host = env.POSTGRES_HOST || "127.0.0.1";
  const port = env.POSTGRES_PORT || "5432";
  const user = env.POSTGRES_USER || "transbrasil";
  const password = env.POSTGRES_PASSWORD || "transbrasil";
  const database = env.POSTGRES_DB || "transbrasil";

  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
}

export function resolvePgConnectionConfig(env: NodeJS.ProcessEnv = process.env): PoolConfig {
  const connectionString = buildConnectionString(env);
  let ssl: PoolConfig["ssl"] = false;

  if (env.POSTGRES_SSL === "false") {
    ssl = false;
  } else if (env.POSTGRES_SSL === "true") {
    ssl = {
      rejectUnauthorized: env.POSTGRES_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  } else if (env.DATABASE_URL && (env.NODE_ENV === "production" || env.DATABASE_URL.includes("sslmode=require"))) {
    // Heroku Postgres usa certificados gerenciados; exige SSL e normalmente rejectUnauthorized=false.
    ssl = {
      rejectUnauthorized: env.POSTGRES_SSL_REJECT_UNAUTHORIZED === "true",
    };
  }

  return {
    connectionString,
    max: Number(env.POSTGRES_POOL_MAX || 10),
    idleTimeoutMillis: Number(env.POSTGRES_POOL_IDLE_MS || 30000),
    ssl,
  };
}

export function getPgPool() {
  if (pool) {
    return pool;
  }

  pool = new Pool(resolvePgConnectionConfig());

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
