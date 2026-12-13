import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerLista4Rodada2Routes } from "./index";

// Sem loaders: toda leitura responde lacuna explícita (200), nada inventado.
describe("rotas lista4/rodada2 sem loaders", () => {
  let base = ""; let server: ReturnType<express.Express["listen"]>;
  beforeAll(async () => {
    const app = express(); app.use(express.json());
    registerLista4Rodada2Routes(app);
    await new Promise<void>((ok) => { server = app.listen(0, () => ok()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista4/rodada2`;
  });
  afterAll(() => server.close());

  it("GETs respondem lacuna nomeada por item", async () => {
    const ficha = await (await fetch(`${base}/ficha/p1`)).json();
    expect(ficha.status).toBe("sem-dado");
    expect(ficha.lacunas.length).toBeGreaterThan(0);

    const patrimonio = await (await fetch(`${base}/patrimonio/p1`)).json();
    expect(patrimonio.status).toBe("bloqueado-sem-vinculo-tse");
    expect(patrimonio.variacoes).toEqual([]);

    const rede = await (await fetch(`${base}/quem-financia?candidatoId=c1&ano=2022`)).json();
    expect(rede.status).toBe("sem-dado");
    expect(rede.aviso).toMatch(/não é acusação/);
    expect((await fetch(`${base}/quem-financia?ano=abc`)).status).toBe(400);

    const presenca = await (await fetch(`${base}/presenca/p1`)).json();
    expect(presenca.status).toBe("sem-dado");
    expect(presenca.percentualPresenca).toBeNull();

    const votos = await (await fetch(`${base}/voto-decisivo/p1`)).json();
    expect(votos.status).toBe("sem-dado");
    expect(votos.resumo.decisivas).toBe(0);
  });

  it("POST voto-decisivo/avaliar: cálculo puro exige placar+regra+fonte p/ afirmar", async () => {
    const post = (body: unknown) => fetch(`${base}/voto-decisivo/avaliar`, { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const fonte = { nome: "Casa de teste", url: "https://www.camara.leg.br/teste", coletadoEm: "2026-12-12" };
    const ok = await post({ politicoId: "p1", votacoes: [{ id: "v1",
      placar: { sim: 257, nao: 256 }, votoParlamentar: "sim",
      regraMaioria: { tipo: "simples", empate: "rejeita" }, fonte }] });
    expect(ok.status).toBe(200);
    expect((await ok.json()).resumo.decisivas).toBe(1);

    const semRegra = await post({ politicoId: "p1", votacoes: [{ id: "v1",
      placar: { sim: 257, nao: 256 }, votoParlamentar: "sim", fonte }] });
    expect((await semRegra.json()).avaliacoes[0].decisivo).toBeNull();
    expect((await post({ votacoes: [] })).status).toBe(400);
  });
});
