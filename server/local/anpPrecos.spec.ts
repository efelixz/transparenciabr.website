// @vitest-environment node
import { describe, expect, it } from "vitest";
import { agregarAnpPorMunicipio, parseAnpCsv } from "./anpPrecos";

// Fixture sintética no formato publicado pela ANP (16 colunas, ";", BOM,
// decimal com vírgula, data dd/mm/aaaa). Preços e revendas são de teste,
// não são coleta real de nenhum posto.
const CABECALHO =
  "Regiao - Sigla;Estado - Sigla;Municipio;Revenda;CNPJ da Revenda;Nome da Rua;Numero Rua;Complemento;Bairro;Cep;Produto;Data da Coleta;Valor de Venda;Valor de Compra;Unidade de Medida;Bandeira";
const linha = (municipio: string, produto: string, data: string, venda: string, unidade = "R$ / litro") =>
  `SE;SP;${municipio};POSTO DE TESTE;00.000.000/0001-00;RUA TESTE;1;;CENTRO;01000-000;${produto};${data};${venda};;${unidade};BRANCA`;

const CSV = [
  CABECALHO,
  linha("SAO PAULO", "GASOLINA", "24/11/2026", "6,00"),
  linha("SAO PAULO", "GASOLINA", "25/11/2026", "6,40"),
  linha("SAO PAULO", "ETANOL", "25/11/2026", "4,20"),
  linha("CAMPINAS", "GASOLINA", "25/11/2026", "6,10"),
  linha("SAO PAULO", "GASOLINA", "01/12/2026", "6,50"),
  linha("SAO PAULO", "GASOLINA", "32/13/2026", "6,50"), // data inválida: descarta
  linha("SAO PAULO", "GASOLINA", "25/11/2026", ""), // sem preço: descarta, não vira zero
].join("\r\n");

describe("parseAnpCsv", () => {
  it("lê o formato da ANP com BOM, decimal com vírgula e Valor de Compra vazio como null", () => {
    const { linhas, descartadas } = parseAnpCsv(`﻿${CSV}`);
    expect(linhas).toHaveLength(5);
    expect(descartadas).toBe(2);
    expect(linhas[0]).toMatchObject({
      uf: "SP",
      municipioNomeAnp: "SAO PAULO",
      produto: "GASOLINA",
      dataColeta: "2026-11-24",
      valorVenda: 6,
      valorCompra: null,
      unidade: "R$ / litro",
    });
  });

  it("para se o cabeçalho mudar, em vez de adivinhar colunas", () => {
    expect(() => parseAnpCsv("a;b;c\n1;2;3")).toThrow(/coluna esperada/);
    expect(() => parseAnpCsv("")).toThrow(/vazio/);
  });
});

describe("agregarAnpPorMunicipio", () => {
  it("agrega por município, produto, unidade e semana, com nº de coletas da amostra", () => {
    const { linhas } = parseAnpCsv(CSV);
    const agregados = agregarAnpPorMunicipio(linhas);
    const gasolinaSpSemana1 = agregados.find(
      (item) => item.municipioNomeAnp === "SAO PAULO" && item.produto === "GASOLINA" && item.semanaInicio === "2026-11-23",
    );
    expect(gasolinaSpSemana1).toMatchObject({
      coletas: 2,
      precoMedio: 6.2,
      precoMinimo: 6,
      precoMaximo: 6.4,
      primeiraColeta: "2026-11-24",
      ultimaColeta: "2026-11-25",
    });
    // Etanol e semana seguinte não se misturam com a gasolina da semana 1.
    expect(agregados).toHaveLength(4);
    expect(agregados.some((item) => item.produto === "ETANOL" && item.coletas === 1)).toBe(true);
  });
});
