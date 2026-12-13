import { describe, expect, it } from "vitest";
import { estimarCargaImpostos, validarEntradaImpostos } from "./impostos";

// Fixtures sintéticas de cálculo (não são dados de pessoa real).
describe("item 6 · calculadora de carga de impostos (estimativa em faixa)", () => {
  const base = { rendaBrutaMensal: 5000, aliquotaFolhaPercentual: 15,
    gastoConsumoMensal: 3000, aliquotaConsumoMinPercentual: 10,
    aliquotaConsumoMaxPercentual: 25, impostosPatrimonioAnual: 2400 };

  it("calcula componentes e faixa: folha 750 + consumo 300–750 + patrimônio 200", () => {
    const r = estimarCargaImpostos(base);
    expect(r.componentesMensais.folha).toBe(750);
    expect(r.componentesMensais.consumo).toEqual({ minimo: 300, maximo: 750 });
    expect(r.componentesMensais.patrimonio).toBe(200);
    expect(r.componentesMensais.total).toEqual({ minimo: 1250, maximo: 1700 });
    expect(r.percentualDaRenda).toEqual({ minimo: 25, maximo: 34 });
    expect(r.totalAnual).toEqual({ minimo: 15000, maximo: 20400 });
    expect(r.diasEquivalentesAno.minimo).toBeCloseTo(91.25);
  });

  it("rotulagem: estimativa, aviso anti-exatidão, alíquotas como parâmetros visíveis", () => {
    const r = estimarCargaImpostos(base);
    expect(r.status).toBe("estimativa");
    expect(r.aviso).toMatch(/não é o imposto exato/);
    expect(r.parametros).toHaveLength(3);
    expect(r.parametros.every((p) => p.origem === "parametro-do-usuario")).toBe(true);
    expect(r.premissas.join(" ")).toMatch(/10%–25%/);
    // Nunca um total único: total é sempre faixa.
    expect(r.componentesMensais.total.minimo).toBeLessThan(r.componentesMensais.total.maximo);
  });

  it("faixa com fonte identificada carrega a fonte; fonte inválida é recusada", () => {
    const fonte = { nome: "Estudo de teste", url: "https://www.dieese.org.br/teste",
      coletadoEm: "2026-12-12", natureza: "pesquisa-identificada" as const,
      metodologiaUrl: "https://www.dieese.org.br/metodologia" };
    const r = estimarCargaImpostos({ ...base, fonteAliquotaConsumo: fonte });
    expect(r.parametros[1]).toMatchObject({ origem: "fonte-identificada", fonte });
    expect(validarEntradaImpostos({ ...base,
      fonteAliquotaConsumo: { ...fonte, url: "https://exemplo.com/x" } }).join(" ")).toMatch(/fonteAliquotaConsumo/);
  });

  it("recusa faixa invertida, alíquota >100 e renda zero", () => {
    expect(validarEntradaImpostos({ ...base, aliquotaConsumoMinPercentual: 30 }).join(" ")).toMatch(/invertida/);
    expect(() => estimarCargaImpostos({ ...base, aliquotaFolhaPercentual: 101 })).toThrow(/aliquotaFolha/);
    expect(() => estimarCargaImpostos({ ...base, rendaBrutaMensal: 0 })).toThrow(/rendaBruta/);
  });

  it("gasto acima da renda avisa nas premissas (não esconde >100%)", () => {
    const r = estimarCargaImpostos({ ...base, gastoConsumoMensal: 9000 });
    expect(r.premissas.join(" ")).toMatch(/acima da renda/);
  });
});
