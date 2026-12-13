import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CalculadoraImpostos, SimuladorFinanciamento, TempoDeslocamento } from "./Calculadoras";
import { ImovelBairro, QualidadeAr, TransitoCidade } from "./CidadeVida";

// Fixtures sintéticas de apresentação (não são dados reais).
const FONTE = { nome: "Fonte oficial de teste", url: "https://www.gov.br/teste",
  coletadoEm: "2026-12-12", natureza: "oficial" as const };

describe("componentes lista3/rodada2", () => {
  it("6 · impostos: labels acessíveis, resultado em faixa rotulado estimativa", async () => {
    const onEstimar = vi.fn(async () => ({ status: "estimativa" as const,
      aviso: "Estimativa em faixa, não é o imposto exato de ninguém.",
      premissas: ["faixa informada"], limitacoes: ["não separa ICMS"],
      componentesMensais: { folha: 750, consumo: { minimo: 300, maximo: 750 },
        patrimonio: 200, total: { minimo: 1250, maximo: 1700 } },
      totalAnual: { minimo: 15000, maximo: 20400 },
      percentualDaRenda: { minimo: 25, maximo: 34 },
      diasEquivalentesAno: { minimo: 91.25, maximo: 124.1 },
      parametros: [{ nome: "Consumo", valor: "10%–25%", origem: "parametro-do-usuario" }] }));
    render(<CalculadoraImpostos onEstimar={onEstimar} />);
    fireEvent.change(screen.getByLabelText(/Renda bruta mensal/), { target: { value: "5000" } });
    fireEvent.change(screen.getByLabelText(/alíquota efetiva do holerite/), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText(/Gasto mensal de consumo/), { target: { value: "3000" } });
    fireEvent.change(screen.getByLabelText(/mínimo estimado/), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText(/máximo estimado/), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /Estimar carga/ }));
    await waitFor(() => expect(screen.getByText(/não é o imposto exato/)).toBeTruthy());
    expect(screen.getByText(/25% a 34% da renda/)).toBeTruthy();
    expect(onEstimar).toHaveBeenCalledWith(expect.objectContaining({ rendaBrutaMensal: 5000 }));
  });

  it("7/9 · financiamento sem promessa de banco; tempo com premissas", async () => {
    const onSimular = vi.fn(async () => ({ status: "simulacao" as const,
      aviso: "Não é proposta de banco, não promete aprovação.", valorFinanciado: 240000,
      price: { primeiraParcela: 2100, ultimaParcela: 2100, parcelaConstante: 2100,
        jurosTotais: 516000, custoTotalAquisicao: 816000 },
      sac: { primeiraParcela: 2700, ultimaParcela: 675, parcelaConstante: null,
        jurosTotais: 380000, custoTotalAquisicao: 680000 },
      comparacaoAluguel: null, premissas: ["taxa informada"], limitacoes: ["seguros só se informados"] }));
    const onTempo = vi.fn(async () => ({ status: "estimativa" as const,
      aviso: "Estimativa sobre a rotina informada.", horasMes: 44, horasAno: 528,
      dias24hAno: 22, diasUteis8hAno: 66,
      premissas: ["22 dias úteis/mês × 12 meses/ano"], limitacoes: ["sem tempo real"] }));
    render(<><SimuladorFinanciamento onSimular={onSimular} /><TempoDeslocamento onEstimar={onTempo} /></>);
    fireEvent.change(screen.getByLabelText(/Valor do imóvel/), { target: { value: "300000" } });
    fireEvent.change(screen.getByLabelText(/Entrada \(R\$\)/), { target: { value: "60000" } });
    fireEvent.change(screen.getByLabelText(/Taxa de juros anual/), { target: { value: "10.5" } });
    fireEvent.change(screen.getByLabelText(/Prazo \(meses\)/), { target: { value: "360" } });
    fireEvent.click(screen.getByRole("button", { name: /Simular financiamento/ }));
    await waitFor(() => expect(screen.getByText(/não promete aprovação/)).toBeTruthy());
    expect(screen.getByText(/parcela decrescente/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Minutos de ida/), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText(/Minutos de volta/), { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: /Estimar tempo/ }));
    await waitFor(() => expect(screen.getByText(/528h\/ano/)).toBeTruthy());
    expect(screen.getByText(/22 dias úteis\/mês/)).toBeTruthy();
  });

  it("8/9/10 · lacunas honestas, contexto rotulado, ar sem índice inventado", () => {
    render(<>
      <ImovelBairro dados={{ status: "sem-pesquisa", registro: null,
        contextoCidade: { municipioNome: "Cidade Exemplo", uf: "SP", bairro: null,
          periodo: "2026-11", tipo: "aluguel", valorM2: 40, variacao12MesesPercentual: null,
          amostra: null, limitacao: "anúncios, não contratos",
          fonte: { ...FONTE, natureza: "pesquisa-identificada", metodologiaUrl: "https://www.fipe.org.br/m" } },
        nota: "índice de pesquisa",
        lacunas: [{ status: "sem-dado", motivo: "Sem índice para o bairro. Não estimamos por cidade vizinha." }] }} />
      <TransitoCidade dados={{ status: "sem-dado-oficial", registros: [], promessas: [],
        nota: "só fonte oficial",
        lacunas: [{ status: "sem-dado", motivo: "Sem dado oficial de trânsito importado." }] }} />
      <QualidadeAr dados={{ status: "sem-estacao", estacoesAtuais: [], ultimoConhecido: null,
        maxIdadeHoras: 24, nota: "classificação é da fonte",
        lacunas: [{ status: "sem-dado", motivo: "Sem estação oficial. Ausência não é índice zero." }] }} />
    </>);
    expect(screen.getByText(/Não estimamos por cidade vizinha/)).toBeTruthy();
    expect(screen.getByText(/Contexto da cidade — não é o valor do bairro/)).toBeTruthy();
    expect(screen.getByText(/Pesquisa identificada \(não é dado do governo\)/)).toBeTruthy();
    expect(screen.getByText(/Sem dado oficial de trânsito/)).toBeTruthy();
    expect(screen.getByText(/não é índice zero/)).toBeTruthy();
    expect(screen.queryByText(/índice 0\b/)).toBeNull();
  });
});
