import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { getScandalFeatureMetricsSnapshot, resetScandalFeatureMetrics } from "../observability/scandalFeatureTelemetry";

const mockState = vi.hoisted(() => {
  const geoRows = new Map<string, any>();
  const learningRows = new Map<string, any>();

  const scandalCase = {
    id: "caso-teste",
    titulo: "Caso de Teste",
    subtitulo: "Subtitulo",
    status: "investigacao",
    ultimaAtualizacao: "10/04/2026",
    valorEnvolvido: "R$ 10 milhões",
    orgaosEnvolvidos: ["CGU"],
    resumo30s: "Resumo",
    explicacaoSimples: "Explicacao simples",
    explicacaoDetalhada: "Explicacao detalhada",
    explicacaoTecnica: "Explicacao tecnica",
    fatosConfirmados: ["Fato 1"],
    emInvestigacao: ["Ponto 1"],
    narrativasPoliticas: ["Narrativa 1"],
    timeline: [],
    envolvidos: [
      {
        id: "entidade-1",
        nome: "Empresa Sao Paulo",
        aliases: ["Empresa Sao Paulo"],
        tipo: "empresa",
        papel: "Intermediaria",
        statusJuridico: "investigado",
        grauCentralidade: 50,
        relacoesPrincipais: ["ligacao"],
        documentosCitados: [],
        eventosRelacionados: [],
        fontes: ["Fonte"],
      },
    ],
    votos: [],
    documentos: [],
    glossario: {},
    mudancasHoje: [],
    fluxoFinanceiro: [
      {
        id: "caso-teste-flow-1",
        origem: "Sao Paulo",
        intermediario: "Brasilia",
        destino: "Rio de Janeiro",
        valor: "R$ 10 milhões",
        data: "10/04/2026",
        tipo: "desvio",
      },
    ],
  };

  return {
    geoRows,
    learningRows,
    scandalCase,
    reset() {
      geoRows.clear();
      learningRows.clear();
    },
  };
});

vi.mock("../postgres/scandalAdapter", () => {
  return {
    getScandals: vi.fn(async () => [mockState.scandalCase]),
    getScandalBySlug: vi.fn(async (slug: string) => (slug === "caso-teste" ? mockState.scandalCase : null)),
    normalizeScandalStatus: vi.fn((value: unknown) => (String(value || "investigacao") as string)),
  };
});

vi.mock("../postgres/client", () => {
  return {
    getPgPool: () => ({
      query: vi.fn(async (sql: string, params: any[]) => {
        if (sql.includes("FROM scandal_geo_points")) {
          const slug = String(params[0]);
          const rows = Array.from(mockState.geoRows.values()).filter((row) => row.slug === slug);
          return { rows, rowCount: rows.length };
        }

        if (sql.includes("INSERT INTO scandal_geo_points")) {
          const [slug, flowId, routeId, role, label, city, state, lat, lng, confidence, geocoder] = params;
          const row = {
            slug,
            flow_id: flowId,
            route_id: routeId,
            role,
            label,
            city,
            state,
            lat,
            lng,
            confidence,
            geocoder,
            updated_at: new Date().toISOString(),
          };
          mockState.geoRows.set(String(routeId), row);
          return { rows: [], rowCount: 1 };
        }

        if (sql.includes("FROM scandal_learning_progress")) {
          const [slug, userId] = params;
          const key = `${slug}:${userId}`;
          const row = mockState.learningRows.get(key);
          if (!row) {
            return { rows: [], rowCount: 0 };
          }
          return { rows: [row], rowCount: 1 };
        }

        if (sql.includes("INSERT INTO scandal_learning_progress")) {
          const [slug, userId, track, checkpointsJson, scoreBest, scoreLast, attempts] = params;
          const key = `${slug}:${userId}`;
          mockState.learningRows.set(key, {
            slug,
            user_id: userId,
            track,
            checkpoints_json: JSON.parse(checkpointsJson),
            score_best: scoreBest,
            score_last: scoreLast,
            attempts,
            updated_at: new Date().toISOString(),
          });
          return { rows: [], rowCount: 1 };
        }

        throw new Error(`SQL nao mockado: ${sql}`);
      }),
    }),
  };
});

async function createHttpServer() {
  const {
    getScandalGeography,
    postRefreshScandalGeography,
    getScandalLearningProgress,
    postScandalLearningProgress,
    postScandalFeatureEvent,
    getScandalFeatureMetricsRoute,
  } = await import("./scandals");

  const app = express();
  app.use(express.json());

  app.get("/api/scandals/:slug/geography", getScandalGeography);
  app.post("/api/scandals/:slug/geography/refresh", postRefreshScandalGeography);
  app.get("/api/scandals/:slug/learning-progress", getScandalLearningProgress);
  app.post("/api/scandals/:slug/learning-progress", postScandalLearningProgress);
  app.post("/api/scandals/:slug/feature-events", postScandalFeatureEvent);
  app.get("/api/scandals/:slug/feature-metrics", getScandalFeatureMetricsRoute);

  const server = await new Promise<import("node:http").Server>((resolve) => {
    const srv = app.listen(0, () => resolve(srv));
  });

  const { port } = server.address() as AddressInfo;
  return {
    server,
    url: `http://127.0.0.1:${port}`,
  };
}

