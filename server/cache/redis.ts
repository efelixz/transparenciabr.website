import { createClient } from "redis";
import {
  recordCacheHit,
  recordCacheMiss,
  recordCacheWrite,
  recordNamespaceBump,
} from "./cacheMetrics";

type RedisClient = ReturnType<typeof createClient>;

let redisClient: RedisClient | null = null;
let redisConnectPromise: Promise<RedisClient> | null = null;

export function isRedisEnabled(env: NodeJS.ProcessEnv = process.env) {
  return (env.REDIS_ENABLED || "false") === "true";
}

export function isRedisRequired(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV === "production";
}

function configuredRedisUrl(env: NodeJS.ProcessEnv) {
  return env.REDIS_TLS_URL || env.REDIS_URL || "";
}

/**
 * Valida a configuração do Redis sem expor URL, usuário ou senha.
 * Em produção o Redis é obrigatório: REDIS_ENABLED=true, URL explícita
 * redis:// ou rediss:// e autenticação (na URL ou em REDIS_PASSWORD).
 * Fora de produção, só valida a URL quando o Redis está habilitado.
 */
export function validateRedisConfig(env: NodeJS.ProcessEnv = process.env): string[] {
  const problems: string[] = [];
  const required = isRedisRequired(env);
  if (required && !isRedisEnabled(env)) problems.push("REDIS_ENABLED=true");
  if (!required && !isRedisEnabled(env)) return problems;

  const rawUrl = configuredRedisUrl(env);
  if (!rawUrl) {
    if (required) problems.push("REDIS_URL/REDIS_TLS_URL");
    return problems;
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    problems.push("REDIS_URL/REDIS_TLS_URL válida");
    return problems;
  }
  if (url.protocol !== "redis:" && url.protocol !== "rediss:") {
    problems.push("REDIS_URL/REDIS_TLS_URL com esquema redis:// ou rediss://");
  }
  if (!url.hostname) problems.push("REDIS_URL/REDIS_TLS_URL com host");
  if (url.port && (!/^\d+$/.test(url.port) || Number(url.port) < 1 || Number(url.port) > 65535)) {
    problems.push("REDIS_URL/REDIS_TLS_URL com porta válida");
  }
  const hasAuth = Boolean(url.password || env.REDIS_PASSWORD);
  if (required && !hasAuth && env.REDIS_ALLOW_NO_AUTH !== "true") {
    problems.push("autenticação do Redis (senha na URL ou REDIS_PASSWORD)");
  }
  return problems;
}

export function resolveRedisClientOptions(env: NodeJS.ProcessEnv = process.env) {
  const url = configuredRedisUrl(env) || "redis://127.0.0.1:6379";
  const parsed = new URL(url);
  const username = env.REDIS_USERNAME || (parsed.username ? decodeURIComponent(parsed.username) : undefined);
  const password = env.REDIS_PASSWORD || (parsed.password ? decodeURIComponent(parsed.password) : undefined);
  const auth = {
    ...(username ? { username } : {}),
    ...(password ? { password } : {}),
  };
  if (parsed.protocol === "rediss:") {
    return {
      url,
      ...auth,
      socket: {
        tls: true as const,
        // Seguro por padrão: só desliga a verificação do certificado com
        // REDIS_TLS_REJECT_UNAUTHORIZED=false explícito (autoassinado).
        rejectUnauthorized: env.REDIS_TLS_REJECT_UNAUTHORIZED !== "false",
        connectTimeout: 5_000,
      },
    };
  }
  return { url, ...auth, socket: { connectTimeout: 5_000 } };
}

export async function getRedisClient(): Promise<RedisClient | null> {
  if (!isRedisEnabled()) return null;
  if (redisClient?.isReady) return redisClient;
  if (redisConnectPromise) return redisConnectPromise;

  const problems = validateRedisConfig();
  if (problems.length > 0) {
    throw new Error(`Configuração inválida do Redis: ${problems.join(", ")}`);
  }

  const client = createClient(resolveRedisClientOptions());
  client.on("error", (error: Error & { code?: string }) => {
    // Nunca registrar a mensagem completa: ela pode conter host ou credencial.
    console.error("[redis] erro no cliente", { name: error?.name, code: error?.code });
  });
  redisClient = client;
  redisConnectPromise = (async () => {
    // O cliente Redis tenta reconectar para sempre: sem teto, connect()
    // nunca rejeita com o Redis fora do ar e o gate de startup trava em
    // vez de falhar fechado (processo vivo, porta nunca escuta). Teto
    // explícito: estourou, destrói o cliente e o erro sobe; a próxima
    // chamada tenta uma conexão nova.
    const connectTimeoutMs = Math.max(500, Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 5_000) || 5_000);
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        (async () => {
          await client.connect();
          await client.ping();
        })(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error("Redis connect timeout")), connectTimeoutMs);
        }),
      ]);
      return client;
    } catch (error) {
      if (redisClient === client) redisClient = null;
      try { client.destroy(); } catch { /* cliente já fechado */ }
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
      redisConnectPromise = null;
    }
  })();
  return redisConnectPromise;
}

