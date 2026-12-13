import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerLista3Rodada2Routes } from "./index";

// Sem loaders: leitura = lacuna explícita; cálculo puro valida entrada.
describe("rotas lista3/rodada2 sem loaders", () => {
  let base = ""; let server: ReturnType<express.Express["listen"]>;
  beforeAll(async () => {
    const app = express(); app.use(express.json());
    registerLista3Rodada2Routes(app, { agora: () => new Date("2026-12-13T12:00:00-03:00") });
    await new Promise<void>((ok) => { server = app.listen(0, () => ok()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista3/rodada2`;
  });
  afterAll(() => server.close());

  const post = (rota: string, body: unknown) => fetch(base + rota, { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  it("GETs respondem lacuna (200), parâmetro faltando/tipo inválido é 400", async () => {
    for (const rota of ["/imovel-bairro?municipio=X&uf=SP&bairro=Centro",
                        "/transito?municipio=X&uf=SP", "/qualidade-ar?municipio=X&uf=SP"]) {
      const r = await fetch(base + rota);
      expect(r.status).toBe(200);
      expect((await r.json()).status).toMatch(/^sem-/);
    }
    expect((await fetch(`${base}/qualidade-ar`)).status).toBe(400);
    expect((await fetch(`${base}/imovel-bairro?municipio=X&uf=SP&tipo=troca`)).status).toBe(400);
    expect((await fetch(`${base}/qualidade-ar?municipio=X&uf=SP&maxIdadeHoras=-1`)).status).toBe(422);
  });

  it("POSTs de cálculo: válidos estimam/simulam rotulados, inválidos são 400", async () => {
    const imp = await post("/impostos/estimar", { rendaBrutaMensal: 5000, aliquotaFolhaPercentual: 15,
      gastoConsumoMensal: 3000, aliquotaConsumoMinPercentual: 10, aliquotaConsumoMaxPercentual: 25 });
    expect(imp.status).toBe(200);
    const impJson = await imp.json();
    expect(impJson.status).toBe("estimativa");
    expect(impJson.componentesMensais.total.minimo).toBeLessThan(impJson.componentesMensais.total.maximo);

    const fin = await post("/financiamento/simular", { valorImovel: 300000, entradaValor: 60000,
      taxaJurosAnualPercentual: 10.5, prazoMeses: 360 });
    expect(fin.status).toBe(200);
    expect((await fin.json()).aviso).toMatch(/não promete aprovação/);

    const tempo = await post("/transito/tempo", { minutosIda: 60, minutosVolta: 60 });
    expect(tempo.status).toBe(200);
    expect((await tempo.json()).horasAno).toBe(528);

    for (const [rota, body] of [["/impostos/estimar", { rendaBrutaMensal: 0 }],
                                ["/financiamento/simular", { valorImovel: 1 }],
                                ["/transito/tempo", { minutosIda: 0, minutosVolta: 0 }]] as const)
      expect((await post(rota, body)).status).toBe(400);
  });
});
