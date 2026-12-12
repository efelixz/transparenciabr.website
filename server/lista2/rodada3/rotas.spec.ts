import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerLista2Rodada3Routes } from "./index";

// Sem loaders: leitura = lacuna explícita; simulação valida entrada.
describe("rotas lista2/rodada3 sem loaders", () => {
  let base = ""; let server: ReturnType<express.Express["listen"]>;
  beforeAll(async () => {
    const app = express(); app.use(express.json());
    registerLista2Rodada3Routes(app);
    await new Promise<void>((ok) => { server = app.listen(0, () => ok()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista2/rodada3`;
  });
  afterAll(() => server.close());

  it("GETs respondem lacuna (200) e parâmetro faltando é 400", async () => {
    for (const rota of ["/combustivel/ranking", "/cesta-basica?municipio=X&uf=SP",
                        "/escolas?municipio=X&uf=SP", "/saude?municipio=X&uf=SP"]) {
      const r = await fetch(base + rota);
      expect(r.status).toBe(200);
      expect((await r.json()).status).toMatch(/sem-/);
    }
    expect((await fetch(`${base}/escolas`)).status).toBe(400);
  });
  it("POST simulação: válida simula, inválida é 400", async () => {
    const ok = await fetch(`${base}/aposentadoria/simular`, { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sexo: "mulher", idadeAnos: 62, anosContribuicao: 15, filiadoAntesDaReforma: false }) });
    expect(ok.status).toBe(200);
    expect((await ok.json()).cenarios[0].atendeAgora).toBe(true);
    const ruim = await fetch(`${base}/aposentadoria/simular`, { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify({ sexo: "x" }) });
    expect(ruim.status).toBe(400);
  });
});
