/** Lista 50 · Rodada 3 — rotas com loaders falsos (sem banco/rede). */
import { describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { registerLista50Rodada3Routes } from "./rotas";
import type { LoadersRodada3 } from "./tipos";

async function comServidor(loaders: LoadersRodada3, fn: (base: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  registerLista50Rodada3Routes(app, loaders);
  const servidor = app.listen(0);
  try {
    const { port } = servidor.address() as AddressInfo;
    await fn(`http://127.0.0.1:${port}/api/lista50/rodada3`);
  } finally {
    servidor.close();
  }
}

const Q = "ibge=9999999&nome=Cidade%20Fict%C3%ADcia&uf=SP&ano=2024";

describe("lista50 rodada3 — rotas sem loaders respondem lacuna explícita", () => {
  it("página e seções em lacuna nomeada, sem dado inventado nem piloto", async () => {
    await comServidor({}, async (base) => {
      const pagina = await (await fetch(`${base}/municipio?${Q}`)).json();
      expect(pagina.municipio.codigoIbge).toBe("9999999");
      expect(pagina.cobertura.lacunas).toBe(6);
      expect(JSON.stringify(pagina)).not.toContain("3550308");

      for (const rota of ["orcamento", "contratos-ranking", "aditivos-alerta", "combustivel", "transporte", "indicadores"]) {
        const secao = await (await fetch(`${base}/${rota}?${Q}`)).json();
        expect(secao.status, rota).toBe("lacuna");
        expect(secao.lacunas.length, rota).toBeGreaterThan(0);
      }

      const rastro = await (await fetch(`${base}/rastro?titulo=abc`)).json();
      expect(rastro.status).toBe("lacuna");

      const preco = await (await fetch(
        `${base}/preco-referencia?${Q}&unidade=un&descricao=item&inicio=2024-01-01&fim=2024-12-31`)).json();
      expect(preco.status).toBe("lacuna");

      const comparacao = await (await fetch(
        `${base}/comparacao?indicador=cobertura-aps&ano=2024&cidades=9999999:Cidade%20Fict%C3%ADcia:SP,3509502:Campinas:SP`)).json();
      expect(comparacao.status).toBe("lacuna");
    });
  });

  it("validação de query retorna 400", async () => {
    await comServidor({}, async (base) => {
      expect((await fetch(`${base}/municipio?ibge=123&nome=X&uf=SP&ano=2024`)).status).toBe(400);
      expect((await fetch(`${base}/municipio?${Q}&bimestre=9`)).status).toBe(400);
      expect((await fetch(`${base}/combustivel?${Q}&produto=QUEROSENE`)).status).toBe(400);
      expect((await fetch(`${base}/rastro`)).status).toBe(400);
      expect((await fetch(`${base}/comparacao?indicador=x&ano=2024&cidades=abc`)).status).toBe(400);
    });
  });

  it("falha de loader vira seção indisponível (200), não 500 nem número", async () => {
    await comServidor(
      { contratosCidade: async () => { throw new Error("banco fora (teste)"); } },
      async (base) => {
        const res = await fetch(`${base}/contratos-ranking?${Q}`);
        expect(res.status).toBe(200);
        const secao = await res.json();
        expect(secao.status).toBe("indisponivel");
        expect(secao.dados).toBeNull();
      },
    );
  });
});
