import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  AlertaAditivos, ContratoExplicado, PrecoReferencia, RankingEmpresasCidade, RastroDoReal,
} from "./DinheiroPublico";

// Fixtures sintéticas de apresentação (não são dados reais).
const FONTE = { nome: "PNCP", url: "https://pncp.gov.br/app/contratos/teste", coletadoEm: "2026-12-12" };
const NOTA_NEUTRA = "Não declara irregularidade: aditivo pode ter previsão legal.";

describe("componentes lista4/rodada1", () => {
  it("1 · rastro: etapa sem documento nomeada, entrega não afirmada", () => {
    render(<RastroDoReal dados={{ status: "ok", titulo: "Obra X", registrosDescartados: 0,
      lacunas: [], nota: "Etapa sem documento é lacuna nomeada.",
      etapas: [
        { tipo: "origem", rotulo: "Origem (emenda/dotação)", status: "documentada", totalEtapa: 500000,
          lacuna: null, registros: [{ descricao: "Emenda de teste", valor: 500000, data: "2026-02-01", fonte: FONTE }] },
        { tipo: "entrega", rotulo: "Entrega", status: "sem-documento", totalEtapa: null, registros: [],
          lacuna: "Sem documento oficial de entrega nesta base: não afirmamos que foi entregue." },
      ] }} />);
    expect(screen.getByText(/não afirmamos que foi entregue/)).toBeTruthy();
    expect(screen.getAllByText(/R\$\s?500\.000,00/)).toHaveLength(2); // registro + total da etapa
    expect(screen.queryByText(/entrega realizada/i)).toBeNull();
  });

  it("2 · contrato: campo ausente aparece como lacuna, nunca R$ 0", () => {
    render(<ContratoExplicado dados={{ status: "ok", problemas: [], resumoSimples: "Resumo de teste.",
      campos: [{ rotulo: "Valor original", valor: null, lacuna: "Valor original não consta (lacuna, não é R$ 0)." }],
      aditivos: { quantidade: null, totalAcrescimos: null, totalSupressoes: null, itens: [],
        lacuna: "Aditivos desconhecidos nesta coleta." },
      fonte: FONTE, linkFonte: FONTE.url, lacunas: [], nota: "Não afirma entrega." }} />);
    expect(screen.getByText(/Valor original:/)).toBeTruthy();
    expect(screen.getByText(/Sem dado \(lacuna: Valor original não consta/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /registro oficial \(PNCP\)/ })).toBeTruthy();
  });

  it("3 · alerta: fórmula visível e nota sem declarar irregularidade", () => {
    render(<AlertaAditivos dados={{ status: "ok", limiarPercentual: 25,
      formula: "percentual líquido = (acréscimos − supressões) ÷ valor original × 100; alerta quando > 25%.",
      alertas: [{ idPncp: "a", numeroContrato: "001/2026", orgaoNome: "Prefeitura", empresaNome: "Empresa A",
        objeto: null, valorOriginal: 100000, totalAcrescimos: 30000, totalSupressoes: 0,
        percentualLiquido: 30, quantidadeAditivos: 1, fonte: FONTE }],
      contratosAvaliados: 1, naoCalculados: [], lacunas: [], nota: NOTA_NEUTRA }} />);
    expect(screen.getByText(/Fórmula: percentual líquido/)).toBeTruthy();
    expect(screen.getByText(/percentual líquido 30%/)).toBeTruthy();
    expect(screen.getByText(/Não declara irregularidade/)).toBeTruthy();
  });

  it("4 · ranking: metodologia, empate sinalizado; sem dado = lacuna", () => {
    const { rerender } = render(<RankingEmpresasCidade dados={{ status: "ok",
      municipioNome: "Teste", uf: "SP", ano: 2026, metodologia: "Soma PNCP 2026.",
      contratosConsiderados: 2, contratosSemValor: 0, lacunas: [], nota: "Cobertura pode mudar a ordem.",
      ranking: [
        { posicao: 1, empate: true, empresaNome: "Empresa A", totalContratos: 300000, quantidadeContratos: 2, fontes: [FONTE] },
        { posicao: 1, empate: true, empresaNome: "Empresa B", totalContratos: 300000, quantidadeContratos: 1, fontes: [FONTE] },
      ] }} />);
    expect(screen.getByText(/Metodologia: Soma PNCP/)).toBeTruthy();
    expect(screen.getAllByText(/empate no total/)).toHaveLength(2);
    rerender(<RankingEmpresasCidade dados={{ status: "sem-dado", municipioNome: "Teste", uf: "SP",
      ano: 2026, metodologia: "Soma PNCP 2026.", contratosConsiderados: 0, contratosSemValor: 0,
      ranking: [], nota: "Nota.", lacunas: [{ status: "sem-dado", motivo: "Sem contrato oficial coletado; ausência não é total zero." }] }} />);
    expect(screen.getByText(/ausência não é total zero/)).toBeTruthy();
  });

  it("5 · preço: mediana com amostra/critério; amostra insuficiente sem mediana", () => {
    const base = { criterioComparabilidade: "Mesmo código CAT-1, unidade kg.",
      periodo: { inicio: "2026-01-01", fim: "2026-06-30" }, amostraMinima: 5,
      fontes: [FONTE], lacunas: [], limitacoes: ["Qualidade pode diferir."],
      nota: "Não conclui nada sobre o preço ser justo ou indevido." };
    const { rerender } = render(<PrecoReferencia dados={{ ...base, status: "ok", amostra: 5,
      mediana: 10, minimo: 8, maximo: 12,
      desvio: { precoComparado: 13, percentualEmRelacaoAMediana: 30,
        leitura: "Preço comparado 30% acima da mediana da amostra." } }} />);
    expect(screen.getByText(/Critério de comparabilidade/)).toBeTruthy();
    expect(screen.getByText(/30% acima da mediana/)).toBeTruthy();
    expect(screen.queryByText(/superfatur/i)).toBeNull();
    rerender(<PrecoReferencia dados={{ ...base, status: "amostra-insuficiente", amostra: 2,
      mediana: null, minimo: null, maximo: null, desvio: null,
      lacunas: [{ status: "nao-calculado", motivo: "Amostra abaixo do mínimo: mediana não calculada." }] }} />);
    expect(screen.getByText(/mediana não calculada/)).toBeTruthy();
    expect(screen.queryByText(/Mediana:/)).toBeNull();
  });
});
