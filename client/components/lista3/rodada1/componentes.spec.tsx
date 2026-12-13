import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  ComparadorSalariosCargos,
  MapaObrasCidade,
  NewsletterCidade,
  PodcastDiario,
  VideoCurtoDia,
} from "./componentes";

const base = {
  status: "lacuna" as const, fonte: "Fonte de teste", fonteUrl: null,
  periodo: null, limitacoes: [], lacunas: ["Lacuna de teste visível."],
};

describe("componentes lista3/rodada1", () => {
  it("newsletter exige opt-in explícito antes de habilitar assinar", () => {
    render(<NewsletterCidade env={{ ...base, dados: {
      cidade: "Campinas", edicao: null,
      textoConsentimento: "Quero receber a newsletter. Posso descadastrar quando quiser.",
      envioExterno: "desativado",
    } }} />);
    const botao = screen.getByRole("button", { name: /Assinar com opt-in/ });
    expect((botao as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect((botao as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(botao);
    expect(screen.getByText(/nenhum e-mail foi coletado/)).toBeTruthy();
    expect(screen.getByText(/Nenhuma edição gerada/)).toBeTruthy();
  });

  it("podcast mostra roteiro, divulgação de voz e áudio em lacuna", () => {
    render(<PodcastDiario env={{ ...base, status: "parcial", dados: { episodio: {
      titulo: "Podcast diário — Campinas (2026-12-13)",
      divulgacaoVoz: "Narração por voz sintética genérica, sem imitar nenhuma pessoa real.",
      duracaoEstimadaSegundos: 60,
      duracaoEstimativaRotulo: "Estimativa por palavras.",
      roteiro: [{ ordem: 1, tipo: "abertura", texto: "Abertura.", fonteNome: null, fonteUrl: null }],
      audio: { status: "lacuna", motivo: "Nenhum provedor de áudio configurado." },
    } } }} />);
    expect(screen.getByText(/sem imitar nenhuma pessoa real/)).toBeTruthy();
    expect(screen.getByText(/Áudio ainda não gerado/)).toBeTruthy();
  });

  it("vídeo curto mostra fonte visível; sem vídeo, lacuna", () => {
    render(<VideoCurtoDia env={{ ...base, status: "ok", lacunas: [], dados: { video: {
      titulo: "Notícia", fonteNome: "Prefeitura", fonteUrl: "https://www.campinas.sp.gov.br/n",
      fonteDominio: "www.campinas.sp.gov.br", svg: "<svg/>",
      cenas: [{ ordem: 1, inicioSegundos: 0, fimSegundos: 4, textoNaTela: "Notícia" }],
    } } }} />);
    expect(screen.getByText(/Fonte visível na tela/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Baixar card SVG/ })).toBeTruthy();
  });

  it("obras: lista acessível equivalente e atraso não calculável sem prazo", () => {
    render(<MapaObrasCidade env={{ ...base, status: "parcial", dados: {
      cidade: "Campinas", totalContratadoConhecidoCents: null,
      obras: [{
        id: "o1", titulo: "Escola", orgaoResponsavel: "Secretaria de Obras",
        valorContratadoCents: null, prazoOficial: null, atrasoDias: null,
        situacaoRotulo: "Prazo oficial não publicado: atraso não calculável (não é zero)",
        latitude: null, longitude: null,
        fonteNome: "Prefeitura", fonteUrl: "https://www.campinas.sp.gov.br/obras",
      }],
      listaAcessivel: ["Escola — atraso não calculável."],
    } }} />);
    expect(screen.getByText(/equivalente acessível ao mapa/)).toBeTruthy();
    expect(screen.getAllByText(/não calculável/).length).toBeGreaterThan(0);
    expect(screen.getByText("não informado")).toBeTruthy();
    expect(screen.getByText(/sem coordenada oficial/)).toBeTruthy();
  });

  it("salários: lacuna não é zero, não comparável marcado, sem vencedor", () => {
    render(<ComparadorSalariosCargos env={{ ...base, status: "parcial", dados: {
      reguaRotulo: "Subsídio bruto mensal", periodoReferencia: "2026-11",
      linhas: [
        { cargo: "senador", rotulo: "Senador", municipio: null, valorMensalCents: 4_000_000,
          periodo: "2026-11", fonteNome: "Senado", fonteUrl: "https://www.senado.leg.br/r",
          comparavel: true, motivoNaoComparavel: null },
        { cargo: "prefeito", rotulo: "Prefeito", municipio: "Campinas", valorMensalCents: null,
          periodo: null, fonteNome: null, fonteUrl: null,
          comparavel: false, motivoNaoComparavel: "Sem registro oficial entregue." },
      ],
    } }} />);
    expect(screen.getByText(/não informado \(lacuna, não é zero\)/)).toBeTruthy();
    expect(screen.getByText(/Sem vencedor e sem ranking/)).toBeTruthy();
    expect(screen.getByText(/não — Sem registro oficial/)).toBeTruthy();
  });
});
