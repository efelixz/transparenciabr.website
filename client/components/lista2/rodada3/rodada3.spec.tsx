import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SimuladorAposentadoria from "./SimuladorAposentadoria";
import { CestaBasica, CombustivelRanking, Escolas, SaudePerto } from "./Cidade";

// Fixtures sintéticas de apresentação (não são dados reais).
const FONTE = { nome: "Fonte oficial de teste", url: "https://www.gov.br/teste",
  coletadoEm: "2026-12-12", natureza: "oficial" as const };

describe("componentes lista2/rodada3", () => {
  it("11 · simulador acessível: labels, resultado rotulado simulação com premissas", async () => {
    const onSimular = vi.fn(async () => ({ status: "simulacao" as const, anoReferencia: 2026,
      aviso: "Simulação de requisitos, sem promessa de concessão.", premissas: ["idade como informada"],
      limitacoes: ["não cobre rural"], fonte: FONTE,
      cenarios: [{ regra: "geral", rotulo: "Regra geral (idade)", atendeAgora: false,
        faltam: { idadeAnos: 2, contribuicaoAnos: 0, pontos: 0 } }] }));
    render(<SimuladorAposentadoria onSimular={onSimular} />);
    fireEvent.change(screen.getByLabelText(/Idade \(anos\)/), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText(/Anos de contribuição/), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: /Simular/ }));
    await waitFor(() => expect(screen.getByText(/sem promessa/)).toBeTruthy());
    expect(screen.getByText(/faltam 2 ano/)).toBeTruthy();
    expect(onSimular).toHaveBeenCalledWith(expect.objectContaining({ idadeAnos: 60 }));
  });

  it("12 · ranking mostra amostra pequena e diferença p/ média da semana", () => {
    render(<CombustivelRanking dados={{ status: "ok", produto: "GASOLINA", unidade: "R$/litro",
      semanaInicio: "2026-12-07", mediaSemanaPonderada: 6.1, coletasSemana: 103, nota: "amostra ANP",
      lacunas: [], fonte: { nome: "ANP", url: "https://www.gov.br/anp" }, postos: null,
      ranking: [{ municipioNomeAnp: "B", uf: "SP", precoMedio: 5, coletas: 3,
        primeiraColeta: "2026-12-07", ultimaColeta: "2026-12-07",
        diferencaParaMediaSemana: -1.1, diferencaPercentual: -18, amostraPequena: true }] }} />);
    expect(screen.getByText(/amostra pequena/)).toBeTruthy();
    expect(screen.getByText(/vs\. média da semana/)).toBeTruthy();
  });

  it("13/14/15 · lacunas honestas, sem número inventado", () => {
    render(<>
      <CestaBasica dados={{ status: "sem-pesquisa", registro: null, variacaoMesAnteriorPercentual: null,
        comparacaoSalarioMinimo: null, nota: "nota",
        lacunas: [{ status: "sem-dado", motivo: "Sem pesquisa para a cidade. Não estimamos." }] }} />
      <Escolas dados={{ status: "ok", lacunas: [], escolas: [{ codigoInep: "1", nome: "Escola A",
        indicadores: [{ chave: "ideb", rotulo: "Ideb", valor: null, unidade: "pontos", ano: 2025,
          limitacao: "sem Ideb não é zero", fonte: null,
          lacuna: { status: "sem-dado", motivo: "Sem Ideb oficial divulgado." } }] }] }} />
      <SaudePerto dados={{ status: "ok", lacunas: [],
        orientacaoFontes: [{ rotulo: "CNES/DATASUS", url: "https://cnes.datasus.gov.br/" }],
        unidades: [{ nome: "UBS Exemplo", tipo: "ubs", repasses: [], indicadores: [], espera: null, lacunas: [] }] }} />
    </>);
    expect(screen.getByText(/Não estimamos/)).toBeTruthy();
    expect(screen.getByText(/sem dado divulgado/)).toBeTruthy();
    expect(screen.getByText(/não estimamos/)).toBeTruthy();
    expect(screen.queryByText(/espera oficial: \d/i)).toBeNull();
  });
});
