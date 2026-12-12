import { describe, expect, it } from "vitest";
import { registerRodada1Routes, type Rodada1Deps } from "./routes";

type Handler = (req: never, res: never) => Promise<void> | void;

function montarApp(deps: Rodada1Deps = {}) {
  const rotas = new Map<string, Handler>();
  registerRodada1Routes({ get: (path: string, handler: Handler) => rotas.set(path, handler) } as never, deps);
  return rotas;
}

async function chamar(handler: Handler, req: Record<string, unknown>) {
  const saida: { status: number; corpo: never } = { status: 200, corpo: undefined as never };
  const res = {
    status(codigo: number) {
      saida.status = codigo;
      return this;
    },
    json(corpo: never) {
      saida.corpo = corpo;
      return this;
    },
  };
  await handler({ query: {}, params: {}, ...req } as never, res as never);
  return saida;
}

describe("rotas rodada1", () => {
  it("registra as quatro rotas GET", () => {
    expect([...montarApp().keys()].sort()).toEqual([
      "/api/rodada1/emendas",
      "/api/rodada1/politicos/:slug/financiamento",
      "/api/rodada1/politicos/:slug/patrimonio",
      "/api/rodada1/presenca-agenda",
    ]);
  });

  it("Senado sem loader oficial: lacuna explícita, sem inferir presença", async () => {
    const rotas = montarApp();
    const { status, corpo } = await chamar(rotas.get("/api/rodada1/presenca-agenda")!, {
      query: { casa: "senado", idExterno: "456" },
    });
    expect(status).toBe(200);
    expect(corpo).toMatchObject({ status: "lacuna" });
    expect(JSON.stringify(corpo)).toMatch(/não é inferida de votação/);
  });

  it("parâmetro inválido vira 400 sem chamar fonte", async () => {
    const rotas = montarApp();
    const { status } = await chamar(rotas.get("/api/rodada1/presenca-agenda")!, {
      query: { casa: "camara", idExterno: "abc" },
    });
    expect(status).toBe(400);
  });

  it("patrimônio sem loader: envelope de lacuna com série vazia", async () => {
    const rotas = montarApp();
    const { corpo } = await chamar(rotas.get("/api/rodada1/politicos/:slug/patrimonio")!, {
      params: { slug: "maria-exemplo" },
    });
    expect(corpo).toMatchObject({ status: "lacuna", dados: { pontos: [] } });
  });

  it("financiamento com loader: PF/PJ separados e sem documento no corpo", async () => {
    const rotas = montarApp({
      carregarFinanciamento: async () => [
        {
          electionYear: 2022,
          totalCents: 100_000,
          receiptCount: 2,
          receiptDocumentCount: 2,
          donorCount: 2,
          sourceGeneratedAt: null,
          missingDonorNameCount: 0,
    missingReceiptIdCount: 0,
          byDonorKind: [{ kind: "pessoaFisica", totalCents: 100_000, receiptCount: 2 }],
          sumarioTop10: [
            { donor: "Pessoa Exemplo", amount: 1000, donorKind: "pessoaFisica", cpf: "12345678909" } as never,
          ],
        },
      ],
    });
    const { corpo } = await chamar(rotas.get("/api/rodada1/politicos/:slug/financiamento")!, {
      params: { slug: "maria-exemplo" },
    });
    expect(JSON.stringify(corpo)).not.toContain("12345678909");
    expect(corpo).toMatchObject({ dados: { porTipoDoador: [{ tipo: "pessoaFisica" }] } });
  });

  it("emendas com loader injetado filtra por UF e declara busca textual", async () => {
    const rotas = montarApp({
      carregarEmendasAno: async () => ({
        fonteUrl: "https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/2026",
        emendas: [
          {
            codigo: "1", ano: 2026, numero: "0001", tipo: "Individual", autorNome: "MARIA EXEMPLO",
            localidadeOriginal: "CAMPINAS - SP", destinoTipo: "municipio", municipio: "CAMPINAS", uf: "SP",
            funcao: "Saúde", subfuncao: null, orgaoExecutor: null, empenhadoCents: 100, liquidadoCents: 100,
            pagoCents: 100, restosInscritosCents: 0, restosCanceladosCents: 0, restosPagosCents: 0,
            fonteUrl: "https://portaldatransparencia.gov.br/",
          },
        ],
      }),
    });
    const { corpo } = await chamar(rotas.get("/api/rodada1/emendas")!, {
      query: { ano: "2026", uf: "SP", autor: "maria" },
    });
    expect(corpo).toMatchObject({ dados: { totalFiltradas: 1, filtroAutorEhBuscaTextual: true } });
  });
});
