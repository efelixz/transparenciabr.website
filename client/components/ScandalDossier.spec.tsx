import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, beforeEach, expect } from "vitest";
import ScandalDossier from "./ScandalDossier";
import type { ScandalCaseDetail } from "@shared/api";

vi.mock("@/components/ConnectionGraph", () => ({
  ConnectionGraph: () => <div data-testid="mock-graph">graph</div>,
}));

const caseFixture: ScandalCaseDetail = {
  id: "caso-teste",
  titulo: "Caso Teste",
  subtitulo: "Subtitulo do caso",
  status: "investigacao",
  ultimaAtualizacao: "10/04/2026",
  valorEnvolvido: "R$ 100 milhões",
  orgaosEnvolvidos: ["Ministério Público Federal", "Polícia Federal"],
  resumo30s: "Resumo curto do caso.",
  explicacaoSimples: "Explicacao simples.",
  explicacaoDetalhada: "Explicacao detalhada.",
  explicacaoTecnica: "Explicacao tecnica.",
  fatosConfirmados: ["Fato confirmado 1"],
  emInvestigacao: ["Ponto investigado 1"],
  narrativasPoliticas: ["Narrativa 1"],
  timeline: [
    {
      data: "01/03/2026",
      tipo: "denuncia",
      titulo: "Denúncia inicial",
      descricao: "Descrição da denúncia",
      iaExplica: "Explica timeline",
      envolvidosRelacionados: ["Pessoa A"],
      documentoAssociado: null,
      orgaoRelacionado: "Ministério Público Federal",
      impacto: "Alto",
    },
  ],
  envolvidos: [
    {
      id: "pessoa-a",
      nome: "Pessoa A",
      aliases: ["Pessoa A"],
      tipo: "pessoa",
      papel: "Investigado",
      statusJuridico: "investigado",
      grauCentralidade: 50,
      relacoesPrincipais: ["Ligação direta"],
      documentosCitados: [],
      eventosRelacionados: [],
      fontes: ["Fonte oficial"],
    },
  ],
  votos: [],
  documentos: [
    {
      id: "doc-1",
      titulo: "Documento 1",
      tipo: "Relatório",
      data: "01/04/2026",
      orgaoFonte: "Ministério Público Federal",
      resumoIA: "Pessoa A recebeu R$ 100 milhões em 01/03/2026 no processo 0001234-56.2024.8.26.0100",
      trechosChave: ["Trecho sobre Pessoa A e R$ 100 milhões"],
      envolvidosCitados: ["Pessoa A"],
      grauRelevancia: "alta",
      confiabilidade: "alta",
    },
  ],
  glossario: { investigacao: "Investigação" },
  mudancasHoje: ["Atualização do caso"],
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("authUser", JSON.stringify({ id: "user-1", nome: "User Test" }));

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/sections")) {
        return {
          ok: false,
          json: async () => ({}),
        } as Response;
      }
      if (url.includes("/geography")) {
        return {
          ok: true,
          json: async () => ({ points: [] }),
        } as Response;
      }
      if (url.includes("/learning-progress") && (!init || init.method === "GET")) {
        return {
          ok: true,
          json: async () => ({ track: "iniciante", checkpoints: {}, scoreBest: 0, scoreLast: 0, attempts: 0 }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true }),
      } as Response;
    }),
  );
});

describe("ScandalDossier interactions", () => {
  it("ativa replay temporal e expõe scrubber acessível", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ScandalDossier caseItem={caseFixture} /></MemoryRouter>);

    const graphTab = screen.getByRole("tab", { name: /Rede de conexões/i });
    await user.click(graphTab);
    await waitFor(() => expect(graphTab).toHaveAttribute("data-state", "active"));

    const replayToggle = await screen.findByText(/Ativar replay|Replay ativo/i);
    await user.click(replayToggle);

    const slider = screen.getByRole("slider", { name: "Controle temporal da rede" });
    expect(slider).toBeInTheDocument();
    expect(slider).toBeEnabled();
    expect(screen.getByText("Replay temporal da rede")).toBeInTheDocument();
  });

  it("finaliza quiz e mostra pontuação", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ScandalDossier caseItem={caseFixture} /></MemoryRouter>);

    await user.click(screen.getByRole("tab", { name: "Aprendizado" }));
    await user.click(screen.getByRole("button", { name: "A presenca de evidencia/documento rastreavel" }));
    await user.click(screen.getByRole("button", { name: "Finalizar quiz" }));

    expect(screen.getByText(/Pontuação:/i)).toBeInTheDocument();
  });

  it("navega semanticamente por valor para aba de fluxo do dinheiro", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ScandalDossier caseItem={caseFixture} /></MemoryRouter>);

    await user.click(screen.getByRole("tab", { name: "Documentos" }));
    await user.click(screen.getByRole("button", { name: "Detalhar documento" }));

    const semanticValueButtons = await screen.findAllByRole("button", {
      name: /Navegar por marcador semântico R\$/i,
    });

    await user.click(semanticValueButtons[0]);

    expect(screen.getByText(/Último salto:/i)).toBeInTheDocument();
  });
});
