// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  classificarFalhaColeta,
  custoPorMinistro,
  montarJudiciario,
  parseComposicaoStfHtml,
  parseDecisoesJson,
  validarCustoEstrutura,
} from "./judiciario";
import { parseNumeroBr, urlOficial, type FonteOficial } from "./fonte";

// Fixture sintética no formato observado da página oficial (nomes fictícios
// de teste, não composição real).
const FONTE: FonteOficial = {
  nome: "STF — Composição Atual (fixture de teste)",
  url: "https://portal.stf.jus.br/textos/verTexto.asp?servico=bibliotecaConsultaProdutoBibliotecaPastaMinistro&pagina=ComposicaoAtual",
  coletadoEm: "2026-12-12",
};

describe("fonte oficial", () => {
  it("aceita domínio oficial https e recusa notícia/http", () => {
    expect(urlOficial("https://portal.stf.jus.br/x")).toBe(true);
    expect(urlOficial("https://www.gov.br/inep")).toBe(true);
    expect(urlOficial("http://portal.stf.jus.br/x")).toBe(false);
    expect(urlOficial("https://g1.globo.com/noticia")).toBe(false);
  });
  it("número BR inválido vira null, não zero", () => {
    expect(parseNumeroBr("R$ 1.234,56")).toBe(1234.56);
    expect(parseNumeroBr("")).toBeNull();
    expect(parseNumeroBr("5.30")).toBeNull();
  });
});

describe("parseComposicaoStfHtml", () => {
  it("extrai nome e cargo; ignora texto corrido e duplicados", () => {
    const html = `
      <p>Ministro <strong>Exemplo Um</strong> (Presidente)</p>
      <p>Ministra <strong>Exemplo Dois</strong> (Vice-Presidente)</p>
      <p>Ministro <strong>Exemplo Três</strong> (Decano)</p>
      <p>Ministro <strong>Exemplo Quatro</strong></p>
      <p>Ministro <strong>Exemplo Um</strong> (Presidente)</p>
      <p>O Ministro relator votou pelo provimento do recurso extraordinário.</p>`;
    const ministros = parseComposicaoStfHtml(html, FONTE);
    expect(ministros.map((m) => [m.nome, m.cargo])).toEqual([
      ["Exemplo Um", "presidente"],
      ["Exemplo Dois", "vice-presidente"],
      ["Exemplo Três", "decano"],
      ["Exemplo Quatro", "ministro"],
    ]);
  });
});

describe("decisões relevantes", () => {
  it("critério 'outro' sem detalhe é rejeitado; com critério entra", () => {
    const { decisoes, rejeitadas } = parseDecisoesJson(
      [
        { classe: "ADI", numero: "0000", dataJulgamento: "2026-01-10", tema: "Tema da fonte", criterioRelevancia: "controle-concentrado" },
        { classe: "RE", numero: "1111", dataJulgamento: "2026-01-10", tema: "Sem critério", criterioRelevancia: "outro-registrado" },
        { classe: "HC", numero: "2222", dataJulgamento: "data-ruim", tema: "Data inválida", criterioRelevancia: "julgamento-de-autoridade" },
      ],
      "STF",
      FONTE,
    );
    expect(decisoes).toHaveLength(1);
    expect(rejeitadas).toBe(2);
  });
});

describe("custo de estrutura separado de pessoa", () => {
  const custo = {
    tribunal: "STF" as const,
    periodo: { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" },
    valor: 1000,
    escopo: "despesa executada (fixture)",
    fonte: FONTE,
  };
  it("custo válido passa; custo amarrado a ministro é recusado", () => {
    expect(validarCustoEstrutura(custo)).toEqual([]);
    expect(validarCustoEstrutura({ ...custo, ministro: "Exemplo Um" } as never).join(" ")).toMatch(/pessoa/);
  });
  it("custo por ministro não é calculado, com motivo", () => {
    expect(custoPorMinistro().status).toBe("nao-calculado");
    expect(custoPorMinistro().motivo).toMatch(/estrutura/);
  });
  it("montagem descarta registro sem fonte oficial e conta o descarte", () => {
    const resultado = montarJudiciario({
      ministros: [
        { nome: "Exemplo Um", tribunal: "STF", cargo: "ministro", fonte: FONTE },
        { nome: "Sem Fonte", tribunal: "STF", cargo: "ministro", fonte: { nome: "blog", url: "https://exemplo.com", coletadoEm: "2026-12-12" } },
      ],
      decisoes: [],
      custosEstrutura: [custo],
      lacunas: [classificarFalhaColeta({ tribunal: "STJ", statusHttp: 403 })],
    });
    expect(resultado.ministros).toHaveLength(1);
    expect(resultado.descartadosSemFonte).toBe(1);
    expect(resultado.custosEstrutura).toHaveLength(1);
    expect(resultado.lacunas[0].motivo).toMatch(/403/);
  });
});

describe("falha de coleta vira lacuna nomeada", () => {
  it("403 e página só-JS não viram lista vazia muda", () => {
    expect(classificarFalhaColeta({ tribunal: "STF", statusHttp: 403 }).motivo).toMatch(/não ausência de dado/);
    expect(classificarFalhaColeta({ tribunal: "STF", paginaSoJs: true }).motivo).toMatch(/JavaScript/);
  });
});
