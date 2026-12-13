// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createLogger, maskCredentialUrls, redact, requestLogger, resolveRequestId } from "./logger";

describe("logger estruturado (item 19)", () => {
  it("emite uma linha JSON por evento com ts/level/service/event", () => {
    const lines: string[] = [];
    const logger = createLogger({ sink: (l) => lines.push(l), now: () => new Date("2026-12-13T12:00:00Z") });
    logger.info("http_request", { method: "GET", path: "/api/politicos", status: 200 });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({
      ts: "2026-12-13T12:00:00.000Z",
      level: "info",
      service: "api",
      event: "http_request",
      method: "GET",
      status: 200,
    });
  });

  it("redige campos sensíveis recursivamente e mascara URL com credencial", () => {
    const out = redact({
      password: "segredo",
      nested: { authorization: "Bearer abc", cpf: "123", ok: "visível" },
      erro: "falhou em postgres://usuario:senha123@db.interno:5432/app e redis://:outrasenha@cache:6379",
      DATABASE_URL: "postgres://u:p@h/db",
    }) as Record<string, any>;
    const serialized = JSON.stringify(out);
    expect(serialized).not.toContain("segredo");
    expect(serialized).not.toContain("senha123");
    expect(serialized).not.toContain("outrasenha");
    expect(serialized).not.toContain("Bearer abc");
    expect(out.nested.ok).toBe("visível");
    expect(out.erro).toContain("postgres://***@db.interno");
  });

  it("Error vira só name/code, sem mensagem crua", () => {
    const err = Object.assign(new Error("connect postgres://u:p@host secreto"), { code: "ECONNREFUSED" });
    expect(redact({ err })).toEqual({ err: { name: "Error", code: "ECONNREFUSED" } });
  });

  it("respeita nível mínimo e child carrega requestId", () => {
    const lines: string[] = [];
    const logger = createLogger({ level: "warn", sink: (l) => lines.push(l) });
    logger.info("ignorado");
    logger.child({ requestId: "req-12345678" }).error("falhou", { code: "X" });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ requestId: "req-12345678", level: "error" });
  });

  it("maskCredentialUrls não altera texto sem credencial", () => {
    expect(maskCredentialUrls("GET https://transparenciabr.website/api/health")).toBe(
      "GET https://transparenciabr.website/api/health",
    );
  });

  it("resolveRequestId reaproveita id válido e gera UUID para inválido/ausente", () => {
    expect(resolveRequestId("abc-12345678")).toBe("abc-12345678");
    expect(resolveRequestId("x")).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId("id com espaço e\nquebra")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("middleware devolve x-request-id e loga sem query string nem IP", () => {
    const lines: string[] = [];
    const middleware = requestLogger(createLogger({ sink: (l) => lines.push(l) }));
    const listeners: Record<string, () => void> = {};
    const req: any = {
      method: "GET",
      originalUrl: "/api/busca?q=nome+da+pessoa",
      headers: {},
      ip: "203.0.113.9",
    };
    const res: any = {
      statusCode: 200,
      headers: {} as Record<string, string>,
      setHeader(k: string, v: string) { this.headers[k] = v; },
      on(event: string, fn: () => void) { listeners[event] = fn; },
    };
    const next = vi.fn();
    middleware(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.headers["x-request-id"]).toBe(req.requestId);
    listeners.finish();
    const entry = JSON.parse(lines[0]);
    expect(entry).toMatchObject({ event: "http_request", path: "/api/busca", status: 200, requestId: req.requestId });
    expect(lines[0]).not.toContain("nome+da+pessoa");
    expect(lines[0]).not.toContain("203.0.113.9");
  });
});
