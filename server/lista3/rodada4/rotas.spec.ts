// @vitest-environment node
import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLista3Rodada4Router } from "./index";

// Sem loaders: leitura = lacuna explícita; zeladoria sem escrita pública.
describe("rotas lista3/rodada4 sem loaders", () => {
  let base = "";
  let server: ReturnType<express.Express["listen"]>;
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/lista3/rodada4", createLista3Rodada4Router({ hoje: () => "2026-12-13" }));
    await new Promise<void>((ok) => {
      server = app.listen(0, () => ok());
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/lista3/rodada4`;
  });
  afterAll(() => server.close());

  it("leituras respondem lacuna, nunca dado inventado", async () => {
    const cursos = await (await fetch(`${base}/cursos-gratuitos`)).json();
    expect(cursos.vigentes).toEqual([]);
    expect(cursos.lacuna.motivo).toMatch(/Nenhum curso gratuito/);

    const farmacia = await (await fetch(`${base}/farmacia-popular?ibge=3550308`)).json();
    expect(farmacia.unidades).toEqual([]);
    expect(farmacia.lacunas.length).toBeGreaterThan(0);

    const vacinacao = await (await fetch(`${base}/vacinacao?idade_meses=6`)).json();
    expect(vacinacao.calendarioColetado).toEqual([]);
    expect(vacinacao.aviso).toMatch(/Não substitui/);

    const coleta = await (await fetch(`${base}/coleta-lixo?ibge=3550308`)).json();
    expect(coleta.registros).toEqual([]);
    expect(coleta.lacunas[0].motivo).toMatch(/Não copiamos/);
  });

  it("zeladoria: resumo sem loader é lacuna e NÃO existe escrita pública", async () => {
    const resumo = await (await fetch(`${base}/zeladoria/resumo`)).json();
    expect(resumo.resumo).toBeNull();
    expect(resumo.lacuna.motivo).toMatch(/nenhuma rota pública de escrita/);

    const post = await fetch(`${base}/zeladoria`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ categoria: "buraco-na-via" }),
    });
    expect(post.status).toBe(404);
  });
});
