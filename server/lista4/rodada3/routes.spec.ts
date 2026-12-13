import { describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { registerLista4Rodada3Routes, type Lista4Rodada3Providers } from "./routes";

async function comServidor(providers: Lista4Rodada3Providers, fn: (base: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  registerLista4Rodada3Routes(app, providers);
  const servidor = app.listen(0);
  try {
    const { port } = servidor.address() as AddressInfo;
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    servidor.close();
  }
}

const Q = "ibge=9999999&nome=Cidade%20Fict%C3%ADcia&uf=SP&ano=2024";

describe("lista4 rodada3 — rotas sem provider respondem lacuna explícita", () => {
  it("leituras vazias com lacuna nomeada, sem dado inventado", async () => {
    await comServidor({}, async (base) => {
      const orcamento = await (await fetch(`${base}/api/lista4/rodada3/orcamento?${Q}`)).json();
      expect(orcamento.status).toBe("lacuna");
      expect(orcamento.lacunas[0].motivo).toMatch(/não ligado a loader oficial/);

      const saude = await (await fetch(`${base}/api/lista4/rodada3/saude?${Q}`)).json();
      expect(saude.status).toBe("lacuna");
      expect(saude.indicadores.every((i: { valor: unknown }) => i.valor === null)).toBe(true);
      expect(saude.lacunas.length).toBeGreaterThan(0);

      const educacao = await (await fetch(`${base}/api/lista4/rodada3/educacao?${Q}`)).json();
      expect(educacao.ideb).toBeNull();
      expect(educacao.lacunas[0].motivo).toMatch(/bianual/);

      const seguranca = await (await fetch(`${base}/api/lista4/rodada3/seguranca?${Q}`)).json();
      expect(seguranca.indicadores).toEqual([]);
      expect(seguranca.ranking).toBeNull();
      expect(seguranca.lacunas[0].motivo).toMatch(/não significa zero/);

      const saneamento = await (await fetch(`${base}/api/lista4/rodada3/saneamento?${Q}`)).json();
      expect(saneamento.status).toBe("lacuna");
      expect(saneamento.lacunas[0].motivo).toContain("IBGE 9999999");
    });
  });

  it("validação de query: ibge/ano/etapa inválidos retornam 400", async () => {
    await comServidor({}, async (base) => {
      expect((await fetch(`${base}/api/lista4/rodada3/saude?ibge=123&nome=X&uf=SP&ano=2024`)).status).toBe(400);
      expect((await fetch(`${base}/api/lista4/rodada3/saude?${Q.replace("ano=2024", "ano=abc")}`)).status).toBe(400);
      expect((await fetch(`${base}/api/lista4/rodada3/educacao?${Q}&etapa=phd`)).status).toBe(400);
      expect((await fetch(`${base}/api/lista4/rodada3/orcamento?${Q}&bimestre=9`)).status).toBe(400);
    });
  });
});
