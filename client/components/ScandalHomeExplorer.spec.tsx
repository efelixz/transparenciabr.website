import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import ScandalHomeExplorer from "./ScandalHomeExplorer";

const SAMPLE_SCANDAL = {
  id: "caso-exemplo-licitacao",
  titulo: "Operação Exemplo de Transparência",
  subtitulo: "Investigação de contratos públicos em análise",
  status: "julgamento" as const,
  ultimaAtualizacao: "09/04/2026",
  valorEnvolvido: "R$ 40 bilhões",
  orgaosEnvolvidos: ["Ministério Público Federal", "Polícia Federal", "STF", "TCU"],
  resumo30s: "Resumo sintético do caso para testes de listagem e paginação.",
  explicacaoSimples: "Resumo em linguagem simples.",
  explicacaoDetalhada: "Resumo detalhado para testes.",
  explicacaoTecnica: "Resumo técnico para testes.",
  fatosConfirmados: ["Fato documental registrado em auditoria oficial"],
  emInvestigacao: ["Apuração em andamento"],
  narrativasPoliticas: ["Posicionamento público registrado"],
  timeline: [
    {
      data: "03/03/2024",
      titulo: "Abertura da apuração",
      descricao: "Registro inicial da investigação.",
      tipo: "denuncia" as const,
      iaExplica: "Marco inicial de teste.",
    },
  ],
  envolvidos: [
    { nome: "Pessoa A", tipo: "pessoa" as const, papel: "Investigado", nivelEvidencia: "confirmado" as const, fonte: "Registro oficial" },
  ],
  votos: [],
  documentos: [
    {
      titulo: "Relatório Técnico",
      tipo: "Relatório Técnico",
      data: "22/11/2024",
      resumoIA: "Documento de teste.",
      url: "https://www.stf.jus.br/",
    },
  ],
  glossario: {},
  mudancasHoje: ["Atualização processual registrada em diário oficial"],
  perguntasFrequentes: [],
};

afterEach(() => vi.unstubAllGlobals());

it("renders cases when an entity has no evidence level", async () => {
  const item = SAMPLE_SCANDAL;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    json: async () => [{
      ...item,
      envolvidos: [{ nome: "Pessoa citada", tipo: "pessoa", papel: "Citado" }],
    }],
  }));

  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);

  expect((await screen.findAllByText(item.titulo)).length).toBeGreaterThan(0);
});

it("shows missing coverage and counts repeated source links only once", async () => {
  const item = SAMPLE_SCANDAL;
  const publication = { ...item.documentos[0], linkOrigem: "https://www.gov.br/pf/publicacao", url: undefined };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    json: async () => [{ ...item, envolvidos: [], documentos: [publication, publication] }],
  }));

  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);

  await screen.findAllByText(item.titulo);
  expect(screen.getByText("Não consolidado")).toBeInTheDocument();
  expect(screen.getByText("Não consolidados")).toBeInTheDocument();
  expect(screen.getByText("Fontes referenciadas").parentElement).toHaveTextContent("1");
  expect(screen.queryByText("Soma estimada dos casos listados")).not.toBeInTheDocument();
});


it("paginates results and returns to the first page when searching", async () => {
  const records = Array.from({ length: 8 }, (_, i) => ({ ...SAMPLE_SCANDAL, id: `registro-${i}`, titulo: i === 7 ? "Registro exclusivo" : `Registro número ${i}`, envolvidos: [] }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => records }));
  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);
  await screen.findByRole("navigation", { name: "Paginação dos resultados" });
  const results = within(screen.getByLabelText("Resultados da busca"));
  expect(results.getAllByRole("heading", { level: 3 })).toHaveLength(6);
  fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
  expect(results.getAllByRole("heading", { level: 3 })).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Buscar dossiês"), { target: { value: "exclusivo" } });
  expect(results.getAllByRole("heading", { level: 3 })).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
  expect(results.getByRole("link", { name: /Abrir rede/ })).toHaveAttribute("href", "/escandalos/registro-7?aba=graph");
});

it("deduplica registros repetidos antes de contar", async () => {
  const item = { ...SAMPLE_SCANDAL, envolvidos: [] };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [item, { ...item }, { ...item, id: "outro-id" }],
  }));
  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);
  await screen.findAllByText(item.titulo);
  expect(screen.getByText("Registros coletados").parentElement).toHaveTextContent("1");
});

it("erro de coleta mostra indisponível, nunca zero enganoso", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }));
  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);
  expect(await screen.findByRole("alert")).toHaveTextContent(/Não foi possível carregar os registros/);
  expect(screen.getByText("Registros coletados").parentElement).toHaveTextContent("Indisponível");
  expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeInTheDocument();
});

it("base vazia/sem coleta: contadores não mostram zero e o vazio explica a lacuna", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      items: [],
      cobertura: {
        estado: "base_vazia",
        totalNaBase: 0,
        totalNoRecorte: 0,
        coletadoEm: null,
        explicacao: "Ainda não há dossiês com vínculo político documentado coletados nesta base. Falta curadoria com documento primário e revisão dupla.",
      },
    }),
  }));
  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);
  expect(await screen.findByText("Base de dossiês ainda sem coleta confirmada")).toBeInTheDocument();
  expect(screen.getByText("Registros coletados").parentElement).toHaveTextContent("Sem coleta ainda");
  expect(screen.getByText("Registros coletados").parentElement).not.toHaveTextContent(/^Registros coletados0/);
  expect(screen.getByText("Fontes referenciadas").parentElement).toHaveTextContent("Sem coleta ainda");
  expect(screen.queryByText("Nenhum caso encontrado com os filtros atuais.")).not.toBeInTheDocument();
});

it("filtro sem resultado com base cheia diz que o zero é do filtro", async () => {
  const item = { ...SAMPLE_SCANDAL, envolvidos: [] };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      items: [item],
      cobertura: { estado: "com_dados", totalNaBase: 1, totalNoRecorte: 1, coletadoEm: null, explicacao: "Registros retornados pela coleta." },
    }),
  }));
  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);
  await screen.findAllByText(item.titulo);
  fireEvent.change(screen.getByLabelText("Buscar dossiês"), { target: { value: "termo-que-nao-existe" } });
  expect(await screen.findByText(/Nenhum caso encontrado com a busca\/filtros atuais\. Há 1 registro\(s\) na base/)).toBeInTheDocument();
});
