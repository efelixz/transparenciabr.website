import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Judiciario from "./Judiciario";
import Auditorias from "./Auditorias";
import ObrasParadas from "./ObrasParadas";
import IndicadoresCidade from "./IndicadoresCidade";
import Alertas from "./Alertas";

// Fixtures sintéticas de apresentação (não são dados reais).
const FONTE = { nome: "Fonte oficial de teste", url: "https://www.gov.br/teste", coletadoEm: "2026-12-12" };

describe("Judiciario (item 11)", () => {
  it("custo é da estrutura, separado de pessoa; lacuna 403 aparece", () => {
    render(
      <Judiciario
        dados={{
          ministros: [{ nome: "Exemplo Um", tribunal: "STF", cargo: "presidente", fonte: FONTE }],
          decisoes: [],
          custosEstrutura: [
            { tribunal: "STF", periodo: { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" }, valor: 1000, escopo: "despesa executada", fonte: FONTE },
          ],
          custoPorMinistro: { status: "nao-calculado", motivo: "custo é da estrutura do tribunal" },
          lacunas: [{ status: "indisponivel", motivo: "portal respondeu 403 ao coletor" }],
          nota: "nota",
        }}
      />,
    );
    expect(screen.getByText(/não é salário nem gasto de um ministro/)).toBeTruthy();
    expect(screen.getByText(/403/)).toBeTruthy();
    expect(screen.queryByText(/custo por ministro:/i)).toBeNull();
  });
});

describe("Auditorias (item 12)", () => {
  it("mostra status, contraditório e aviso de que achado não é condenação", () => {
    render(
      <Auditorias
        dados={{
          auditorias: [
            {
              id: "a1",
              orgaoAuditor: "TCU",
              numero: "TC 1",
              titulo: "Fiscalização exemplo",
              orgaoAuditado: "Órgão Exemplo",
              status: "em-andamento",
              contraditorio: { status: "aguardando" },
              documentoPrimario: { titulo: "Relatório", url: "https://pesquisa.apps.tcu.gov.br/doc", data: "2026-06-01" },
              rotuloPublico: "Auditoria do TCU — status: em andamento. Achado não é condenação.",
              fonte: FONTE,
            },
          ],
          nota: "nota",
        }}
      />,
    );
    expect(screen.getByText(/não é condenação/)).toBeTruthy();
    expect(screen.getByText(/ainda aguardada/)).toBeTruthy();
    expect(screen.getByText(/Documento primário/)).toBeTruthy();
  });

  it("vazio é lacuna de coleta, não atestado", () => {
    render(<Auditorias dados={{ auditorias: [], nota: "nota" }} />);
    expect(screen.getByText(/lacuna de coleta/)).toBeTruthy();
  });
});

describe("ObrasParadas (item 13)", () => {
  it("diferença previsto−pago vem rotulada; sem fonte de falta, lacuna", () => {
    render(
      <ObrasParadas
        dados={{
          obras: [
            {
              idExterno: "o1",
              nome: "Escola exemplo",
              municipioNome: "Cidade Exemplo",
              uf: "SP",
              orgaoContratante: "FNDE",
              situacao: "paralisada",
              dataBase: "2026-06-30",
              tempoParada: { status: "ok", dias: 365, mesesAproximados: 12, de: "2025-06-30", ate: "2026-06-30" },
              valorPrevisto: 1000000,
              valorPago: 400000,
              quantoFalta: {
                status: "diferenca-previsto-pago",
                valor: 600000,
                dataBase: "2026-06-30",
                aviso: "Não é o custo para concluir a obra.",
              },
              fonte: FONTE,
            },
          ],
          agregadosPorDataBase: [
            { dataBase: "2026-06-30", total: 1, paralisadas: 1, inacabadas: 0, somaPrevisto: 1000000, comPrevisto: 1 },
          ],
          nota: "nota",
        }}
      />,
    );
    expect(screen.getByText(/Não é o custo para concluir/)).toBeTruthy();
    expect(screen.getByText(/Parada há 365 dias/)).toBeTruthy();
    expect(screen.getByText(/posição em 30\/06\/2026/)).toBeTruthy();
  });
});

describe("IndicadoresCidade (item 14)", () => {
  it("comparação recusada mostra motivos em vez de comparar", () => {
    render(
      <IndicadoresCidade
        dados={{ porArea: { saude: [], educacao: [], seguranca: [] }, nota: "nota" }}
        comparacao={{ comparavel: false, motivos: ["anos diferentes (2023 × 2021)"] }}
      />,
    );
    expect(screen.getByText(/Não comparamos estes números/)).toBeTruthy();
    expect(screen.getByText(/anos diferentes/)).toBeTruthy();
  });
});

describe("Alertas (item 15)", () => {
  it("seguir exige marcar o opt-in; texto diz que não há envio externo", () => {
    const onAssinar = vi.fn();
    render(
      <Alertas
        alvoSugerido={{ tipo: "cidade", refId: "3550308", rotulo: "São Paulo · SP" }}
        onAssinar={onAssinar}
      />,
    );
    expect(screen.getByText(/Nenhum e-mail, SMS ou push é enviado/)).toBeTruthy();
    const botao = screen.getByRole("button", { name: /Seguir esta cidade/ }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Quero receber alertas internos/));
    expect(botao.disabled).toBe(false);
    fireEvent.click(botao);
    expect(onAssinar).toHaveBeenCalledWith({ tipo: "cidade", refId: "3550308", rotulo: "São Paulo · SP" });
  });
});
