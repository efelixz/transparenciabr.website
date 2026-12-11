import { createClient } from "redis";
import {
  recordCacheHit,
  recordCacheMiss,
  recordCacheWrite,
  recordNamespaceBump,
} from "./cacheMetrics";

let redisClient: ReturnType<typeof createClient> | null = null;

export function isRedisEnabled() {
  return (process.env.REDIS_ENABLED || "false") === "true";
}

export function resolveRedisClientOptions(env: NodeJS.ProcessEnv = process.env) {
  const url = env.REDIS_TLS_URL || env.REDIS_URL || "redis://127.0.0.1:6379";
  if (url.startsWith("rediss://")) {
    return {
      url,
      socket: {
        tls: true as const,
        rejectUnauthorized: env.REDIS_TLS_REJECT_UNAUTHORIZED === "true",
      },
    };
  }
  return { url };
}

export async function getRedisClient() {
  if (!isRedisEnabled()) {
    return null;
  }

  if (redisClient) {
    return redisClient;
  }

  redisClient = createClient(resolveRedisClientOptions());

  redisClient.on("error", (error) => {
    console.error("[redis] erro no cliente:", error);
  });

  await redisClient.connect();
  return redisClient;
}

export async function pingRedis() {
  const client = await getRedisClient();
  if (!client) {
    return null;
  }
  return client.ping();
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
  if (!redisClient) {
    return;
  }

  await redisClient.quit();
  redisClient = null;
}
