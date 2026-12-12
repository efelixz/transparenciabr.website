import { MemoryStore, type Options, type Store } from "express-rate-limit";
import { getRedisClient, isRedisEnabled, isRedisRequired } from "./redis";

const INCREMENT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {hits, ttl}
`;

const DECREMENT_SCRIPT = `
local hits = redis.call('DECR', KEYS[1])
if hits <= 0 then
  redis.call('DEL', KEYS[1])
  return 0
end
return hits
`;

/**
 * Store compartilhado de rate limit. Com Redis habilitado, os contadores
 * vivem no Redis e valem para todas as instâncias. Sem Redis (dev local),
 * cai para memória do processo. Em produção, falha do Redis não vira
 * fallback silencioso: o erro sobe e a requisição é recusada.
 */
export class RedisRateLimitStore implements Store {
  localKeys = false;
  private windowMs = 60_000;
  private readonly fallback = new MemoryStore();

  constructor(private readonly keyPrefix: string) {}

  init(options: Options) {
    this.windowMs = options.windowMs;
    this.fallback.init(options);
  }

  private key(key: string) {
    return `ratelimit:${this.keyPrefix}:${key}`;
  }

  async increment(key: string) {
    if (!isRedisEnabled()) return this.fallback.increment(key);
    try {
      const redis = await getRedisClient();
      if (!redis) return this.fallback.increment(key);
      const result = (await redis.eval(INCREMENT_SCRIPT, {
        keys: [this.key(key)],
        arguments: [String(this.windowMs)],
      })) as [number, number];
      const totalHits = Number(result[0]);
      const ttlMs = Number(result[1]);
      return { totalHits, resetTime: new Date(Date.now() + Math.max(ttlMs, 0)) };
    } catch (error) {
      if (isRedisRequired()) throw error;
      console.error("[ratelimit] Redis indisponível, usando memória local (dev)");
      return this.fallback.increment(key);
    }
  }

  async decrement(key: string) {
    if (!isRedisEnabled()) return this.fallback.decrement(key);
    try {
      const redis = await getRedisClient();
      if (!redis) return this.fallback.decrement(key);
      await redis.eval(DECREMENT_SCRIPT, { keys: [this.key(key)], arguments: [] });
    } catch (error) {
      if (isRedisRequired()) throw error;
      return this.fallback.decrement(key);
    }
  }

  async resetKey(key: string) {
    if (!isRedisEnabled()) return this.fallback.resetKey(key);
    try {
      const redis = await getRedisClient();
      if (!redis) return this.fallback.resetKey(key);
      await redis.del(this.key(key));
    } catch (error) {
      if (isRedisRequired()) throw error;
      return this.fallback.resetKey(key);
    }
  }

  async resetAll() {
    return this.fallback.resetAll();
  }
}

export function createRateLimitStore(keyPrefix: string) {
  return new RedisRateLimitStore(keyPrefix);
}
