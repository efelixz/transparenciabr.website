// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  calcularSubsidioPorPassageiro,
  createTransporteCidadeHandler,
  montarTransporteCidade,
  parseNumeroBr,
  parsePassageirosMensaisSp,
  parseSiconfiFuncaoTransporte,
  totalAnualPassageiros,
  TRANSPORTE_SAO_PAULO_SP,
  validarRegistroTransporte,
} from "./transporte";

// Linhas no formato da tabela oficial da Prefeitura (mês/ano, grupos, total).
// Valores de 2025 conferidos na fonte em 2026-12-12; a soma dos meses tem de
// bater com o total anual publicado (2.114.696.164).
const TABELA_2025 = [
  "| Jan/25 | 54.169.494 | 39.923.472 | 67.219.597 | 161.312.563 |",
  "| Fev/25 | 56.743.897 | 43.152.578 | 71.010.442 | 170.906.917 |",
  "| Mar/25 | 59.290.288 | 45.132.143 | 74.258.194 | 178.680.625 |",
  "| Abr/25 | 59.282.594 | 45.210.681 | 73.545.543 | 178.038.818 |",
  "| Mai/25 | 61.981.355 | 47.255.518 | 77.043.883 | 186.280.756 |",
  "| Jun/25 | 57.204.228 | 43.683.023 | 71.139.190 | 172.026.441 |",
  "| Jul/25 | 58.225.287 | 43.429.838 | 71.203.437 | 172.858.562 |",
  "| Ago/25 | 61.521.378 | 46.919.695 | 75.982.685 | 184.423.758 |",
  "| Set/25 | 62.069.302 | 47.537.629 | 76.520.394 | 186.127.325 |",
  "| Out/25 | 63.430.652 | 48.638.785 | 78.310.965 | 190.380.402 |",
  "| Nov/25 | 57.206.639 | 44.148.126 | 71.769.803 | 173.124.568 |",
  "| Dez/25 | 53.301.790 | 40.506.088 | 66.727.551 | 160.535.429 |",
].join("\n");

describe("parseNumeroBr", () => {
  it("lê decimal e milhar brasileiros; inválido vira null, não zero", () => {
    expect(parseNumeroBr("R$ 5,30")).toBe(5.3);
    expect(parseNumeroBr("2.114.696.164")).toBe(2114696164);
    expect(parseNumeroBr("")).toBeNull();
    expect(parseNumeroBr("...")).toBeNull();
    expect(parseNumeroBr("5.30")).toBeNull();
  });
});

describe("passageiros da Prefeitura/SPTrans", () => {
  it("extrai os 12 meses de 2025 e a soma confere com o total anual publicado", () => {
    const { meses, ignoradas } = parsePassageirosMensaisSp(TABELA_2025);
    expect(ignoradas).toBe(0);
    expect(meses).toHaveLength(12);
    expect(totalAnualPassageiros(meses, 2025)).toBe(2114696164);
    expect(TRANSPORTE_SAO_PAULO_SP.passageiros?.total).toBe(2114696164);
  });

  it("ano incompleto não vira total anual", () => {
    const { meses } = parsePassageirosMensaisSp(TABELA_2025.split("\n").slice(0, 11).join("\n"));
    expect(totalAnualPassageiros(meses, 2025)).toBeNull();
  });
});

describe("calcularSubsidioPorPassageiro", () => {
  it("divide só mesmo período e marca aproximado quando a fonte arredonda", () => {
    const resultado = calcularSubsidioPorPassageiro(TRANSPORTE_SAO_PAULO_SP.subsidio, TRANSPORTE_SAO_PAULO_SP.passageiros);
    expect(resultado.status).toBe("ok");
    if (resultado.status === "ok") {
      expect(resultado.aproximado).toBe(true);
      expect(resultado.porPassageiro).toBeCloseTo(3.37, 2);
      expect(resultado.formula).toMatch(/mesmo período/);
    }
  });

  it("períodos diferentes viram lacuna, nunca divisão", () => {
    const passageiros2024 = {
      ...TRANSPORTE_SAO_PAULO_SP.passageiros!,
      periodo: { inicio: "2024-01-01", fim: "2024-12-31", rotulo: "2024" },
    };
    expect(calcularSubsidioPorPassageiro(TRANSPORTE_SAO_PAULO_SP.subsidio, passageiros2024).status).toBe("periodos-diferentes");
    expect(calcularSubsidioPorPassageiro(null, TRANSPORTE_SAO_PAULO_SP.passageiros).status).toBe("sem-subsidio");
    expect(calcularSubsidioPorPassageiro(TRANSPORTE_SAO_PAULO_SP.subsidio, null).status).toBe("sem-passageiros");
  });
});

