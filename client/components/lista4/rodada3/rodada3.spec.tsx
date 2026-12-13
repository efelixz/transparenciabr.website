import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OrcamentoCidade } from "./OrcamentoCidade";
import { SaudeCidade, SaneamentoCidade } from "./IndicadoresCidadeLista4";
import { EducacaoCidade } from "./EducacaoCidade";
import { SegurancaCidade } from "./SegurancaCidade";

// FIXTURES FICTÍCIAS: nomes/valores abaixo não são reais.
const MUNICIPIO = { codigoIbge: "9999999", nome: "Cidade Fictícia", uf: "SP" };
const FONTE = { nome: "Órgão Oficial Fictício", url: "https://www.gov.br/ficticio", coletadoEm: "2026-12-13" };

describe("lista4 rodada3 — componentes com fórmula, lacuna e definição", () => {
  it("item 11: fórmula visível; sem total, sem percentual", () => {
    const bloco = {
      anexo: "RREO-Anexo 02", classificacao: "função de governo da despesa", coluna: "Coluna fictícia",
      totalOficialReais: null, rotuloTotalOficial: null, lacunas: [],
      parcelas: [{ rotulo: "Saúde", valorReais: 300, percentualDoTotal: null, formula: "100 × parcela ÷ total", lacuna: null }],
    };
    render(<OrcamentoCidade dados={{
      status: "parcial", ente: MUNICIPIO, ano: 2024, bimestre: 6,
      receita: { ...bloco, anexo: "RREO-Anexo 01", classificacao: "categoria econômica da receita", parcelas: [] },
      despesa: bloco, formula: "percentual = 100 × parcela ÷ total oficial do anexo",
      fonte: FONTE, limitacoes: ["Receita não tem função."], lacunas: [],
    }} />);
    expect(screen.getByText(/Fórmula: percentual = 100/)).toBeTruthy();
    expect(screen.getAllByText(/Sem percentual \(sem total oficial\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/receita não tem função/i).length).toBeGreaterThan(0);
  });

  it("itens 12 e 15: valor com definição; ausente é lacuna, não zero; atendido definido", () => {
    const dados = {
      status: "parcial", municipio: MUNICIPIO, ano: 2023, nota: "Ausência é lacuna, nunca zero.",
      lacunas: [],
      indicadores: [
        { indicadorId: "a", nome: "Cobertura fictícia", ano: 2023, valor: 91.2, unidade: "% da população",
          definicao: "Definição fictícia.", oQueContaComoAtendido: "Conta como atendido quem está ligado à rede.",
          fonte: FONTE, lacuna: null },
        { indicadorId: "b", nome: "Esgoto fictício", ano: 2023, valor: null, unidade: "% da população",
          definicao: "Definição fictícia.", fonte: null,
          lacuna: { status: "sem-dado", motivo: "Sem dado para Cidade Fictícia/SP (IBGE 9999999) em 2023 — não é 0%." } },
      ],
    };
    const { rerender } = render(<SaudeCidade dados={dados} />);
    expect(screen.getByText(/91,2 % da população/)).toBeTruthy();
    expect(screen.getByText(/Sem dado oficial \(lacuna, não zero\)/)).toBeTruthy();
    rerender(<SaneamentoCidade dados={dados} />);
    expect(screen.getByText(/Conta como atendido/)).toBeTruthy();
    expect(screen.getByText(/não é 0%/)).toBeTruthy();
  });

  it("item 13: IDEB do ano sem divulgação é lacuna bianual, série só observada", () => {
    render(<EducacaoCidade dados={{
      status: "parcial", municipio: MUNICIPIO, anoPedido: 2022,
      etapa: "anos-iniciais-fundamental", rede: "municipal", ideb: null,
      serieIdebObservada: [{ ano: 2023, valor: 5.8, etapa: "anos-iniciais-fundamental", rede: "municipal",
        unidade: "índice de 0 a 10", definicao: "IDEB fictício.", fonte: FONTE }],
      matricula: null, lacunas: [], limitacoes: ["IDEB é bianual."],
    }} />);
    expect(screen.getByText(/IDEB é bianual — não interpolamos/)).toBeTruthy();
    expect(screen.getByText("2023")).toBeTruthy();
    expect(screen.getByText(/IDEB de 2022/)).toBeTruthy(); // ano pedido sem nota, fora da série
  });

  it("item 14: sem ranking; taxa ausente sem população do mesmo ano", () => {
    render(<SegurancaCidade dados={{
      status: "parcial", municipio: MUNICIPIO, ano: 2024, ranking: null,
      notaRanking: "Não ordenamos cidades nem criamos ranking de segurança.",
      lacunas: [],
      indicadores: [{ indicadorId: "x", nome: "Ocorrências fictícias", ano: 2024,
        periodoRotulo: "janeiro a dezembro de 2024", definicao: "Definição fictícia.",
        ocorrencias: 50, taxaPor100Mil: null, formulaTaxa: "100.000 × ocorrências ÷ população",
        fonte: FONTE, lacunas: [] }],
    }} />);
    expect(screen.getByText(/Não ordenamos cidades/)).toBeTruthy();
    expect(screen.getByText(/Taxa por habitante não calculada/)).toBeTruthy();
    expect(screen.queryByText(/mais violenta|ranking de cidades/i)).toBeNull();
  });
});
