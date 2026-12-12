// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { AnpPrecoMunicipio } from "./anpPrecos";
import { casarMunicipiosAnp, normalizarNomeMunicipio, parseMunicipiosIbge } from "./combustivelCasamento";

const agregado = (uf: string, municipioNomeAnp: string): AnpPrecoMunicipio => ({
  uf,
  municipioNomeAnp,
  produto: "GASOLINA",
  unidade: "R$ / litro",
  semanaInicio: "2026-11-23",
  coletas: 3,
  precoMedio: 6.2,
  precoMinimo: 6,
  precoMaximo: 6.4,
  primeiraColeta: "2026-11-24",
  ultimaColeta: "2026-11-25",
});

// Fixture sintética: ids/nomes de teste, não são a lista oficial do IBGE.
const IBGE_SP = [
  { id: 3550308, nome: "São Paulo" },
  { id: 3509502, nome: "Campinas" },
  { id: 3599999, nome: "Santa Rita" },
  { id: 3599998, nome: "Santa Rita" },
];

describe("normalizarNomeMunicipio", () => {
  it("remove acento, caixa e espaços extras (mesma regra da camada local)", () => {
    expect(normalizarNomeMunicipio("  SAO   PAULO ")).toBe(normalizarNomeMunicipio("São Paulo"));
    expect(normalizarNomeMunicipio(null)).toBe("");
  });
});

describe("casarMunicipiosAnp", () => {
  it("casa por nome normalizado dentro da UF e devolve o código IBGE", () => {
    const { casados, naoCasados } = casarMunicipiosAnp(
      [agregado("SP", "SAO PAULO"), agregado("SP", "CAMPINAS")],
      new Map([["SP", IBGE_SP]]),
    );
    expect(naoCasados).toEqual([]);
    expect(casados[0]).toMatchObject({ municipioIbgeId: 3550308, municipioNomeIbge: "São Paulo", casamento: "nome-normalizado" });
  });

  it("não casa por semelhança vaga: nome divergente vai para o relatório", () => {
    const { casados, naoCasados } = casarMunicipiosAnp(
      [agregado("SP", "SAO PAULO DO NORTE"), agregado("SP", "SAO PAULO DO NORTE")],
      new Map([["SP", IBGE_SP]]),
    );
    expect(casados).toEqual([]);
    expect(naoCasados).toEqual([
      { uf: "SP", municipioNomeAnp: "SAO PAULO DO NORTE", motivo: "sem-correspondencia", agregados: 2 },
    ]);
  });

  it("homônimo normalizado na mesma UF é ambíguo e não vai para a UI", () => {
    const { casados, naoCasados } = casarMunicipiosAnp([agregado("SP", "SANTA RITA")], new Map([["SP", IBGE_SP]]));
    expect(casados).toEqual([]);
    expect(naoCasados[0]).toMatchObject({ motivo: "ambiguo" });
    expect(naoCasados[0].candidatos).toHaveLength(2);
  });

  it("UF sem lista do IBGE não é chutada", () => {
    const { naoCasados } = casarMunicipiosAnp([agregado("RJ", "RIO DE JANEIRO")], new Map([["SP", IBGE_SP]]));
    expect(naoCasados[0]).toMatchObject({ uf: "RJ", motivo: "uf-sem-lista-ibge" });
  });

  it("alias manual casa grafia divergente, mas alias fora da UF é inválido", () => {
    const aliases = [
      { uf: "SP", nomeAnpNormalizado: "sao paulo do norte", municipioIbgeId: 3550308, municipioNomeIbge: "São Paulo" },
      { uf: "SP", nomeAnpNormalizado: "cidade errada", municipioIbgeId: 3304557, municipioNomeIbge: "Rio de Janeiro" },
    ];
    const { casados, naoCasados } = casarMunicipiosAnp(
      [agregado("SP", "SAO PAULO DO NORTE"), agregado("SP", "CIDADE ERRADA")],
      new Map([["SP", IBGE_SP]]),
      aliases,
    );
    expect(casados).toHaveLength(1);
    expect(casados[0]).toMatchObject({ municipioIbgeId: 3550308, casamento: "alias-manual" });
    expect(naoCasados).toEqual([{ uf: "SP", municipioNomeAnp: "CIDADE ERRADA", motivo: "alias-invalido", agregados: 1 }]);
  });
});

describe("parseMunicipiosIbge", () => {
  it("extrai id/nome e descarta itens inválidos; formato inesperado é erro", () => {
    expect(parseMunicipiosIbge([{ id: 3550308, nome: "São Paulo" }, { id: "x", nome: 1 }, null])).toEqual([
      { id: 3550308, nome: "São Paulo" },
    ]);
    expect(() => parseMunicipiosIbge({})).toThrow(/formato esperado/);
    expect(() => parseMunicipiosIbge([])).toThrow(/não retornou/);
  });
});
