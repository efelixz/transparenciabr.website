import { describe, expect, it } from "vitest";
import { buildPatrimonioSerie } from "./patrimonio";

const entradas = [
  { electionYear: 2022, totalCents: 150_000_000, itemCount: 5 },
  { electionYear: 2018, totalCents: 100_000_000, itemCount: 3 },
  { electionYear: 2026, totalCents: 120_000_000, itemCount: 4 },
];

describe("evolução de patrimônio declarado (TSE)", () => {
  it("ordena por eleição e calcula variação absoluta e percentual nominal", () => {
    const serie = buildPatrimonioSerie(entradas);
    expect(serie.pontos.map((p) => p.anoEleicao)).toEqual([2018, 2022, 2026]);
    expect(serie.pontos[1].variacaoAbsolutaCents).toBe(50_000_000);
    expect(serie.pontos[1].variacaoPercentualNominal).toBe(50);
    expect(serie.pontos[2].variacaoPercentualNominal).toBe(-20);
    expect(serie.variacaoTotalPercentualNominal).toBe(20);
  });

  it("sem índice oficial, variação real é null e a limitação é declarada", () => {
    const serie = buildPatrimonioSerie(entradas);
    expect(serie.pontos.every((p) => p.variacaoPercentualReal === null)).toBe(true);
    expect(serie.limitacoes.join(" ")).toMatch(/sem ajuste pela inflação/);
    expect(serie.limitacoes.join(" ")).toMatch(/não são avaliação de mercado/);
  });

  it("com índice oficial, calcula variação real pela fórmula documentada", () => {
    const serie = buildPatrimonioSerie(entradas, {
      indiceInflacao: {
        nome: "IPCA (IBGE) — fixture",
        fonteUrl: "https://servicodados.ibge.gov.br/api/v3/agregados/1737",
        valoresPorAno: { 2018: 100, 2022: 125, 2026: 150 },
      },
    });
    // 2018 corrigido p/ 2022: 100M * 1,25 = 125M; 150M vs 125M = +20% real.
    expect(serie.pontos[1].variacaoPercentualReal).toBe(20);
    // Total: 100M corrigido p/ 2026 = 150M; 120M vs 150M = -20% real.
    expect(serie.variacaoTotalPercentualReal).toBe(-20);
  });

  it("índice sem fonte https é ignorado (não vira ajuste inventado)", () => {
    const serie = buildPatrimonioSerie(entradas, {
      indiceInflacao: { nome: "chute", fonteUrl: "http://exemplo.com", valoresPorAno: { 2018: 100, 2022: 200 } },
    });
    expect(serie.pontos[1].variacaoPercentualReal).toBeNull();
  });

  it("total anterior zero: percentual null com lacuna, absoluto calculado", () => {
    const serie = buildPatrimonioSerie([
      { electionYear: 2020, totalCents: 0 },
      { electionYear: 2024, totalCents: 10_000_00 },
    ]);
    expect(serie.pontos[1].variacaoAbsolutaCents).toBe(10_000_00);
    expect(serie.pontos[1].variacaoPercentualNominal).toBeNull();
    expect(serie.lacunas.join(" ")).toMatch(/percentual.*não definida/);
  });

  it("duplicata divergente vira conflito e bloqueia variação do ano", () => {
    const serie = buildPatrimonioSerie([
      { electionYear: 2018, totalCents: 100 },
      { electionYear: 2022, totalCents: 200 },
      { electionYear: 2022, totalCents: 300 },
    ]);
    const ponto2022 = serie.pontos.find((p) => p.anoEleicao === 2022);
    expect(ponto2022?.conflito).toBe(true);
    expect(ponto2022?.variacaoAbsolutaCents).toBeNull();
    expect(serie.lacunas.join(" ")).toMatch(/divergentes/);
  });

  it("sem entradas: série vazia com lacuna, nunca patrimônio zero", () => {
    const serie = buildPatrimonioSerie([]);
    expect(serie.pontos).toEqual([]);
    expect(serie.variacaoTotalAbsolutaCents).toBeNull();
    expect(serie.lacunas.join(" ")).toMatch(/não significa patrimônio zero/);
  });
});
