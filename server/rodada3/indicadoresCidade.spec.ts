// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  CATALOGO_INDICADORES,
  compararIndicadores,
  parseIndicadoresCsv,
  rankingIndicador,
  validarIndicador,
  type IndicadorCidade,
} from "./indicadoresCidade";
import type { FonteOficial } from "./fonte";

const FONTE: FonteOficial = {
  nome: "INEP — IDEB (fixture de teste)",
  url: "https://www.gov.br/inep/pt-br",
  coletadoEm: "2026-12-12",
};
const IDEB = CATALOGO_INDICADORES.find((c) => c.id === "ideb-anos-iniciais")!;

function ideb(municipio: string, ibge: string, ano: number, valor: number): IndicadorCidade {
  return {
    codigoIbge: ibge,
    municipioNome: municipio,
    uf: "SP",
    area: IDEB.area,
    indicadorId: IDEB.id,
    indicadorNome: IDEB.nome,
    ano,
    valor,
    unidade: IDEB.unidade,
    definicao: IDEB.definicao,
    orgao: IDEB.orgao,
    fonte: FONTE,
  };
}

describe("indicadores por cidade (item 14)", () => {
  it("valida IBGE, unidade do catálogo e fonte oficial", () => {
    expect(validarIndicador(ideb("Cidade A", "3550308", 2023, 6.1))).toEqual([]);
    expect(validarIndicador(ideb("Cidade A", "123", 2023, 6.1)).join(" ")).toMatch(/IBGE/);
    expect(validarIndicador({ ...ideb("Cidade A", "3550308", 2023, 6.1), unidade: "%" }).join(" ")).toMatch(/unidade/);
  });

  it("comparação mesmo indicador/ano calcula diferença e percentual", () => {
    const c = compararIndicadores(ideb("A", "3550308", 2023, 6), ideb("B", "3509502", 2023, 5));
    expect(c.comparavel).toBe(true);
    if (c.comparavel) {
      expect(c.diferenca).toBe(1);
      expect(c.diferencaPercentualSobreB).toBeCloseTo(20);
    }
  });

  it("anos diferentes NÃO comparam, com motivo explícito", () => {
    const c = compararIndicadores(ideb("A", "3550308", 2023, 6), ideb("B", "3509502", 2021, 5));
    expect(c.comparavel).toBe(false);
    if (!c.comparavel) expect(c.motivos.join(" ")).toMatch(/anos diferentes/);
  });

  it("indicadores diferentes não comparam; base zero não inventa percentual", () => {
    const mortalidade: IndicadorCidade = {
      ...ideb("A", "3550308", 2023, 6),
      area: "saude",
      indicadorId: "mortalidade-infantil",
      indicadorNome: "Mortalidade infantil",
      unidade: "óbitos por mil nascidos vivos",
      definicao: CATALOGO_INDICADORES.find((x) => x.id === "mortalidade-infantil")!.definicao,
      orgao: "DataSUS",
    };
    expect(compararIndicadores(ideb("A", "3550308", 2023, 6), mortalidade).comparavel).toBe(false);
    const zero = compararIndicadores(ideb("A", "3550308", 2023, 6), ideb("B", "3509502", 2023, 0));
    if (zero.comparavel) expect(zero.diferencaPercentualSobreB).toBeNull();
  });

  it("ranking recusa conjunto misto e ordena conjunto comparável", () => {
    expect(rankingIndicador([ideb("A", "3550308", 2023, 6), ideb("B", "3509502", 2021, 5)]).ok).toBe(false);
    const r = rankingIndicador([ideb("B", "3509502", 2023, 5), ideb("A", "3550308", 2023, 6)]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ordenados[0].municipioNome).toBe("A");
  });

  it("parser CSV usa definição/unidade do catálogo e rejeita linha inválida", () => {
    const csv = [
      "ibge;municipio;uf;indicador;ano;valor",
      "3550308;Cidade A;SP;ideb-anos-iniciais;2023;6,1",
      "123;Cidade B;SP;ideb-anos-iniciais;2023;5,0",
    ].join("\n");
    const { indicadores, rejeitados } = parseIndicadoresCsv(csv, FONTE);
    expect(indicadores).toHaveLength(1);
    expect(indicadores[0]).toMatchObject({ valor: 6.1, unidade: "índice de 0 a 10", orgao: "INEP" });
    expect(rejeitados).toBe(1);
  });
});
