import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerLista50Rodada2Routes } from "./index";
import type { Lista50Rodada2Deps } from "./contratos";

// Sem loaders: leitura = lacuna nomeada (200); fila editorial = 403 (gate).
describe("rotas lista50/rodada2 sem loaders", () => {
  let base = ""; let server: ReturnType<express.Express["listen"]>;
  beforeAll(async () => {
    const app = express(); app.use(express.json());
    registerLista50Rodada2Routes(app, { hoje: () => "2026-12-13" });
    await new Promise<void>((ok) => { server = app.listen(0, () => ok()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista50/rodada2`;
  });
  afterAll(() => server.close());

  it("perfil agregado e blocos respondem lacuna nomeada", async () => {
    const perfil = await (await fetch(`${base}/perfil/fulana-teste`)).json();
    expect(perfil.resumoLigacao.lacuna).toBe(7);
    expect(perfil.lacunaIdentidade).toMatch(/Identidade não resolvida/);
    for (const rota of ["ficha", "voto-decisivo", "quem-financia", "promessas",
                        "discurso-voto", "linha-do-tempo", "card"]) {
      const bloco = await (await fetch(`${base}/perfil/fulana-teste/${rota}`)).json();
      expect(bloco.estado, rota).toBe("lacuna");
      expect(bloco.lacunas.length, rota).toBeGreaterThan(0);
    }
    expect((await fetch(`${base}/perfil/fulana-teste/quem-financia?ano=abc`)).status).toBe(400);
    const cardSvg = await fetch(`${base}/perfil/fulana-teste/card.svg`);
    expect(cardSvg.status).toBe(422);
    expect((await cardSvg.json()).faltantes.length).toBeGreaterThan(0);
  });

  it("comparador, busca e modo eleição: validação + lacuna honesta", async () => {
    expect((await fetch(`${base}/comparador?a=x`)).status).toBe(400);
    expect((await fetch(`${base}/comparador?a=x&b=x`)).status).toBe(400);
    const comparador = await (await fetch(`${base}/comparador?a=x&b=y`)).json();
    expect(comparador.estado).toBe("lacuna");
    expect(comparador.aviso).toMatch(/não calcula vencedor/);

    expect((await fetch(`${base}/busca`)).status).toBe(400);
    const fora = await (await fetch(`${base}/busca?q=${encodeURIComponent("quem é o melhor político?")}`)).json();
    expect(fora.status).toBe("lacuna");
    expect(fora.dados.perguntasSuportadas.length).toBeGreaterThan(0);

    const eleicao = await (await fetch(`${base}/modo-eleicao?uf=SP`)).json();
    expect(eleicao.eleicao.dados.calendario.length).toBeGreaterThan(0);
    expect(eleicao.lacunas.length).toBeGreaterThan(0);
    expect((await fetch(`${base}/modo-eleicao?uf=SPP`)).status).toBe(400);
    expect((await fetch(`${base}/modo-eleicao?cpf=123`)).status).toBe(400);
  });

  it("fila de revisão é gated: 403 sem autorização", async () => {
    expect((await fetch(`${base}/fila-revisao/fulana-teste`)).status).toBe(403);
  });
});

describe("rotas lista50/rodada2 com loaders ligados (fixtures sintéticas)", () => {
  let base = ""; let server: ReturnType<express.Express["listen"]>;
  const deps: Lista50Rodada2Deps = {
    hoje: () => "2026-12-13",
    resolverIdentidade: (idOuSlug) => idOuSlug === "fulana-teste"
      ? { politicoId: "p1", slug: "fulana-teste", nome: "Fulana Teste" } : null,
    carregarDoacoes: () => [{
      doadorNome: "Empresa Teste LTDA", doadorTipo: "PJ", candidatoNome: "Fulana Teste",
      candidatoId: "p1", valor: 5000, ano: 2022,
      fonte: { nome: "TSE — prestação de contas", url: "https://www.tse.jus.br/teste", coletadoEm: "2026-12-12" },
      // Documento que jamais pode vazar na resposta:
      doadorDocumento: "12.345.678/0001-90",
    }],
    carregarVotoCard: () => ({
      politicianName: "Fulana Teste", matterLabel: "PL 1/2025", vote: "Sim",
      voteDate: "2025-03-01", sourceName: "Câmara dos Deputados",
      sourceUrl: "https://www.camara.leg.br/teste",
    }),
    autorizarFilaRevisao: (req) => req.headers["x-teste-admin"] === "1",
  };
  beforeAll(async () => {
    const app = express(); app.use(express.json());
    registerLista50Rodada2Routes(app, deps);
    await new Promise<void>((ok) => { server = app.listen(0, () => ok()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista50/rodada2`;
  });
  afterAll(() => server.close());

  it("identidade resolvida; perfil inexistente = 404 lacuna", async () => {
    const perfil = await (await fetch(`${base}/perfil/fulana-teste`)).json();
    expect(perfil.identidade.politicoId).toBe("p1");
    expect(perfil.lacunaIdentidade).toBeNull();
    expect((await fetch(`${base}/perfil/ninguem`)).status).toBe(404);
  });

  it("14 · só aresta documentada e documento nunca exposto", async () => {
    const res = await fetch(`${base}/perfil/fulana-teste/quem-financia`);
    const texto = await res.text();
    expect(texto).not.toContain("12.345.678");
    const bloco = JSON.parse(texto);
    expect(bloco.estado).toBe("com-dado");
    expect(bloco.dados.arestas).toHaveLength(1);
    expect(bloco.dados.totais.PJ).toBe(5000);
  });

  it("18 · card.svg com fonte; fila só com autorização", async () => {
    const svg = await fetch(`${base}/perfil/fulana-teste/card.svg`);
    expect(svg.status).toBe(200);
    expect(svg.headers.get("content-type")).toContain("image/svg+xml");
    expect(await svg.text()).toContain("Fonte: Câmara dos Deputados");

    expect((await fetch(`${base}/fila-revisao/fulana-teste`)).status).toBe(403);
    const fila = await fetch(`${base}/fila-revisao/fulana-teste`, { headers: { "x-teste-admin": "1" } });
    expect(fila.status).toBe(200);
    expect((await fila.json()).aviso).toMatch(/nada aqui muda status/);
  });
});