describe("validarRegistroTransporte / montarTransporteCidade", () => {
  it("piloto verificado é válido e parcial, com lacunas nomeadas", () => {
    expect(validarRegistroTransporte(TRANSPORTE_SAO_PAULO_SP)).toEqual([]);
    const resposta = montarTransporteCidade(TRANSPORTE_SAO_PAULO_SP, { uf: "SP", municipioNome: "São Paulo" });
    expect(resposta.estado).toBe("parcial");
    expect(resposta.tarifa?.basicaOnibus).toBe(5.3);
    expect(resposta.tarifa?.vigenciaInicio).toBe("2026-01-06");
    expect(resposta.lacunas.join(" ")).toMatch(/arredondado/);
    expect(resposta.lacunas.join(" ")).toMatch(/concessionárias/);
  });

  it("campo sem fonte oficial é rejeitado", () => {
    const semFonte = structuredClone(TRANSPORTE_SAO_PAULO_SP);
    semFonte.subsidio!.fonte.url = "http://exemplo.sem.fonte/subsidio";
    expect(validarRegistroTransporte(semFonte).join(" ")).toMatch(/Subsídio sem fonte oficial/);
  });

  it("cidade sem adaptador responde sem-dado, sem número inventado", () => {
    const resposta = montarTransporteCidade(null, { uf: "RJ", municipioNome: "Rio de Janeiro" });
    expect(resposta.estado).toBe("sem-dado");
    expect(resposta.tarifa).toBeNull();
    expect(resposta.subsidioPorPassageiro.status).toBe("sem-subsidio");
  });
});

describe("parseSiconfiFuncaoTransporte", () => {
  it("lê a função Transporte liquidada e nomeia o escopo (não é subsídio)", () => {
    const payload = {
      items: [
        { conta: "Transporte", coluna: "DESPESAS LIQUIDADAS ATÉ O BIMESTRE (d)", valor: 123 },
        { conta: "Saúde", coluna: "DESPESAS LIQUIDADAS ATÉ O BIMESTRE (d)", valor: 456 },
      ],
    };
    const resultado = parseSiconfiFuncaoTransporte(payload);
    expect(resultado?.valor).toBe(123);
    expect(resultado?.escopo).toMatch(/não é o subsídio/);
    expect(parseSiconfiFuncaoTransporte({ items: [] })).toBeNull();
    expect(parseSiconfiFuncaoTransporte(null)).toBeNull();
  });
});

describe("handler exportável", () => {
  function chamar(query: Record<string, string>) {
    const handler = createTransporteCidadeHandler();
    let status = 200;
    let corpo: unknown;
    const res = {
      status(codigo: number) {
        status = codigo;
        return this;
      },
      json(payload: unknown) {
        corpo = payload;
        return this;
      },
    };
    handler({ query } as never, res as never, (() => {}) as never);
    return { status, corpo: corpo as { estado?: string; tarifa?: { basicaOnibus: number } | null } };
  }

  it("responde o piloto por state+city (sem acento) e por codigoIbge", () => {
    expect(chamar({ state: "SP", city: "Sao Paulo" }).corpo.tarifa?.basicaOnibus).toBe(5.3);
    expect(chamar({ codigoIbge: "3550308" }).corpo.estado).toBe("parcial");
  });

  it("outra cidade = sem-dado; recorte ausente = 400", () => {
    expect(chamar({ state: "SP", city: "Campinas" }).corpo.estado).toBe("sem-dado");
    expect(chamar({}).status).toBe(400);
    expect(chamar({ state: "SPX", city: "São Paulo" }).status).toBe(400);
  });
});
