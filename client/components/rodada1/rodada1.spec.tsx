import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PresencaAgenda from "./PresencaAgenda";
import EmendasDestino from "./EmendasDestino";
import PatrimonioEvolucao from "./PatrimonioEvolucao";
import QuemFinancia from "./QuemFinancia";

describe("componentes rodada1", () => {
  it("presença: agenda não vira presença e percentual ausente é explicado", () => {
    render(
      <PresencaAgenda
        data={{
          registros: [
            {
              eventoId: "1", tipoEvento: "Audiência Pública", descricao: null, orgaoSigla: "CFT",
              local: null, inicio: "2026-12-16T10:00", situacao: "Convocada", presenca: "agenda",
              fonteUrl: "https://dadosabertos.camara.leg.br/api/v2/eventos/1/deputados",
            },
          ],
          presencasRegistradas: 0, ausenciasRegistradas: 0, eventosAgenda: 1,
          eventosSemInformacaoPresenca: 0, percentualPresenca: null,
          denominadorSessoesElegiveis: null,
          lacunas: ["Sem denominador oficial de sessões elegíveis, não calculamos percentual."],
        }}
      />,
    );
    expect(screen.getByText(/Na agenda \(ainda não é presença\)/)).toBeTruthy();
    expect(screen.getByText(/percentual de frequência não calculado/)).toBeTruthy();
  });

  it("presença vazia: lacuna honesta sem inferir de voto", () => {
    render(
      <PresencaAgenda
        data={{
          registros: [], presencasRegistradas: 0, ausenciasRegistradas: 0, eventosAgenda: 0,
          eventosSemInformacaoPresenca: 0, percentualPresenca: null,
          denominadorSessoesElegiveis: null, lacunas: [],
        }}
      />,
    );
    expect(screen.getByText(/Presença não é inferida de votação/)).toBeTruthy();
  });

  it("emendas: etapas separadas e destino como a fonte escreve", () => {
    render(
      <EmendasDestino
        data={{
          ano: 2026, totalFiltradas: 1, fonteUrl: "https://portaldatransparencia.gov.br/",
          resumo: {
            execucao: { empenhadoCents: 100_000, liquidadoCents: 80_000, pagoCents: 75_000, percentualPagoSobreEmpenhado: 75 },
            porDestino: [{ destino: "CAMPINAS - SP", registros: 1, pagoCents: 75_000 }],
            lacunas: ["Órgão executor não consta do arquivo principal."],
          },
          emendas: [
            {
              codigo: "1", ano: 2026, tipo: "Individual", autorNome: "MARIA EXEMPLO",
              localidadeOriginal: "CAMPINAS - SP", municipio: "CAMPINAS", uf: "SP",
              funcao: "Saúde", orgaoExecutor: null, empenhadoCents: 100_000, pagoCents: 75_000,
              fonteUrl: "https://portaldatransparencia.gov.br/",
            },
          ],
        }}
      />,
    );
    expect(screen.getByText(/não some os três valores/)).toBeTruthy();
    expect(screen.getAllByText(/CAMPINAS - SP/).length).toBeGreaterThan(0);
    expect(screen.getByText(/órgão executor não consta desta fonte/)).toBeTruthy();
  });

  it("patrimônio: tabela acessível com variação e limitação nominal", () => {
    render(
      <PatrimonioEvolucao
        data={{
          pontos: [
            { anoEleicao: 2018, totalDeclaradoCents: 100_000_00, itemCount: 3, variacaoAbsolutaCents: null, variacaoPercentualNominal: null, variacaoPercentualReal: null, conflito: false, sourceUrl: null },
            { anoEleicao: 2022, totalDeclaradoCents: 150_000_00, itemCount: 5, variacaoAbsolutaCents: 50_000_00, variacaoPercentualNominal: 50, variacaoPercentualReal: null, conflito: false, sourceUrl: null },
          ],
          variacaoTotalAbsolutaCents: 50_000_00, variacaoTotalPercentualNominal: 50,
          variacaoTotalPercentualReal: null,
          limitacoes: ["Variações nominais, sem ajuste pela inflação."],
          lacunas: [],
        }}
      />,
    );
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText(/Bens declarados por eleição importada/)).toBeTruthy();
    expect(document.body.textContent).toMatch(/sem ajuste pela inflação/);
    expect(document.body.textContent).toMatch(/50,0%/);
  });

  it("quem financia: PF/PJ separados, hash truncado, sem documento", () => {
    render(
      <QuemFinancia
        data={{
          eleicoes: [2022], totalDeclaradoCents: 100_000_00, porTipoParcial: false,
          porTipoDoador: [
            { tipo: "pessoaFisica", rotulo: "Pessoas físicas", totalCents: 60_000_00, percentualDoTotal: 60 },
            { tipo: "pessoaJuridica", rotulo: "Pessoas jurídicas (empresas)", totalCents: 40_000_00, percentualDoTotal: 40 },
          ],
          topDoadores: [
            { nomeDeclarado: "EMPRESA EXEMPLO LTDA", tipo: "pessoaJuridica", totalCents: 40_000_00, eleicoes: [2022], hashExibicao: "aaaaaaaaaaaa", vinculo: null },
          ],
          lacunas: [], limitacoes: ["Documento do doador não é exibido."],
        }}
      />,
    );
    expect(screen.getByText(/Pessoas físicas/)).toBeTruthy();
    expect(screen.getByText(/hash aaaaaaaaaaaa/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
  });
});
