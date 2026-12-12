import { describe, expect, it } from "vitest";
import { carregarSerieBcb, parseLinhasTesouro, parseSerieBcbSgs, resumirDivida } from "./dividaPublica";

// FIXTURES FICTÍCIAS: valores redondos só para conferir a aritmética.
const fonteOficial = { nome: "Tesouro/BCB fictício", url: "https://example.gov.br/divida", tipo: "oficial" as const, coletadoEm: "2026-12-11" };
const populacao = { habitantes: 200_000_000, ano: 2025, fonte: { ...fonteOficial, nome: "IBGE fictício" } };

describe("item 10 — dívida pública e juros", () => {
  it("parser SGS converte data e unidade declarada; unidade desconhecida lança", () => {
    const pontos = parseSerieBcbSgs([{ data: "31/12/2025", valor: "8000.5" }], "BRL_bilhoes");
    expect(pontos).toEqual([{ data: "2025-12-31", valorReais: 8_000_500_000_000 }]);
    expect(() => parseSerieBcbSgs([{ data: "30/02/2025", valor: "1" }], "BRL")).toThrow(/calendário/);
    expect(() => parseSerieBcbSgs([{ data: "31/12/2025", valor: "1" }], "USD" as never)).toThrow(/Unidade/);
  });

  it("parser Tesouro mantém ausência como null e converte unidade", () => {
    const linhas = parseLinhasTesouro(
      [{ referencia: "2025-12", estoque: 8000, jurosPeriodo: null, diasPeriodo: 365 }],
      "BRL_bilhoes",
    );
    expect(linhas[0].estoqueReais).toBe(8e12);
    expect(linhas[0].jurosPeriodoReais).toBeNull();
    expect(() => parseLinhasTesouro([{ referencia: "12/2025" }], "BRL")).toThrow(/AAAA-MM/);
  });

  it("custo por dia e por habitante com fórmula visível (mesmo ano)", () => {
    const resumo = resumirDivida({
      estoque: { valorReais: 8e12, ano: 2025, fonte: fonteOficial },
      jurosPeriodo: { valorReais: 730e9, ano: 2025, diasPeriodo: 365, fonte: fonteOficial },
      populacao,
    });
    expect(resumo.jurosPeriodo?.custoPorDia).toBe(2e9);
    expect(resumo.jurosPeriodo?.formulaPorDia).toMatch(/÷ 365 dias/);
    expect(resumo.jurosPeriodo?.porHabitante).toBe(3650);
    expect(resumo.estoque?.porHabitante).toBe(40000);
    expect(resumo.aviso).toMatch(/não é o que cada pessoa pagou/);
  });

  it("ano incompatível ou sem população: lacuna, sem substituir ano", () => {
    const resumo = resumirDivida({
      estoque: { valorReais: 8e12, ano: 2025, fonte: fonteOficial },
      jurosPeriodo: { valorReais: 730e9, ano: 2025, diasPeriodo: 365, fonte: fonteOficial },
      populacao: { ...populacao, ano: 2024 },
    });
    expect(resumo.estoque?.porHabitante).toBeNull();
    expect(resumo.jurosPeriodo?.porHabitante).toBeNull();
    expect(resumo.jurosPeriodo?.custoPorDia).toBe(2e9); // por dia não depende de população
    expect(resumo.lacunas.join(" ")).toMatch(/anos incompatíveis/);
    const semPop = resumirDivida({ estoque: { valorReais: 1, ano: 2025, fonte: fonteOficial } });
    expect(semPop.lacunas.join(" ")).toMatch(/população oficial não consta/);
  });

  it("sem fonte oficial o valor não é exibido; loader BCB exige série numérica", async () => {
    const resumo = resumirDivida({
      estoque: { valorReais: 8e12, ano: 2025, fonte: { ...fonteOficial, tipo: "noticia" } },
    });
    expect(resumo.estoque).toBeNull();
    expect(resumo.lacunas.join(" ")).toMatch(/sem fonte oficial/);
    const pontos = await carregarSerieBcb({
      fetchJson: async (url) => {
        expect(url).toContain("bcdata.sgs.9999");
        return [{ data: "31/12/2025", valor: "10" }];
      },
      serieCodigo: "9999", unidade: "BRL_milhoes",
    });
    expect(pontos[0].valorReais).toBe(10e6);
    await expect(carregarSerieBcb({ fetchJson: async () => [], serieCodigo: "abc", unidade: "BRL" })).rejects.toThrow(/numérico/);
  });
});
