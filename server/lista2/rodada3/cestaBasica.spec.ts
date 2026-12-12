import { describe, expect, it } from "vitest";
import { consultarCesta, parseCestaCsv, type RegistroCesta } from "./cestaBasica";
import type { FonteIdentificada } from "./fonte";

// Fixtures sintéticas (não são valores de pesquisa real).
const DIEESE: FonteIdentificada = { nome: "DIEESE — Pesquisa Nacional da Cesta Básica (fixture)",
  url: "https://www.dieese.org.br/analisecestabasica/", metodologiaUrl: "https://www.dieese.org.br/metodologia",
  coletadoEm: "2026-12-12", natureza: "pesquisa-identificada" };
const GOV: FonteIdentificada = { nome: "Decreto do salário mínimo (fixture)",
  url: "https://www.gov.br/planalto/", coletadoEm: "2026-12-12", natureza: "oficial" };
const reg = (periodo: string, valorTotal: number): RegistroCesta => ({
  municipioNome: "São Paulo", uf: "SP", periodo, valorTotal, fonte: DIEESE,
  itens: [{ nome: "Arroz", quantidade: 3, unidade: "kg", precoMedio: null }] });

describe("item 13 · cesta básica", () => {
  it("cidade sem pesquisa = lacuna, nunca estimativa pela capital", () => {
    const r = consultarCesta([reg("2026-10", 900)], [], { municipioNome: "Campinas", uf: "SP" });
    expect(r.status).toBe("sem-pesquisa");
    expect(r.registro).toBeNull();
    expect(r.lacunas[0].motivo).toMatch(/Não estimamos/);
  });
  it("variação mesmo fonte/cidade; salário só do mesmo período oficial", () => {
    const registros = [reg("2026-09", 800), reg("2026-10", 880)];
    const ok = consultarCesta(registros, [{ periodo: "2026-10", valor: 1600, fonte: GOV }],
      { municipioNome: "São Paulo", uf: "SP" });
    expect(ok.variacaoMesAnteriorPercentual).toBe(10);
    expect(ok.comparacaoSalarioMinimo?.percentualDoSalario).toBe(55);
    const periodoErrado = consultarCesta(registros, [{ periodo: "2026-09", valor: 1600, fonte: GOV }],
      { municipioNome: "São Paulo", uf: "SP" });
    expect(periodoErrado.comparacaoSalarioMinimo).toBeNull();
  });
  it("pesquisa sem metodologia ou fora da lista identificada não entra; CSV descarta inválida", () => {
    const semMetodologia = { ...reg("2026-10", 900), fonte: { ...DIEESE, metodologiaUrl: undefined } };
    expect(consultarCesta([semMetodologia], [], { municipioNome: "São Paulo", uf: "SP" }).status).toBe("sem-pesquisa");
    const { registros, descartadas } = parseCestaCsv(
      "municipio;uf;periodo;valor_total\nSão Paulo;SP;2026-10;900,00\nX;SP;2026-13;1,00",
      reg("2026-10", 1).itens, DIEESE);
    expect(registros).toHaveLength(1);
    expect(descartadas).toBe(1);
  });
});