export async function pingRedis(timeoutMs = 3_000) {
  const client = await getRedisClient();
  if (!client) return null;
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      client.ping(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("Redis ping timeout")), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export type RedisHealth = {
  required: boolean;
  enabled: boolean;
  status: "ok" | "unavailable" | "disabled";
};

export async function getRedisHealth(env: NodeJS.ProcessEnv = process.env): Promise<RedisHealth> {
  const required = isRedisRequired(env);
  const enabled = isRedisEnabled(env);
  if (!enabled) return { required, enabled, status: required ? "unavailable" : "disabled" };
  try {
    const pong = await pingRedis();
    return { required, enabled, status: pong === "PONG" ? "ok" : "unavailable" };
  } catch {
    return { required, enabled, status: "unavailable" };
  }
}

/**
 * Gate de startup: em produção, falha antes de escutar porta quando o Redis
 * não está configurado, autenticado e respondendo ao PING.
 */
export async function assertRedisReadyForProduction(env: NodeJS.ProcessEnv = process.env) {
  if (!isRedisRequired(env)) return;
  const problems = validateRedisConfig(env);
  if (problems.length > 0) {
    throw new Error(`Redis obrigatório em produção não configurado: ${problems.join(", ")}`);
  }
  try {
    const pong = await pingRedis();
    if (pong !== "PONG") throw new Error("resposta inesperada ao PING");
  } catch {
    throw new Error("Redis obrigatório em produção indisponível ou sem autenticação válida.");
  }
}

export async function getJsonCache<T>(key: string): Promise<T | null> {
  const client = await getRedisClient();
  if (!client) {
    return null;
  }

  const valueResult = await client.get(key);
  if (!valueResult) {
    recordCacheMiss(key);
    return null;
  }

  const value = String(valueResult);

  try {
    recordCacheHit(key);
    return JSON.parse(value) as T;
  } catch (_error) {
    await client.del(key);
    recordCacheMiss(key);
    return null;
  }
}

export async function setJsonCache(key: string, value: unknown, ttlSeconds: number) {
  const client = await getRedisClient();
  if (!client) {
    return;
  }

  await client.set(key, JSON.stringify(value), {
    EX: Math.max(1, Math.floor(ttlSeconds)),
  });
  recordCacheWrite(key);
}

export async function getCacheNamespaceVersion(namespace: string) {
  const client = await getRedisClient();
  if (!client) {
    return "1";
  }

  const key = `cache:ns:${namespace}:v`;
  const version = await client.get(key);
  if (version) {
    return String(version);
  }

  await client.set(key, "1");
  return "1";
}

export async function bumpCacheNamespaceVersion(namespace: string) {
  const client = await getRedisClient();
  if (!client) {
    return "1";
  }

  const key = `cache:ns:${namespace}:v`;
  const next = await client.incr(key);
  recordNamespaceBump(namespace);
  return String(next);
}

export async function deleteKeysByPatterns(patterns: string[]) {
  const client = await getRedisClient();
  if (!client || patterns.length === 0) {
    return 0;
  }

  const uniqueKeys = new Set<string>();

  for (const pattern of patterns) {
    for await (const key of client.scanIterator({ MATCH: pattern, COUNT: 100 })) {
      uniqueKeys.add(String(key));
    }
  }

  if (uniqueKeys.size === 0) {
    return 0;
  }

  return client.del([...uniqueKeys]);
}

export async function closeRedisClient() {
  const client = redisClient;
  redisClient = null;
  redisConnectPromise = null;
  if (!client) return;
  try {
    if (client.isOpen) await client.quit();
  } catch {
    try { client.destroy(); } catch { /* cliente já fechado */ }
  }
}
