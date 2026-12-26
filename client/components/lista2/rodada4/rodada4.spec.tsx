import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import MeioAmbienteRegiao from "./MeioAmbienteRegiao";
import RankingTransparencia, { type RankingDados } from "./RankingTransparencia";
import JovemCidadao from "./JovemCidadao.tsx";
import { TextoComGlossario } from "./TermoGlossario";

// Fixtures sintéticas de apresentação (não são dados reais).
const FONTE = { nome: "INPE (fixture)", url: "https://www.gov.br/inpe/pt-br", coletadoEm: "2026-12-12" };

describe("MeioAmbienteRegiao (item 16)", () => {
  it("mostra valor, período, limitação e fonte; sem coleta é lacuna, não zero", () => {
    render(
      <MeioAmbienteRegiao
        rotuloRegiao="Cidade Fixture/SP"
        dados={{
          indicadores: [
            {
              indicadorId: "focos-queimadas",
              nome: "Focos de queimadas (INPE)",
              unidade: "focos detectados no período",
              definicao: "Focos de calor detectados por satélite.",
              limitacao: "Foco detectado não é área queimada.",
              periodoInicio: "2026-08-01",
              periodoFim: "2026-08-31",
              valorTotal: 12,
              registrosSomados: 1,
              fontes: [FONTE],
            },
          ],
          lacunas: [
            {
              indicadorId: "qualidade-ar-iqar",
              nome: "Qualidade do ar",
              lacuna: { status: "sem-dado", motivo: "Nenhum dado oficial coletado. Ausência de coleta não é zero." },
            },
          ],
          nota: "Indicadores diferentes não são somados entre si.",
        }}
      />,
    );
    expect(screen.getAllByText(/12/).length).toBeGreaterThan(0);
    expect(screen.getByText(/focos detectados no período/)).toBeTruthy();
    expect(screen.getByText(/01\/08\/2026 a 31\/08\/2026/)).toBeTruthy();
    expect(screen.getByText(/Foco detectado não é área queimada/)).toBeTruthy();
    expect(screen.getByText(/Sem dado oficial aqui/)).toBeTruthy();
    expect(screen.getByText(/não é zero/)).toBeTruthy();
  });

  it("sem dados carregados mostra lacuna, não lista vazia muda", () => {
    render(<MeioAmbienteRegiao dados={null} />);
    expect(screen.getByText(/ainda não foram carregados/)).toBeTruthy();
  });
});

describe("TermoGlossario / TextoComGlossario (item 17)", () => {
  it("termo é botão acessível que abre a explicação", () => {
    render(
      <p>
        <TextoComGlossario texto="A PEC foi aprovada e o precatório entrou na fila." />
      </p>,
    );
    const botao = screen.getByRole("button", { name: /explicação de PEC/ });
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(botao);
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/mudar um trecho da Constituição/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /explicação de precatório/ })).toBeTruthy();
  });
});

describe("JovemCidadao (item 18)", () => {
  it("trilha com checklist, progresso e links para rotas existentes", () => {
    render(
      <MemoryRouter>
        <JovemCidadao />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /Primeiro voto/ })).toBeTruthy();
    expect(screen.getByText(/0 de 8 passos/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Buscar políticos/ }).getAttribute("href")).toBe("/politicos");
    const caixas = screen.getAllByRole("checkbox");
    fireEvent.click(caixas[0]);
    expect(screen.getByText(/1 de 8 passos/)).toBeTruthy();
    // Prazo/data de eleição nunca é afirmado: manda conferir no TSE.
    expect(screen.getAllByText(/Confira.*TSE/).length).toBeGreaterThan(0);
  });
});

describe("RankingTransparencia (item 20)", () => {
  const dados: RankingDados = {
    metodologia: {
      criterios: [
        { id: "completude", nome: "Completude", maximo: 35, oQueAvalia: "Conjuntos publicados.", evidenciaEsperada: "Lista conferida." },
        { id: "formato", nome: "Formato", maximo: 20, oQueAvalia: "Formato aberto.", evidenciaEsperada: "Formatos encontrados." },
      ],
      totalMaximo: 100,
      regra: "Sem evidência em qualquer critério, não pontuado — nunca zero.",
      empate: "Mesma pontuação divide a mesma posição.",
    },
    resultados: [
      {
        id: "alfa",
        nome: "Órgão Alfa (fixture)",
        url: "https://www.gov.br/alfa",
        status: "pontuado",
        total: 80,
        posicao: 1,
        porCriterio: [
          { criterio: "completude", nome: "Completude", maximo: 35, pontos: 30, evidencia: { pontos: 30, descricao: "Conferido.", url: "https://www.gov.br/alfa/dados", coletadoEm: "2026-12-12" } },
          { criterio: "formato", nome: "Formato", maximo: 20, pontos: 15, evidencia: { pontos: 15, descricao: "CSV.", url: "https://www.gov.br/alfa/dados", coletadoEm: "2026-12-12" } },
        ],
        criteriosSemEvidencia: [],
        motivos: [],
      },
      {
        id: "delta",
        nome: "Órgão Delta (fixture)",
        url: "https://www.gov.br/delta",
        status: "nao-pontuado",
        total: null,
        posicao: null,
        porCriterio: [
          { criterio: "completude", nome: "Completude", maximo: 35, pontos: 35, evidencia: { pontos: 35, descricao: "Conferido.", url: "https://www.gov.br/delta/dados", coletadoEm: "2026-12-12" } },
          { criterio: "formato", nome: "Formato", maximo: 20, pontos: null, evidencia: null },
        ],
        criteriosSemEvidencia: ["formato"],
        motivos: ["sem evidência coletada em Formato"],
      },
    ],
    lacuna: null,
  };

  it("tabela acessível: não pontuado nunca vira zero; metodologia visível", () => {
    render(<RankingTransparencia dados={dados} />);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("Não pontuado")).toBeTruthy();
    expect(screen.getByText("sem evidência")).toBeTruthy();
    expect(screen.getByText(/metodologia aberta/i)).toBeTruthy();
    expect(screen.queryByText("0")).toBeNull();
  });

  it("sem avaliação, lacuna explícita", () => {
    render(
      <RankingTransparencia
        dados={{ ...dados, resultados: [], lacuna: { status: "sem-dado", motivo: "Nenhum órgão foi avaliado ainda." } }}
      />,
    );
    expect(screen.getByText(/Nenhum órgão foi avaliado/)).toBeTruthy();
  });
});