describe("Scandals routes integration", () => {
  const originalAdminToken = process.env.SCANDAL_ADMIN_TOKEN;
  const originalRateMax = process.env.SCANDAL_WRITE_RATE_MAX;

  beforeEach(() => {
    mockState.reset();
    resetScandalFeatureMetrics();
    process.env.SCANDAL_ADMIN_TOKEN = "";
    process.env.SCANDAL_WRITE_RATE_MAX = "120";
  });

  afterEach(() => {
    process.env.SCANDAL_ADMIN_TOKEN = originalAdminToken;
    process.env.SCANDAL_WRITE_RATE_MAX = originalRateMax;
  });

  it("retorna geografia computada e persiste pontos", async () => {
    const { server, url } = await createHttpServer();
    try {
      const response = await fetch(`${url}/api/scandals/caso-teste/geography`);
      expect(response.status).toBe(200);

      const payload = await response.json();
      expect(payload.slug).toBe("caso-teste");
      expect(payload.source).toBe("computed");
      expect(Array.isArray(payload.points)).toBe(true);
      expect(payload.points.length).toBeGreaterThan(0);

      const response2 = await fetch(`${url}/api/scandals/caso-teste/geography`);
      const payload2 = await response2.json();
      expect(payload2.source).toBe("database");
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });

  it("aplica guarda de token admin no refresh de geografia", async () => {
    process.env.SCANDAL_ADMIN_TOKEN = "segredo";
    const { server, url } = await createHttpServer();
    try {
      const response = await fetch(`${url}/api/scandals/caso-teste/geography/refresh`, { method: "POST" });
      expect(response.status).toBe(401);

      const allowed = await fetch(`${url}/api/scandals/caso-teste/geography/refresh`, {
        method: "POST",
        headers: { "x-admin-token": "segredo" },
      });
      expect(allowed.status).toBe(200);
      const payload = await allowed.json();
      expect(payload.success).toBe(true);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });

  it("valida userId e track no endpoint de progresso", async () => {
    const { server, url } = await createHttpServer();
    try {
      const invalidUser = await fetch(`${url}/api/scandals/caso-teste/learning-progress?userId=<>`);
      expect(invalidUser.status).toBe(400);

      const invalidTrack = await fetch(`${url}/api/scandals/caso-teste/learning-progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user-1", track: "abc" }),
      });
      expect(invalidTrack.status).toBe(400);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });

  it("salva e recupera progresso com guarda de consistencia de identidade", async () => {
    const { server, url } = await createHttpServer();
    try {
      const denied = await fetch(`${url}/api/scandals/caso-teste/learning-progress`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": "header-user",
        },
        body: JSON.stringify({
          userId: "body-user",
          track: "iniciante",
        }),
      });
      expect(denied.status).toBe(403);

      const saved = await fetch(`${url}/api/scandals/caso-teste/learning-progress`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": "user-1",
        },
        body: JSON.stringify({
          userId: "user-1",
          track: "investigativo",
          checkpoints: { overview: true, evidence: false, graph: true },
          scoreBest: 3,
          scoreLast: 2,
          attempts: 4,
        }),
      });
      expect(saved.status).toBe(200);

      const loaded = await fetch(`${url}/api/scandals/caso-teste/learning-progress?userId=user-1`);
      expect(loaded.status).toBe(200);
      const payload = await loaded.json();
      expect(payload.track).toBe("investigativo");
      expect(payload.scoreBest).toBe(3);
      expect(payload.attempts).toBe(4);
      expect(payload.checkpoints).toEqual({ overview: true, evidence: false, graph: true });
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });

  it("registra evento de feature e expõe métricas por escândalo", async () => {
    const { server, url } = await createHttpServer();
    try {
      const invalid = await fetch(`${url}/api/scandals/caso-teste/feature-events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feature: "x", action: "evento" }),
      });
      expect(invalid.status).toBe(400);

      const accepted = await fetch(`${url}/api/scandals/caso-teste/feature-events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": "user-2",
        },
        body: JSON.stringify({ feature: "semantic", action: "click_pessoa", userId: "user-2" }),
      });
      expect(accepted.status).toBe(202);

      const metricsResponse = await fetch(`${url}/api/scandals/caso-teste/feature-metrics`);
      expect(metricsResponse.status).toBe(200);
      const metrics = await metricsResponse.json();
      expect(metrics.semantic.total).toBe(1);
      expect(metrics.semantic.actions.click_pessoa).toBe(1);

      const snapshot = getScandalFeatureMetricsSnapshot();
      expect(snapshot.totalEvents).toBeGreaterThanOrEqual(1);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });
});
