import { describe, expect, it } from "vitest";
import {
  classificarDestino,
  parsePortalEmendasApiJson,
  parsePortalEmendasCsvRows,
  portalMoneyToCents,
  resumirEmendas,
} from "./emendas";

const FONTE = "https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/2026";

// Fixture fiel às colunas oficiais do CSV do Portal da Transparência.
const linhasCsv = [
  {
    "Ano da Emenda": "2026",
    "Código da Emenda": "202612340001",
    "Tipo de Emenda": "Emenda Individual - Transferências com Finalidade Definida",
    "Autor da Emenda": "MARIA EXEMPLO",
    "Número da emenda": "0001",
    "Localidade de aplicação do recurso": "CAMPINAS - SP",
    "Código Função": "10",
    "Nome Função": "Saúde",
    "Código Subfunção": "302",
    "Nome Subfunção": "Assistência hospitalar e ambulatorial",
    "Valor Empenhado": "1.000.000,00",
    "Valor Liquidado": "800.000,00",
    "Valor Pago": "750.000,50",
    "Valor Restos A Pagar Inscritos": "250.000,00",
    "Valor Restos A Pagar Cancelados": "0,00",
    "Valor Restos A Pagar Pagos": "10.000,00",
  },
  {
    "Ano da Emenda": "2026",
    "Código da Emenda": "202612340002",
    "Tipo de Emenda": "Emenda de Bancada",
    "Autor da Emenda": "BANCADA DE SÃO PAULO",
    "Número da emenda": "0002",
    "Localidade de aplicação do recurso": "MÚLTIPLO",
    "Nome Função": "Transporte",
    "Nome Subfunção": "Transporte rodoviário",
    "Valor Empenhado": "2.000.000,00",
    "Valor Liquidado": "0,00",
    "Valor Pago": "0,00",
    "Valor Restos A Pagar Inscritos": "2.000.000,00",
    "Valor Restos A Pagar Cancelados": "0,00",
    "Valor Restos A Pagar Pagos": "0,00",
  },
  {
    "Ano da Emenda": "2026",
    "Código da Emenda": "202612340003",
    "Tipo de Emenda": "Emenda Individual",
    "Autor da Emenda": "JOÃO EXEMPLO",
    "Número da emenda": "0003",
    "Localidade de aplicação do recurso": "SP",
    "Nome Função": "Educação",
    "Valor Empenhado": "",
    "Valor Pago": "inválido",
  },
];

describe("emendas Portal da Transparência (CSV oficial)", () => {
  it("parseia autor, destino municipal, função e execução em centavos", () => {
    const emendas = parsePortalEmendasCsvRows(linhasCsv as unknown as Record<string, string>[], FONTE);
    expect(emendas).toHaveLength(3);
    expect(emendas[0]).toMatchObject({
      codigo: "202612340001",
      autorNome: "MARIA EXEMPLO",
      destinoTipo: "municipio",
      municipio: "CAMPINAS",
      uf: "SP",
      funcao: "Saúde",
      empenhadoCents: 100_000_000,
      pagoCents: 75_000_050,
      orgaoExecutor: null,
    });
  });

  it("localidade múltipla não é repartida; UF sozinha é destino uf", () => {
    const emendas = parsePortalEmendasCsvRows(linhasCsv as unknown as Record<string, string>[], FONTE);
    expect(emendas[1]).toMatchObject({ destinoTipo: "multiplo", municipio: null, uf: null });
    expect(emendas[2]).toMatchObject({ destinoTipo: "uf", municipio: null, uf: "SP" });
  });

  it("valor inválido/ausente vira null, nunca zero", () => {
    const emendas = parsePortalEmendasCsvRows(linhasCsv as unknown as Record<string, string>[], FONTE);
    expect(emendas[2].empenhadoCents).toBeNull();
    expect(emendas[2].pagoCents).toBeNull();
    expect(portalMoneyToCents("1.234,56")).toBe(123456);
    expect(portalMoneyToCents(1234.56)).toBe(123456);
    expect(portalMoneyToCents("abc")).toBeNull();
    expect(portalMoneyToCents(null)).toBeNull();
  });

  it("resumo separa etapas, não soma execução e declara lacunas", () => {
    const resumo = resumirEmendas(parsePortalEmendasCsvRows(linhasCsv as unknown as Record<string, string>[], FONTE));
    expect(resumo.execucao.empenhadoCents).toBe(300_000_000);
    expect(resumo.execucao.pagoCents).toBe(75_000_050);
    expect(resumo.execucao.percentualPagoSobreEmpenhado).toBe(25);
    expect(resumo.execucao.registrosSemValor).toBe(1);
    expect(resumo.porDestino[0].destino).toBe("CAMPINAS - SP");
    expect(resumo.lacunas.join(" ")).toMatch(/não devem ser somados/);
    expect(resumo.lacunas.join(" ")).toMatch(/Órgão executor não consta/);
    expect(resumo.lacunas.join(" ")).toMatch(/não são repartidas/);
  });
});

describe("emendas Portal (API JSON)", () => {
  it("aceita campos camelCase da API de dados", () => {
    const emendas = parsePortalEmendasApiJson(
      [
        {
          codigoEmenda: "202512340001",
          ano: 2025,
          tipoEmenda: "Emenda Individual",
          autor: "MARIA EXEMPLO",
          numeroEmenda: "0001",
          localidadeDoGasto: "BELO HORIZONTE - MG",
          funcao: "Saúde",
          subfuncao: "Atenção básica",
          valorEmpenhado: 500000,
          valorLiquidado: 400000,
          valorPago: 400000,
          valorRestoInscrito: 100000,
        },
      ],
      "https://api.portaldatransparencia.gov.br/api-de-dados/emendas",
    );
    expect(emendas[0]).toMatchObject({ municipio: "BELO HORIZONTE", uf: "MG", pagoCents: 40_000_000 });
  });

  it("classifica nacional e não informado sem inventar município", () => {
    expect(classificarDestino("NACIONAL").destinoTipo).toBe("nacional");
    expect(classificarDestino(null).destinoTipo).toBe("nao_informado");
    expect(classificarDestino("CIDADE SEM UF").municipio).toBeNull();
  });
});
