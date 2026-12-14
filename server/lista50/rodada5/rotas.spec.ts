/** Lista 50, Rodada 5 — rotas de leitura: lacuna nomeada sem loader. */
import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLista50Rodada5Router, type Lista50Rodada5Deps } from "./index";

async function subir(deps: Lista50Rodada5Deps) {
  const app = express();
  app.use("/api/lista50/rodada5", createLista50Rodada5Router(deps));
  const server = await new Promise<ReturnType<express.Express["listen"]>>((ok) => {
    const s = app.listen(0, () => ok(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista50/rodada5`;
  return { base, fechar: () => server.close() };
}

describe("rotas lista50 rodada5 sem loaders", () => {
  let base = "";
  let fechar = () => {};
  beforeAll(async () => {
    ({ base, fechar } = await subir({ hojeIso: "2026-12-13" }));
  });
  afterAll(() => fechar());

  it("cobertura e metodologia respondem do inventário/contrato reais", async () => {
    const cobertura = await (await fetch(`${base}/cobertura`)).json();
    expect(cobertura.avaliacao.idadeDias).toBe(1);
    expect(cobertura.modulos.length).toBeGreaterThanOrEqual(16);
    const metodologia = await (await fetch(`${base}/metodologia`)).json();
    expect(metodologia.contatoPublicado).toBe("contato@transparenciabr.com.br");
    expect(metodologia.secoesObrigatorias.length).toBeGreaterThanOrEqual(9);
  });

  it("moderação, export e desempenho são lacuna, nunca dado inventado", async () => {
    const moderacao = await (await fetch(`${base}/moderacao/resumo`)).json();
    expect(moderacao.correcoes).toBeNull();
    expect(moderacao.lacuna).toContain("sem loader");
    const exportacao = await fetch(`${base}/exportar/politico/1.csv`);
    expect(exportacao.status).toBe(404);
    expect((await exportacao.json()).lacuna).toContain("ligar provedor real");
    const desempenho = await (await fetch(`${base}/desempenho`)).json();
    expect(desempenho.avaliacao).toBeNull();
    expect(desempenho.lacuna).toContain("medir-bundle");
  });

  it("plano SEO sem promessa de posição", async () => {
    const plano = await (await fetch(`${base}/seo/plano-prerender`)).json();
    expect(plano.nota).toContain("não promete posição");
    expect(plano.plano.some((o: { recomendada: boolean }) => o.recomendada)).toBe(true);
  });
});

describe("rotas lista50 rodada5 com provedor de export", () => {
  let base = "";
  let fechar = () => {};
  beforeAll(async () => {
    ({ base, fechar } = await subir({
      provedoresExportacao: {
        municipio: async () => ({
          titulo: "Município teste",
          colunas: ["campo", "valor"],
          linhas: [["população", 1000]] as Array<Array<string | number | null>>,
          fonte: { nome: "IBGE", url: "https://www.ibge.gov.br/", coletadoEm: "2026-12-13" },
        }),
      },
    }));
  });
  afterAll(() => fechar());

  it("export CSV sai com rodapé fonte+data e filename saneado", async () => {
    const csv = await fetch(`${base}/exportar/municipio/3550308.csv`);
    expect(csv.status).toBe(200);
    expect(await csv.text()).toContain("Fonte: IBGE");
    expect(csv.headers.get("content-disposition")).toContain("municipio-3550308.csv");
  });
});
