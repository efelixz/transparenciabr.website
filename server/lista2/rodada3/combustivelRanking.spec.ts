import { describe, expect, it } from "vitest";
import { parseAnpCsvPostos, rankingCombustivel, type AgregadoMunicipio } from "./combustivelRanking";

// Fixtures sintéticas (não são preços reais).
const ag = (m: string, medio: number, coletas: number, semana = "2026-12-07"): AgregadoMunicipio => ({
  uf: "SP", municipioNomeAnp: m, produto: "GASOLINA", unidade: "R$/litro", semanaInicio: semana,
  coletas, precoMedio: medio, precoMinimo: medio - 0.2, precoMaximo: medio + 0.2,
  primeiraColeta: semana, ultimaColeta: semana });

describe("item 12 · combustível mais barato", () => {
  it("ranking da mesma semana, diferença p/ média ponderada, amostra pequena rotulada", () => {
    const r = rankingCombustivel([ag("A", 6, 100), ag("B", 5, 3), ag("C", 9, 100, "2026-11-30")],
      { produto: "GASOLINA", uf: "SP" });
    expect(r.semanaInicio).toBe("2026-12-07");
    expect(r.ranking.map((x) => x.municipioNomeAnp)).toEqual(["B", "A"]);
    expect(r.ranking[0].amostraPequena).toBe(true);
    expect(r.ranking[0].diferencaParaMediaSemana).toBeLessThan(0);
    expect(r.mediaSemanaPonderada).toBeCloseTo((600 + 15) / 103, 4);
  });
  it("sem agregado = lacuna; posto só quando a fonte traz revenda", () => {
    expect(rankingCombustivel([], { produto: "GASOLINA" }).status).toBe("sem-dados");
    const csv = ["Estado - Sigla;Municipio;Revenda;Bairro;Produto;Data da Coleta;Valor de Venda;Valor de Compra;Unidade de Medida;Bandeira",
      "SP;SAO PAULO;Posto Exemplo;Centro;GASOLINA;07/12/2026;5,49;;R$/litro;BRANCA",
      "SP;SAO PAULO;;Centro;GASOLINA;07/12/2026;9,99;;R$/litro;BRANCA"].join("\n");
    const { postos, lacuna } = parseAnpCsvPostos(csv);
    expect(lacuna).toBeNull();
    expect(postos).toHaveLength(1);
    expect(postos[0]).toMatchObject({ nome: "Posto Exemplo", preco: 5.49, dataColeta: "2026-12-07" });
    expect(JSON.stringify(postos)).not.toMatch(/cnpj/i);
    const semRevenda = parseAnpCsvPostos(csv.replace("Revenda;", "Loja;"));
    expect(semRevenda.postos).toEqual([]);
    expect(semRevenda.lacuna?.motivo).toMatch(/não traz a revenda/);
  });
});
