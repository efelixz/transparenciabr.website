import { describe, expect, it } from "vitest";
import { simularFinanciamento, taxaMensal, validarEntradaFinanciamento } from "./financiamento";

// Fixtures sintéticas; valores conferidos pela fórmula fechada no próprio teste.
describe("item 7 · simulador de financiamento (Price/SAC/aluguel)", () => {
  it("taxa mensal é a equivalente da anual efetiva", () => {
    expect(Math.pow(1 + taxaMensal(12), 12) - 1).toBeCloseTo(0.12, 10);
    expect(taxaMensal(0)).toBe(0);
  });

  it("Price: parcela bate com PMT = P·i/(1−(1+i)^−n); SAC decresce e paga menos juros", () => {
    const r = simularFinanciamento({ valorImovel: 300000, entradaValor: 60000,
      taxaJurosAnualPercentual: 10.5, prazoMeses: 360 });
    const P = 240000, i = taxaMensal(10.5), n = 360;
    const pmt = (P * i) / (1 - Math.pow(1 + i, -n));
    expect(r.valorFinanciado).toBe(P);
    expect(r.price.parcelaConstante).toBeCloseTo(pmt, 1);
    expect(r.price.primeiraParcela).toBe(r.price.ultimaParcela);
    expect(r.price.jurosTotais).toBeCloseTo(pmt * n - P, 0);
    expect(r.sac.parcelaConstante).toBeNull();
    expect(r.sac.primeiraParcela).toBeGreaterThan(r.sac.ultimaParcela);
    // SAC: primeira = P/n + P·i; última = P/n + (P/n)·i
    expect(r.sac.primeiraParcela).toBeCloseTo(P / n + P * i, 1);
    expect(r.sac.ultimaParcela).toBeCloseTo(P / n + (P / n) * i, 1);
    expect(r.sac.jurosTotais).toBeLessThan(r.price.jurosTotais);
    expect(r.price.custoTotalAquisicao).toBeCloseTo(60000 + r.price.totalParcelas, 1);
  });

  it("taxa zero: sem juros, parcela = principal/prazo nos dois sistemas", () => {
    const r = simularFinanciamento({ valorImovel: 120000, entradaValor: 20000,
      taxaJurosAnualPercentual: 0, prazoMeses: 100 });
    expect(r.price.parcelaConstante).toBe(1000);
    expect(r.price.jurosTotais).toBe(0);
    expect(r.sac.jurosTotais).toBe(0);
    expect(r.sac.primeiraParcela).toBe(1000);
  });

  it("comparação com aluguel: total com reajuste anual e diferenças rotuladas", () => {
    const r = simularFinanciamento({ valorImovel: 200000, entradaValor: 50000,
      taxaJurosAnualPercentual: 0, prazoMeses: 24, aluguelMensal: 1500,
      reajusteAluguelAnualPercentual: 10, custosAquisicao: 10000 });
    // 12×1500 + 12×1650 = 37800; aquisição = 50000+10000+150000 = 210000
    expect(r.comparacaoAluguel?.totalAluguelNoPrazo).toBe(37800);
    expect(r.comparacaoAluguel?.diferencaPriceMenosAluguel).toBe(210000 - 37800);
    expect(r.comparacaoAluguel?.nota).toMatch(/não forma patrimônio/);
    expect(r.comparacaoAluguel?.nota).toMatch(/NÃO é presumida/);
  });

  it("sem aluguel informado, sem comparação inventada; aviso anti-promessa presente", () => {
    const r = simularFinanciamento({ valorImovel: 200000, entradaValor: 50000,
      taxaJurosAnualPercentual: 9, prazoMeses: 240 });
    expect(r.comparacaoAluguel).toBeNull();
    expect(r.status).toBe("simulacao");
    expect(r.aviso).toMatch(/não é proposta de banco/);
    expect(r.aviso).toMatch(/não promete aprovação/);
  });

  it("recusa entrada ≥ valor, prazo fora de 1–420 e taxa negativa", () => {
    expect(validarEntradaFinanciamento({ valorImovel: 100, entradaValor: 100,
      taxaJurosAnualPercentual: 10, prazoMeses: 12 }).join(" ")).toMatch(/entradaValor/);
    expect(() => simularFinanciamento({ valorImovel: 100000, entradaValor: 0,
      taxaJurosAnualPercentual: 10, prazoMeses: 421 })).toThrow(/prazoMeses/);
    expect(() => simularFinanciamento({ valorImovel: 100000, entradaValor: 0,
      taxaJurosAnualPercentual: -1, prazoMeses: 12 })).toThrow(/taxaJuros/);
  });
});
