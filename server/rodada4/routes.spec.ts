// @vitest-environment node
import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCorrectionRouter } from "./correctionRoute";
import { InMemoryCorrectionStore, SlidingWindowRateLimiter } from "./correction";
import { createVoteCardHandler } from "./voteCard";

describe("rotas rodada 4", () => {
  let server: Server;
  let base = "";
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    // Sem requireReviewer: revisão deve ficar fechada (501), nunca aberta.
    app.use("/api/correcoes", createCorrectionRouter({
      store: new InMemoryCorrectionStore(),
      limiter: new SlidingWindowRateLimiter(10, 60_000),
      rateLimitKey: () => "teste",
    }));
    app.get("/api/como-votou.svg", createVoteCardHandler(async (req) =>
      req.query.id === "ok"
        ? {
            politicianName: "Maria Exemplo", matterLabel: "PL 1/2025", vote: "Não",
            voteDate: "2025-03-12", sourceName: "Senado Federal",
          }
        : req.query.id === "incompleto"
          ? { politicianName: "Maria Exemplo", matterLabel: "", vote: "", voteDate: "", sourceName: "" }
          : null,
    ));
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  });
  afterAll(() => server.close());

  it("POST /api/correcoes entra pendente; fila sem revisor é 501", async () => {
    const response = await fetch(`${base}/api/correcoes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pageUrl: "/politicos/exemplo",
        fieldDescription: "Cargo desatualizado.",
        proposedValue: "Cargo atual.",
        evidenceUrl: "https://www.tse.jus.br",
        relationship: "cidadao",
      }),
    });
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.status).toBe("pendente");
    expect(body.message).toContain("Nada foi publicado");
    expect((await fetch(`${base}/api/correcoes/fila`)).status).toBe(501);
  });

  it("correção sem prova é 422", async () => {
    const response = await fetch(`${base}/api/correcoes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pageUrl: "/x", fieldDescription: "a", proposedValue: "b", relationship: "cidadao" }),
    });
    expect(response.status).toBe(422);
  });

  it("card SVG sai como image/svg+xml; incompleto é 422; ausente é 404", async () => {
    const ok = await fetch(`${base}/api/como-votou.svg?id=ok`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toContain("image/svg+xml");
    expect(await ok.text()).toContain("Voto: Não");
    const incomplete = await fetch(`${base}/api/como-votou.svg?id=incompleto`);
    expect(incomplete.status).toBe(422);
    expect((await incomplete.json()).missing).toContain("vote");
    expect((await fetch(`${base}/api/como-votou.svg?id=nada`)).status).toBe(404);
  });
});
