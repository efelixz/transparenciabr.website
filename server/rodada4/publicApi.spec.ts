// @vitest-environment node
import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parsePagination, publicApiDocs, createPublicApiRouter, type PublicDataset } from "./publicApi";
import { SlidingWindowRateLimiter } from "./correction";

const dataset: PublicDataset = {
  slug: "politicos",
  title: "Políticos",
  description: "Registros importados das fontes oficiais.",
  primarySource: "TSE / Câmara dos Deputados / Senado Federal",
  columns: ["nome", "cargo", "fonte", "cpf_hash"],
  fetchRows: async (limit, offset) =>
    Array.from({ length: Math.min(limit, 3) }, (_, i) => ({
      nome: `Exemplo ${offset + i}`,
      cargo: "Deputado federal",
      fonte: "Câmara dos Deputados",
      cpf_hash: "nao-deve-sair",
      interno: "tambem-nao",
    })),
};

describe("API pública", () => {
  it("clampa paginação", () => {
    expect(parsePagination({ limit: "99999", offset: "-5" })).toEqual({ limit: 500, offset: 0 });
    expect(parsePagination({})).toEqual({ limit: 100, offset: 0 });
    expect(parsePagination({ limit: "abc" })).toEqual({ limit: 100, offset: 0 });
  });

  it("documentação traz endpoints, limites e citação de fonte", () => {
    const docs = publicApiDocs([dataset]);
    expect(docs.citation).toContain("fonte primária");
    expect(docs.limits.maxRowsPerRequest).toBe(500);
    expect(docs.endpoints.map((e) => e.path)).toContain("/api/publico/v1/politicos.csv?limit=&offset=");
  });

  describe("rotas HTTP", () => {
    let server: Server;
    let base = "";
    beforeAll(async () => {
      const app = express();
      app.use("/api/publico/v1", createPublicApiRouter({
        datasets: [dataset],
        limiter: new SlidingWindowRateLimiter(100, 60_000),
        rateLimitKey: () => "teste",
      }));
      server = createServer(app);
      await new Promise<void>((resolve) => server.listen(0, resolve));
      const address = server.address();
      base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
    });
    afterAll(() => server.close());

    it("JSON só expõe colunas públicas (sem hash nem campo interno)", async () => {
      const response = await fetch(`${base}/api/publico/v1/politicos?limit=2`);
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.count).toBe(2);
      expect(body.citation).toContain("TransparênciaBR");
      expect(JSON.stringify(body)).not.toContain("nao-deve-sair");
      expect(JSON.stringify(body)).not.toContain("tambem-nao");
    });

    it("CSV baixa com fonte primária no header e sem coluna sensível", async () => {
      const response = await fetch(`${base}/api/publico/v1/politicos.csv`);
      const text = await response.text();
      expect(response.headers.get("content-type")).toContain("text/csv");
      expect(response.headers.get("x-fonte-primaria")).toContain("TSE");
      expect(text).toContain("nome,cargo,fonte");
      expect(text).not.toContain("cpf_hash");
      expect(text).not.toContain("nao-deve-sair");
    });

    it("conjunto desconhecido é 404, não dado inventado", async () => {
      expect((await fetch(`${base}/api/publico/v1/inexistente`)).status).toBe(404);
    });
  });
});
