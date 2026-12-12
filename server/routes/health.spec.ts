// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

function response() {
  return { statusCode: 200, body: null as any, status(code: number) { this.statusCode = code; return this; }, json(payload: any) { this.body = payload; return this; } };
}

async function loadHealth(databaseOk: boolean, redis: { required: boolean; enabled: boolean; status: string }) {
  vi.resetModules();
  vi.doMock("../postgres/client", () => ({
    getPgPool: () => ({
      query: databaseOk
        ? vi.fn().mockResolvedValue({ rows: [{ "?column?": 1 }] })
        : vi.fn().mockRejectedValue(new Error("secret connection")),
    }),
  }));
  vi.doMock("../cache/redis", () => ({ getRedisHealth: vi.fn().mockResolvedValue(redis) }));
  const { getHealth } = await import("./health");
  return getHealth;
}

afterEach(() => vi.resetModules());

describe("health endpoint", () => {
  it("returns degraded without leaking database errors", async () => {
    const getHealth = await loadHealth(false, { required: false, enabled: false, status: "disabled" });
    const res = response();
    await getHealth({} as any, res as any, vi.fn());
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ status: "degraded", application: "ok", database: "unavailable", redis: "disabled" });
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });

  it("returns degraded when required Redis is unavailable in production", async () => {
    const getHealth = await loadHealth(true, { required: true, enabled: true, status: "unavailable" });
    const res = response();
    await getHealth({} as any, res as any, vi.fn());
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ status: "degraded", database: "ok", redis: "unavailable", redisRequired: true });
  });

  it("returns ok when database and Redis are available", async () => {
    const getHealth = await loadHealth(true, { required: true, enabled: true, status: "ok" });
    const res = response();
    await getHealth({} as any, res as any, vi.fn());
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ status: "ok", database: "ok", redis: "ok", redisRequired: true });
  });

  it("returns ok in development with Redis disabled", async () => {
    const getHealth = await loadHealth(true, { required: false, enabled: false, status: "disabled" });
    const res = response();
    await getHealth({} as any, res as any, vi.fn());
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ status: "ok", redis: "disabled", redisRequired: false });
  });
});
