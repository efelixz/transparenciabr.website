import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerLista4Rodada1Routes } from "./index";

// Sem loaders: toda leitura = lacuna explícita (200), parâmetro inválido = 400/422.
describe("rotas lista4/rodada1 sem loaders", () => {
  let base = ""; let server: ReturnType<express.Express["listen"]>;
  beforeAll(async () => {
    const app = express(); app.use(express.json());
    registerLista4Rodada1Routes(app);
    await new Promise<void>((ok) => { server = app.listen(0, () => ok()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista4/rodada1`;
  });
  afterAll(() => server.close());

  it("GETs respondem lacuna nomeada, nunca zero inventado", async () => {
    const rastro = await (await fetch(`${base}/rastro?titulo=Obra%20X`)).json();
    expect(rastro.status).toBe("sem-dado");
    expect(rastro.etapas).toHaveLength(4);
    expect(rastro.etapas.every((e: { totalEtapa: unknown }) => e.totalEtapa === null)).toBe(true);

    const contrato = await (await fetch(`${base}/contrato?id=abc`)).json();
    expect(contrato.status).toBe("sem-dado");
    expect(contrato.lacunas[0].motivo).toMatch(/não prova que o contrato não existe/);

    const alerta = await (await fetch(`${base}/aditivos-alerta`)).json();
    expect(alerta.status).toBe("sem-dado");
    expect(alerta.limiarPercentual).toBe(25);
    expect(alerta.formula).toMatch(/valor original/);

    const ranking = await (await fetch(`${base}/ranking-cidade?municipio=Teste&uf=SP&ano=2026`)).json();
    expect(ranking.status).toBe("sem-dado");
    expect(ranking.metodologia).toMatch(/PNCP/);

    const preco = await (await fetch(
      `${base}/preco-referencia?unidade=kg&codigo=CAT-1&inicio=2026-01-01&fim=2026-06-30`)).json();
    expect(preco.status).toBe("sem-dado");
    expect(preco.mediana).toBeNull();
  });

  it("parâmetro faltando é 400; limiar/ano inválido é 422", async () => {
    for (const rota of ["/rastro", "/contrato", "/ranking-cidade?municipio=X",
                        "/preco-referencia?unidade=kg"])
      expect((await fetch(base + rota)).status).toBe(400);
    expect((await fetch(`${base}/aditivos-alerta?limiar=0`)).status).toBe(422);
    expect((await fetch(`${base}/ranking-cidade?municipio=X&uf=SP&ano=1999`)).status).toBe(422);
    expect((await fetch(
      `${base}/preco-referencia?unidade=kg&codigo=C&inicio=2026-06-30&fim=2026-01-01`)).status).toBe(422);
  });
});
