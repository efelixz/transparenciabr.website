import { Pool, type PoolConfig } from "pg";

let pool: Pool | null = null;

function isManagedCloudPostgresUrl(connectionString: string): boolean {
  if (/sslmode=(require|verify-ca|verify-full|no-verify)/i.test(connectionString)) {
    return true;
  }
  try {
    const host = new URL(connectionString).hostname.toLowerCase();
    return (
      host.endsWith(".amazonaws.com") ||
      host.endsWith(".heroku.com") ||
      host.endsWith(".neon.tech") ||
      host.endsWith(".supabase.co") ||
      host.endsWith(".render.com")
    );
  } catch {
    return false;
  }
}

export function resolvePgConnectionConfig(env: NodeJS.ProcessEnv = process.env): PoolConfig {
  const connectionString = env.DATABASE_URL || env.POSTGRES_URL || undefined;
  let ssl: PoolConfig["ssl"] = false;

  if (env.POSTGRES_SSL === "false") {
    ssl = false;
  } else if (env.POSTGRES_SSL === "true") {
    ssl = {
      rejectUnauthorized: env.POSTGRES_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  } else if (connectionString && isManagedCloudPostgresUrl(connectionString)) {
    // Bancos gerenciados (Heroku/RDS/Neon/Supabase) ou URLs com sslmode=require usam SSL.
    // Em VPS/Coolify (rede interna Docker sem sslmode=require), mantém SSL desativado por padrão.
    // Verificação de certificado ligada por padrão; provedor com certificado
    // autoassinado exige POSTGRES_SSL_REJECT_UNAUTHORIZED=false explícito.
    ssl = {
      rejectUnauthorized: env.POSTGRES_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  }

  const common = {
    max: Number(env.POSTGRES_POOL_MAX || 10),
    idleTimeoutMillis: Number(env.POSTGRES_POOL_IDLE_MS || 30000),
    ssl,
  };

  if (connectionString) {
    return { connectionString, ...common };
  }

  // Sem URL: campos discretos, sem montar connection string com a senha
  // interpolada — senha com @, :, / ou # quebraria a URL ou mudaria o host,
  // o que empurra para senhas fracas só alfanuméricas.
  return {
    host: env.POSTGRES_HOST || "127.0.0.1",
    port: Number(env.POSTGRES_PORT || 5432),
    user: env.POSTGRES_USER || "transbrasil",
    password: env.POSTGRES_PASSWORD || "transbrasil",
    database: env.POSTGRES_DB || "transbrasil",
    ...common,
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
