import { describe, expect, it, vi } from "vitest";
import { getHealth } from "./health";

function response() {
  return { statusCode: 200, body: null as any, status(code: number) { this.statusCode = code; return this; }, json(payload: any) { this.body = payload; return this; } };
}

describe("health endpoint", () => {
  it("returns degraded without leaking database errors", async () => {
    vi.resetModules();
    vi.doMock("../postgres/client", () => ({ getPgPool: () => ({ query: vi.fn().mockRejectedValue(new Error("secret connection")) }) }));
    const { getHealth: handler } = await import("./health");
    const res = response();
    await handler({} as any, res as any, vi.fn());
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ status: "degraded", application: "ok", database: "unavailable" });
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });
});
