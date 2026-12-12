// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { criarHandleCombustivelCidade, type ConsultarCombustivelCidade } from "./combustivelRota";
import type { ResultadoConsultaCombustivel } from "./combustivelRepositorio";

function invocar(handler: ReturnType<typeof criarHandleCombustivelCidade>, query: Record<string, string>) {
  return new Promise<{ status: number; body: any; headers: Record<string, string> }>((resolve, reject) => {
    const headers: Record<string, string> = {};
    const res: any = {
      statusCode: 200,
      setHeader: (nome: string, valor: string) => {
        headers[nome] = valor;
      },
      status(codigo: number) {
        this.statusCode = codigo;
        return this;
      },
      json(body: unknown) {
        resolve({ status: this.statusCode, body, headers });
        return this;
      },
    };
    void handler({ query } as any, res, reject);
  });
}

// Fixture sintética de série; valores de teste, não coleta real.
const RESULTADO_OK: ResultadoConsultaCombustivel = {
  municipio: { ibgeId: 3550308, nome: "São Paulo", uf: "SP" },
  unidade: "R$ / litro",
  serie: [
    {
      semanaInicio: "2026-11-23",
      coletas: 42,
      precoMedio: 6.2,
      precoMinimo: 5.99,
      precoMaximo: 6.49,
      primeiraColeta: "2026-11-24",
      ultimaColeta: "2026-11-27",
      arquivoUrl: "https://exemplo.test/anp.csv",
      coletadoEm: "2026-12-01T09:00:00.000Z",
    },
  ],
  comparacao: {
    semanaInicio: "2026-11-23",
    estado: { precoMedioPonderado: 6.1, coletas: 500, municipios: 80 },
    nacional: { precoMedioPonderado: 6.3, coletas: 5000, municipios: 400 },
  },
  cobertura: { semanaMaisRecente: "2026-11-23", municipiosNaSemanaMaisRecente: 400, coletadoEm: "2026-12-01T09:00:00.000Z" },
};

describe("GET /api/local/combustivel (handler)", () => {
  it("ok: série com coletas/semana/fonte, comparação da mesma semana e decomposição como lacuna", async () => {
    const consultar = vi.fn<ConsultarCombustivelCidade>(async () => RESULTADO_OK);
    const { status, body } = await invocar(criarHandleCombustivelCidade(consultar), {
      state: "sp",
      city: "São Paulo",
      produto: "gasolina",
    });
    expect(status).toBe(200);
    expect(consultar).toHaveBeenCalledWith(
      expect.objectContaining({ uf: "SP", municipioNomeNormalizado: "sao paulo", produto: "GASOLINA", semanas: 12 }),
    );
    expect(body.status).toBe("ok");
    expect(body.serie[0]).toMatchObject({ coletas: 42, precoMedio: 6.2, semanaInicio: "2026-11-23" });
    expect(body.comparacao.estado.precoMedioPonderado).toBe(6.1);
    expect(body.decomposicao.status).toBe("indisponivel");
    expect(body.decomposicao.motivo).toMatch(/não separa produto, impostos/);
    expect(body.fonte.pagina).toContain("gov.br/anp");
    expect(body.limitacoes.join(" ")).toMatch(/amostra/);
  });

  it("município fora da amostra é lacuna explícita, não preço zero", async () => {
    const consultar: ConsultarCombustivelCidade = async () => ({
      municipio: null,
      unidade: null,
      serie: [],
      comparacao: null,
      cobertura: { semanaMaisRecente: "2026-11-23", municipiosNaSemanaMaisRecente: 400, coletadoEm: null },
    });
    const { body } = await invocar(criarHandleCombustivelCidade(consultar), { state: "SP", city: "Cidade Pequena" });
    expect(body.status).toBe("municipio-sem-coleta");
    expect(body.serie).toEqual([]);
    expect(body.detalhe).toMatch(/não preço zero/);
  });

  it("sem importação nenhuma: sem-dados honesto", async () => {
    const consultar: ConsultarCombustivelCidade = async () => ({
      municipio: null,
      unidade: null,
      serie: [],
      comparacao: null,
      cobertura: { semanaMaisRecente: null, municipiosNaSemanaMaisRecente: 0, coletadoEm: null },
    });
    const { body } = await invocar(criarHandleCombustivelCidade(consultar), { ibgeId: "3550308" });
    expect(body.status).toBe("sem-dados");
    expect(body.detalhe).toMatch(/nenhum é estimado/);
  });

  it("tabela ausente (importação nunca rodou) vira indisponivel, não 500", async () => {
    const consultar: ConsultarCombustivelCidade = async () => {
      throw Object.assign(new Error('relation "anp_combustivel_municipio_semana" does not exist'), { code: "42P01" });
    };
    const { status, body } = await invocar(criarHandleCombustivelCidade(consultar), { state: "SP", city: "São Paulo" });
    expect(status).toBe(200);
    expect(body.status).toBe("indisponivel");
  });

  it("filtro inválido é 400 sem consultar o banco", async () => {
    const consultar = vi.fn<ConsultarCombustivelCidade>(async () => RESULTADO_OK);
    const handler = criarHandleCombustivelCidade(consultar);
    expect((await invocar(handler, { state: "SP" })).status).toBe(400); // sem city nem ibgeId
    expect((await invocar(handler, { state: "SP", city: "São Paulo", produto: "QUEROSENE" })).status).toBe(400);
    expect((await invocar(handler, { state: "SPA", city: "São Paulo" })).status).toBe(400);
    expect(consultar).not.toHaveBeenCalled();
  });
});
