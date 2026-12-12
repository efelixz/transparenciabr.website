import { describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { registerLista2Rodada2Routes } from "./routes";

async function comServidor(fn: (base: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  registerLista2Rodada2Routes(app, { hoje: () => "2026-12-12" });
  const servidor = app.listen(0);
  try {
    const { port } = servidor.address() as AddressInfo;
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    servidor.close();
  }
}

describe("lista2 rodada2 — rotas sem provider respondem lacuna explícita", () => {
  it("leituras vazias com lacuna, sem dado inventado", async () => {
    await comServidor(async (base) => {
      const relacoes = await (await fetch(`${base}/api/lista2/rodada2/relacoes`)).json();
      expect(relacoes.arestas).toEqual([]);
      expect(relacoes.aviso).toMatch(/não é acusação/);
      expect(relacoes.lacuna).toBeTruthy();

      const licitacoes = await (await fetch(`${base}/api/lista2/rodada2/licitacoes/SP/3550308`)).json();
      expect(licitacoes.licitacoes).toEqual([]);
      expect(licitacoes.lacuna).toMatch(/não prova/);

      const diario = await (await fetch(`${base}/api/lista2/rodada2/diario-oficial`)).json();
      expect(diario.publicacoes).toEqual([]);
      expect(diario.lacuna).toBeTruthy();

      const leis = await (await fetch(`${base}/api/lista2/rodada2/leis/vigencia`)).json();
      expect(leis.proximas).toEqual([]);
      expect(leis.lacuna).toBeTruthy();

      const divida = await (await fetch(`${base}/api/lista2/rodada2/divida-publica`)).json();
      expect(divida.estoque).toBeNull();
      expect(divida.lacunas.length).toBeGreaterThan(0);
    });
  });

  it("validações de entrada e POST puro de cálculo", async () => {
    await comServidor(async (base) => {
      expect((await fetch(`${base}/api/lista2/rodada2/licitacoes/XX/123`)).status).toBe(400);
      const fonte = { nome: "Fonte fictícia", url: "https://example.gov.br/x", tipo: "oficial", coletadoEm: "2026-12-11" };
      const resposta = await fetch(`${base}/api/lista2/rodada2/divida-publica/calcular`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jurosPeriodo: { valorReais: 365, ano: 2025, diasPeriodo: 365, fonte },
          populacao: { habitantes: 100, ano: 2024, fonte },
        }),
      });
      const divida = await resposta.json();
      expect(divida.jurosPeriodo.custoPorDia).toBe(1);
      expect(divida.jurosPeriodo.porHabitante).toBeNull();
    });
  });
});
