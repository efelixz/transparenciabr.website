// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { assertRedisReadyForProduction, resolveRedisClientOptions, validateRedisConfig } from "./redis";
import { RedisRateLimitStore } from "./redisRateLimitStore";

const fakeRedis = vi.hoisted(() => {
  const counters = new Map<string, { hits: number; ttl: number }>();
  return {
    counters,
    client: {
      eval: vi.fn(async (_script: string, opts: { keys: string[]; arguments: string[] }) => {
        const key = opts.keys[0];
        const current = counters.get(key) || { hits: 0, ttl: Number(opts.arguments[0]) };
        current.hits += 1;
        counters.set(key, current);
        return [current.hits, current.ttl];
      }),
      del: vi.fn(async (key: string) => (counters.delete(key) ? 1 : 0)),
    },
  };
});

vi.mock("./redis", async (importOriginal) => {
  const original = await importOriginal<typeof import("./redis")>();
  return { ...original, getRedisClient: vi.fn(async () => fakeRedis.client) };
});

describe("validateRedisConfig", () => {
  it("requires Redis enabled with explicit authenticated URL in production", () => {
    expect(validateRedisConfig({ NODE_ENV: "production" })).toContain("REDIS_ENABLED=true");
    expect(validateRedisConfig({ NODE_ENV: "production", REDIS_ENABLED: "true" })).toContain("REDIS_URL/REDIS_TLS_URL");
    expect(validateRedisConfig({ NODE_ENV: "production", REDIS_ENABLED: "true", REDIS_URL: "redis://redis:6379" }))
      .toContain("autenticação do Redis (senha na URL ou REDIS_PASSWORD)");
    expect(validateRedisConfig({ NODE_ENV: "production", REDIS_ENABLED: "true", REDIS_URL: "http://redis:6379", REDIS_PASSWORD: "x" }))
      .toContain("REDIS_URL/REDIS_TLS_URL com esquema redis:// ou rediss://");
    expect(validateRedisConfig({ NODE_ENV: "production", REDIS_ENABLED: "true", REDIS_URL: "redis://redis:6379", REDIS_PASSWORD: "segredo" }))
      .toEqual([]);
    expect(validateRedisConfig({ NODE_ENV: "production", REDIS_ENABLED: "true", REDIS_TLS_URL: "rediss://:segredo@redis.example.com:6380" }))
      .toEqual([]);
  });

  it("does not require Redis outside production", () => {
    expect(validateRedisConfig({ NODE_ENV: "development" })).toEqual([]);
    expect(validateRedisConfig({ NODE_ENV: "test", REDIS_ENABLED: "false" })).toEqual([]);
  });

  it("never echoes credentials in problem messages", () => {
    const problems = validateRedisConfig({
      NODE_ENV: "production", REDIS_ENABLED: "true", REDIS_URL: "redis://user:senha-secreta@",
    });
    expect(problems.join(" ")).not.toContain("senha-secreta");
  });
});

describe("resolveRedisClientOptions", () => {
  it("injects REDIS_PASSWORD when the URL has no password", () => {
    const options = resolveRedisClientOptions({ REDIS_URL: "redis://redis:6379", REDIS_PASSWORD: "segredo" });
    expect(options).toMatchObject({ url: "redis://redis:6379", password: "segredo" });
  });
});

describe("assertRedisReadyForProduction", () => {
  it("rejects production startup without Redis configured", async () => {
    await expect(assertRedisReadyForProduction({ NODE_ENV: "production" })).rejects.toThrow(/Redis obrigatório/);
  });

  it("is a no-op outside production", async () => {
    await expect(assertRedisReadyForProduction({ NODE_ENV: "development" })).resolves.toBeUndefined();
  });
});

describe("RedisRateLimitStore", () => {
  it("shares counters through Redis across store instances", async () => {
    const prevEnabled = process.env.REDIS_ENABLED;
    process.env.REDIS_ENABLED = "true";
    try {
      fakeRedis.counters.clear();
      const a = new RedisRateLimitStore("test");
      const b = new RedisRateLimitStore("test");
      a.init({ windowMs: 60_000 } as any);
      b.init({ windowMs: 60_000 } as any);
      expect((await a.increment("203.0.113.1")).totalHits).toBe(1);
      const second = await b.increment("203.0.113.1");
      expect(second.totalHits).toBe(2);
      expect(second.resetTime).toBeInstanceOf(Date);
      await a.resetKey("203.0.113.1");
      expect((await b.increment("203.0.113.1")).totalHits).toBe(1);
    } finally {
      if (prevEnabled === undefined) delete process.env.REDIS_ENABLED;
      else process.env.REDIS_ENABLED = prevEnabled;
    }
  });
});
