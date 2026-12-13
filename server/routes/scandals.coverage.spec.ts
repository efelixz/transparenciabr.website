import { describe, expect, it, vi } from "vitest";

vi.mock("../postgres/scandalAdapter", () => ({
  getScandals: vi.fn(async () => []),
  getScandalBySlug: vi.fn(async () => null),
  normalizeScandalStatus: vi.fn((value: unknown) => String(value || "investigacao")),
}));
vi.mock("../postgres/client", () => ({ getPgPool: () => ({ query: vi.fn(async () => ({ rows: [], rowCount: 0 })) }) }));
vi.mock("../observability/scandalFeatureTelemetry", () => ({
  getScandalFeatureMetrics: vi.fn(() => ({})),
  recordScandalFeatureEvent: vi.fn(),
}));

import {
  dedupeScandals,
  ensureScandalCompleteness,
  expandScandalSearchTerms,
  matchesScandalSearch,
  listScandals,
  mergeScandalSources,
  ultimaColetaScandals,
} from "./scandals";

describe("busca por sinônimos de tema", () => {
  it("expande INSS para aposentados/descontos e encontra sem acento", () => {
    expect(expandScandalSearchTerms("INSS")).toContain("descontos indevidos");
    expect(matchesScandalSearch(["Fraude nos descontos de aposentados"], "INSS")).toBe(true);
    expect(matchesScandalSearch(["Caso sem relação"], "INSS")).toBe(false);
  });

  it("cobre os temas acompanhados sem inventar registro", () => {
    expect(matchesScandalSearch(["Ação Penal 470"], "mensalão")).toBe(true);
    expect(matchesScandalSearch(["Investigação sobre o Banco Master"], "Vorcaro")).toBe(true);
    expect(matchesScandalSearch(["Petrolão e Petrobras"], "Lava Jato")).toBe(true);
    expect(matchesScandalSearch(["Emendas de relator RP9"], "orçamento secreto")).toBe(true);
    expect(matchesScandalSearch(["Supostas rachadinhas em gabinete"], "rachadinha")).toBe(true);
    expect(matchesScandalSearch(["Presentes sauditas"], "joias")).toBe(true);
    expect(matchesScandalSearch(["Atos de 8 de janeiro"], "oito de janeiro")).toBe(true);
    expect(matchesScandalSearch(["Lojas Americanas"], "Americanas")).toBe(true);
    // Tema sem registro continua sem resultado: sinônimo não cria caso.
    expect(matchesScandalSearch([], "mensalão")).toBe(false);
  });

  it("encontra Master/INSS pelos nomes das operações e da CPMI", () => {
    expect(matchesScandalSearch(["Operação Compliance Zero"], "Banco Master")).toBe(true);
    expect(matchesScandalSearch(["Liquidação extrajudicial Master"], "compliance zero")).toBe(true);
    expect(matchesScandalSearch(["Operação Sem Desconto"], "INSS")).toBe(true);
    expect(matchesScandalSearch(["CPMI do INSS encerra trabalhos"], "descontos associativos")).toBe(true);
    expect(matchesScandalSearch(["Conafer recebeu valores"], "sem desconto")).toBe(true);
  });

  it("busca livre exige as palavras, ignorando acentos", () => {
    expect(matchesScandalSearch(["Operação em São Paulo"], "sao paulo")).toBe(true);
    expect(matchesScandalSearch(["Operação no Rio"], "sao paulo")).toBe(false);
    expect(matchesScandalSearch(["qualquer"], "")).toBe(true);
  });
});

describe("deduplicação", () => {
  it("remove mesmo id e mesmo título normalizado de fontes distintas", () => {
    const items = [
      { id: "a", titulo: "Caso Master — investigação" },
      { id: "a", titulo: "Outro título" },
      { id: "b", titulo: "caso master" },
      { id: "c", titulo: "Caso INSS" },
    ] as any[];
    expect(dedupeScandals(items).map((item) => item.id)).toEqual(["a", "c"]);
    expect(mergeScandalSources(items.slice(0, 1), items.slice(2), []).map((item) => item.id)).toEqual(["a", "c"]);
  });
});

describe("defaults honestos", () => {
  it("não inventa órgão, data, fonte oficial nem dossiê confirmado", () => {
    const result = ensureScandalCompleteness({ id: "x", titulo: "Caso X" } as any);
    expect(result.orgaosEnvolvidos).toEqual([]);
    expect(result.ultimaAtualizacao).toBe("");
    expect(result.subtitulo).not.toMatch(/oficial/i);
    expect(result.resumo30s).toMatch(/não registrado/i);
    expect(result.explicacaoSimples).toMatch(/não é acusação/i);
    expect(result.valorEnvolvido).toBe("Não informado");
  });

  it("preserva campos reais da fonte", () => {
    const result = ensureScandalCompleteness({
      id: "y",
      titulo: "Caso Y",
      subtitulo: "Sub",
      ultimaAtualizacao: "01/01/2026",
      orgaosEnvolvidos: ["PF"],
      resumo30s: "Resumo real",
    } as any);
    expect(result.orgaosEnvolvidos).toEqual(["PF"]);
    expect(result.ultimaAtualizacao).toBe("01/01/2026");
    expect(result.resumo30s).toBe("Resumo real");
  });
});

describe("cobertura da listagem (envelope, nunca array vazio ambíguo)", () => {
  it("responde { items, cobertura } com estado explícito", async () => {
    const res: any = { body: undefined, json(payload: unknown) { this.body = payload; return this; } };
    await listScandals({ query: {} } as any, res, (() => undefined) as any);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.cobertura.estado).toMatch(/^(com_dados|base_vazia|filtro_sem_resultado|coleta_indisponivel|coleta_parcial|coletando)$/);
    expect(typeof res.body.cobertura.explicacao).toBe("string");
    if (res.body.items.length === 0 && res.body.cobertura.estado === "base_vazia") {
      expect(res.body.cobertura.explicacao).toMatch(/curadoria/);
    }
  });

  it("última coleta só de data parseável, sem inventar", () => {
    expect(ultimaColetaScandals([{ ultimaAtualizacao: "09/04/2026" }, { ultimaAtualizacao: "" }]))
      .toBe("2026-04-09T00:00:00.000Z");
    expect(ultimaColetaScandals([{ ultimaAtualizacao: "sem data" }, {}])).toBeNull();
  });
});
