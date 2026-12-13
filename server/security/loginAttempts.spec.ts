// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const store = new Map<string, { count: number; ttl: number }>();
  const state = { mode: "ok" as "ok" | "down" | "disabled" };
  const client = {
    get: vi.fn(async (key: string) => {
      const entry = store.get(key);
      return entry ? String(entry.count) : null;
    }),
    pTTL: vi.fn(async (key: string) => store.get(key)?.ttl ?? -2),
    del: vi.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
    set: vi.fn(async (key: string, _value: string, opts?: { NX?: boolean; PX?: number }) => {
      if (opts?.NX && store.has(key)) return null;
      store.set(key, { count: 1, ttl: opts?.PX ?? 0 });
      return "OK";
    }),
    eval: vi.fn(async (_script: string, opts: { keys: string[]; arguments: string[] }) => {
      const key = opts.keys[0];
      const entry = store.get(key) || { count: 0, ttl: Number(opts.arguments[0]) };
      entry.count += 1;
      entry.ttl = Number(opts.arguments[0]);
      store.set(key, entry);
      return [entry.count, entry.ttl];
    }),
  };
  return { store, state, client };
});

vi.mock("../cache/redis", () => ({
  getRedisClient: vi.fn(async () => {
    if (fake.state.mode === "disabled") return null;
    if (fake.state.mode === "down") throw new Error("redis://user:segredo@host:6379 recusou");
    return fake.client;
  }),
  isRedisRequired: (env: NodeJS.ProcessEnv = process.env) => env.NODE_ENV === "production",
}));

import {
  claimPasswordResetSlot,
  clearLoginFailures,
  LOGIN_ACCOUNT_FAILURE_LIMIT,
  LOGIN_FAILURE_LIMIT,
  LoginAttemptStoreUnavailableError,
  readLoginFailure,
  recordLoginFailure,
} from "./loginAttempts";

const prevNodeEnv = process.env.NODE_ENV;
afterEach(() => {
  fake.store.clear();
  fake.state.mode = "ok";
  if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = prevNodeEnv;
});

describe("loginAttempts with Redis", () => {
  it("counts atomically and blocks after the limit, shared by key", async () => {
    process.env.NODE_ENV = "production";
    let state;
    for (let i = 0; i < LOGIN_FAILURE_LIMIT; i++) state = await recordLoginFailure("203.0.113.9:a@b.com");
    expect(state?.count).toBe(LOGIN_FAILURE_LIMIT);
    expect(state!.blockedUntil).toBeGreaterThan(Date.now());
    const read = await readLoginFailure("203.0.113.9:a@b.com");
    expect(read?.count).toBe(LOGIN_FAILURE_LIMIT);
    expect(read!.blockedUntil).toBeGreaterThan(Date.now());
    await clearLoginFailures("203.0.113.9:a@b.com");
    expect(await readLoginFailure("203.0.113.9:a@b.com")).toBeUndefined();
  });

  it("fails closed in production when Redis is down or disabled", async () => {
    process.env.NODE_ENV = "production";
    fake.state.mode = "down";
    await expect(readLoginFailure("k")).rejects.toBeInstanceOf(LoginAttemptStoreUnavailableError);
    await expect(recordLoginFailure("k")).rejects.toBeInstanceOf(LoginAttemptStoreUnavailableError);
    fake.state.mode = "disabled";
    await expect(readLoginFailure("k")).rejects.toBeInstanceOf(LoginAttemptStoreUnavailableError);
  });

  it("falls back to local memory outside production", async () => {
    process.env.NODE_ENV = "development";
    fake.state.mode = "disabled";
    const state = await recordLoginFailure("dev-key");
    expect(state.count).toBe(1);
    expect((await readLoginFailure("dev-key"))?.count).toBe(1);
    await clearLoginFailures("dev-key");
    expect(await readLoginFailure("dev-key")).toBeUndefined();
  });
});

describe("limite por conta e cooldown de recuperação", () => {
  it("bloqueia pela conta somando IPs, com teto maior que o por IP", async () => {
    process.env.NODE_ENV = "production";
    let state;
    for (let i = 0; i < LOGIN_ACCOUNT_FAILURE_LIMIT; i++) {
      state = await recordLoginFailure("account:vitima@exemplo.org", LOGIN_ACCOUNT_FAILURE_LIMIT);
    }
    expect(state?.count).toBe(LOGIN_ACCOUNT_FAILURE_LIMIT);
    expect(state!.blockedUntil).toBeGreaterThan(Date.now());
    const read = await readLoginFailure("account:vitima@exemplo.org", LOGIN_ACCOUNT_FAILURE_LIMIT);
    expect(read!.blockedUntil).toBeGreaterThan(Date.now());
    // Abaixo do teto da conta não bloqueia, mesmo acima do teto por IP.
    await clearLoginFailures("account:vitima@exemplo.org");
    for (let i = 0; i < LOGIN_FAILURE_LIMIT + 2; i++) {
      state = await recordLoginFailure("account:vitima@exemplo.org", LOGIN_ACCOUNT_FAILURE_LIMIT);
    }
    expect(state!.blockedUntil).toBe(0);
  });

  it("só reserva um e-mail de recuperação por cooldown e endereço", async () => {
    process.env.NODE_ENV = "production";
    expect(await claimPasswordResetSlot("vitima@exemplo.org")).toBe(true);
    expect(await claimPasswordResetSlot("vitima@exemplo.org")).toBe(false);
    expect(await claimPasswordResetSlot("outra@exemplo.org")).toBe(true);
  });

  it("cooldown falha fechado em produção sem Redis", async () => {
    process.env.NODE_ENV = "production";
    fake.state.mode = "down";
    await expect(claimPasswordResetSlot("vitima@exemplo.org")).rejects.toBeInstanceOf(
      LoginAttemptStoreUnavailableError,
    );
  });
});
