/**
 * Receita-base de um estado a partir do RREO carregado do SICONFI.
 * Usa a receita arrecadada até o bimestre informado (coluna "Até o Bimestre (c)")
 * da conta ReceitasExcetoIntraOrcamentarias. É um valor acumulado no ano, não uma
 * projeção anual.
 */
export const REVENUE_ACCOUNT = "ReceitasExcetoIntraOrcamentarias";
export const REVENUE_COLUMN = "Até o Bimestre (c)";

export interface RevenueBaseline {
  ibgeCode: number;
  year: number;
  period: number;
  revenueBrl: number;
  source: string;
}

export const REVENUE_SOURCE = "SICONFI/Tesouro Nacional, RREO Anexo 01, receitas arrecadadas até o bimestre.";

export function validateBaselineQuery(input: { ibgeCode: number; year: number; period: number }) {
  if (!Number.isInteger(input.ibgeCode) || input.ibgeCode < 11 || input.ibgeCode > 53) throw new RangeError("UF inválida.");
  if (!Number.isInteger(input.year) || input.year < 2024 || input.year > 2026) throw new RangeError("Exercício disponível: 2024 a 2026.");
  if (!Number.isInteger(input.period) || input.period < 1 || input.period > 6) throw new RangeError("Bimestre deve estar entre 1 e 6.");
}
