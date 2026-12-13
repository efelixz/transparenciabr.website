// @vitest-environment node
/**
 * Auditoria de segurança auth/conta/admin/sessão (2026-12-13).
 * Testes ofensivos locais: cada caso reproduz o ataque contra o servidor
 * real (createServer) e exige que ele seja recusado.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";

let server: Server;
let base: string;

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  const { createServer } = await import("../index");
  const app = createServer();
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("unexpected address");
  base = `http://127.0.0.1:${address.port}`;
}, 30_000);

afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("rotas administrativas não podem ser acessadas por variação de caixa", () => {
  // O Express casa rotas sem diferenciar maiúsculas por padrão; o gate
  // administrativo precisa valer para qualquer caixa, senão /api/INFRA/...
  // executa o handler sem sessão.
  const adminPaths: Array<[string, RequestInit]> = [
    ["/api/INFRA/status", {}],
    ["/api/Infra/Status", {}],
    ["/api/BACKFILL/status", {}],
    ["/api/BACKFILL/run-all", { method: "POST" }],
    ["/api/DOSSIER/field-status", {}],
    ["/api/DOSSIER/enrich-all", { method: "POST" }],
    ["/api/ADMIN/escandalos/revisao", {}],
    ["/api/ADMIN/escandalos/revisao/1", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" }],
    ["/api/NOTIFICACOES", {}],
    ["/api/PLATFORM/metrics/scandal-features", {}],
    ["/api/PLATFORM/reindex/scandals", { method: "POST" }],
    ["/api/SCORING/batch-recalculate", { method: "POST" }],
    ["/api/politicos/fulano/score/RECALCULATE", { method: "POST" }],
    ["/api/scandals/caso-teste/geography/REFRESH", { method: "POST" }],
  ];
  it.each(adminPaths)("%s sem sessão responde 401", async (path, init) => {
    const res = await fetch(`${base}${path}`, init);
    expect(res.status).toBe(401);
  });

  it("learning-progress com caixa variada não vaza nem grava progresso alheio (IDOR)", async () => {
    const read = await fetch(`${base}/api/scandals/caso-teste/LEARNING-PROGRESS?userId=42`);
    expect(read.status).toBe(401);
    const write = await fetch(`${base}/api/scandals/caso-teste/Learning-Progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "42", track: "iniciante", checkpoints: {}, scoreBest: 99 }),
    });
    expect(write.status).toBe(401);
  });
});

describe("CSRF / origem em escritas", () => {
  const cookie = `transparencia_session=${"a".repeat(64)}`;

  it("escrita com cookie de sessão e sem Origin é recusada", async () => {
    const res = await fetch(`${base}/api/auth/logout`, { method: "POST", headers: { cookie } });
    expect(res.status).toBe(403);
  });

  it("escrita cross-origin sem cookie (login CSRF) é recusada", async () => {
    const res = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ email: "a@b.com", password: "senha-do-atacante-1" }),
    });
    expect(res.status).toBe(403);
  });

  it("Sec-Fetch-Site cross-site é recusado mesmo sem Origin", async () => {
    const res = await fetch(`${base}/api/auth/logout`, {
      method: "POST",
      headers: { cookie, "sec-fetch-site": "cross-site" },
    });
    expect(res.status).toBe(403);
  });

  it("escrita same-origin continua funcionando", async () => {
    const res = await fetch(`${base}/api/scandals/caso-csrf/feature-events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: base },
      body: JSON.stringify({ feature: "semantic", action: "click_pessoa" }),
    });
    expect(res.status).toBe(202);
  });
});

describe("feature-events não aceita identidade forjada", () => {
  it("userId do corpo/header é ignorado sem sessão (telemetria não atribui à vítima)", async () => {
    for (const fakeId of ["vitima-1", "vitima-2"]) {
      const res = await fetch(`${base}/api/scandals/caso-forjado/feature-events`, {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: base, "x-user-id": fakeId },
        body: JSON.stringify({ feature: "semantic", action: "click_pessoa", userId: fakeId }),
      });
      expect(res.status).toBe(202);
    }
    const metrics = await (await fetch(`${base}/api/scandals/caso-forjado/feature-metrics`)).json();
    // Sem sessão, os dois eventos são "anon": um único usuário único.
    expect(metrics.semantic.uniqueUsers).toBe(1);
  });
});

describe("cadastro: mass assignment e validação", () => {
  it("role=admin no corpo é recusado (strict), não ignorado silenciosamente", async () => {
    const res = await fetch(`${base}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: base },
      body: JSON.stringify({
        email: "atacante@exemplo.org",
        password: "senha-muito-forte-123",
        full_name: "Atacante Teste",
        role: "admin",
      }),
    });
    expect(res.status).toBe(400);
  });

  it("birth_date impossível ou futura é recusada", async () => {
    for (const birth_date of ["9999-99-99", "2999-01-01", "2020-02-30"]) {
      const res = await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: base },
        body: JSON.stringify({
          email: "data@exemplo.org",
          password: "senha-muito-forte-123",
          full_name: "Data Teste",
          birth_date,
        }),
      });
      expect(res.status).toBe(400);
    }
  });
});

describe("recuperação de senha não confia no Host", () => {
  it("em produção sem origem configurada, a base do link não vem do Host", async () => {
    const { resolvePublicBaseUrl } = await import("../routes/auth");
    const prevEnv = process.env.NODE_ENV;
    const prevCors = process.env.CORS_ORIGINS;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.CORS_ORIGINS;
      const req = { protocol: "https", headers: { host: "evil.example" } } as any;
      expect(resolvePublicBaseUrl(req)).toBeNull();
      process.env.CORS_ORIGINS = "https://transparenciabr.example";
      expect(resolvePublicBaseUrl(req)).toBe("https://transparenciabr.example");
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevCors === undefined) delete process.env.CORS_ORIGINS;
      else process.env.CORS_ORIGINS = prevCors;
    }
  });

  it("produção sem CORS_ORIGINS https ou com demo ligado não sobe", async () => {
    const { validateProductionSecurityConfig } = await import("../index");
    const prev = { ...process.env };
    try {
      process.env.NODE_ENV = "production";
      process.env.CPF_HASH_SECRET = "x".repeat(40);
      process.env.DATABASE_URL = "postgres://u:p@db:5432/db";
      process.env.REDIS_ENABLED = "true";
      process.env.REDIS_URL = "redis://:senha-teste@redis:6379";
      delete process.env.CORS_ORIGINS;
      delete process.env.ENABLE_DEMO_DATA;
      expect(() => validateProductionSecurityConfig()).toThrow(/CORS_ORIGINS/);
      process.env.CORS_ORIGINS = "http://inseguro.example";
      expect(() => validateProductionSecurityConfig()).toThrow(/CORS_ORIGINS/);
      process.env.CORS_ORIGINS = "https://transparenciabr.example";
      process.env.ENABLE_DEMO_DATA = "true";
      expect(() => validateProductionSecurityConfig()).toThrow(/ENABLE_DEMO_DATA/);
      delete process.env.ENABLE_DEMO_DATA;
      expect(() => validateProductionSecurityConfig()).not.toThrow();
    } finally {
      process.env = prev;
    }
  });
});
