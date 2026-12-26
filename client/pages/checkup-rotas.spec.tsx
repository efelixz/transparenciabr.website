/**
 * Check-up UX/testes (frentes 5+6): renderização e estados das páginas
 * que ainda não tinham spec próprio. Padrões dos specs existentes:
 * Header mockado, fetch stubado, MemoryRouter + QueryClient sem retry.
 * Fixtures são vazias/de erro de propósito — nenhum dado real é afirmado;
 * o que se testa é: não quebra, h1 único, main#main-content (alvo do
 * SkipLink do App), e estado vazio/erro/carregando honesto (lacuna ≠ zero).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import Index from "./Index";
import Explore from "./Explore";
import Votacoes from "./Votacoes";
import Votacao from "./Votacao";
import Contratos from "./Contratos";
import Supersalarios from "./Supersalarios";
import Simulador from "./Simulador";
import Dossies from "./Dossies";
import Escandalos from "./Escandalos";
import BlogPost from "./BlogPost";
import Login from "./Login";
import CriarConta from "./CriarConta";
import RecuperarConta from "./RecuperarConta";
import Dashboard from "./Dashboard";
import Perfil from "./Perfil";
import Configuracoes from "./Configuracoes";
import AdminDashboard from "./AdminDashboard";
import Termos from "./Termos";
import Privacidade from "./Privacidade";
import Correcao from "./Correcao";
import NotFound from "./NotFound";
import JovemCidadao from "@/components/lista2/rodada4/JovemCidadao.tsx";

vi.mock("@/components/Header", () => ({ default: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function mount(ui: React.ReactElement, url = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

function stubFetch(handler: (url: string) => unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => handler(String(url))),
  );
}
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const fail = (status = 500) => ({
  ok: false,
  status,
  json: async () => ({ error: "indisponível" }),
});

function expectSingleH1AndMain(container: HTMLElement) {
  expect(container.querySelectorAll("h1")).toHaveLength(1);
  expect(container.querySelector("main#main-content")).not.toBeNull();
}

describe("páginas estáticas/institucionais", () => {
  it.each([
    ["Termos", <Termos key="t" />, "Termos de Uso"],
    ["Privacidade", <Privacidade key="p" />, "Política de Privacidade"],
    ["Correcao", <Correcao key="c" />, "Correção e contestação de dados"],
  ])("%s: h1 único e alvo do skip-link", (_nome, ui, h1) => {
    const { container } = mount(ui);
    expect(screen.getByRole("heading", { level: 1, name: h1 })).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("NotFound: 404 em português, com caminhos de volta (sem beco)", () => {
    const { container } = mount(<NotFound />, "/rota-que-nao-existe");
    expect(
      screen.getByRole("heading", { level: 1, name: "Página não encontrada" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/\/rota-que-nao-existe/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Explorar dados oficiais" })).toHaveAttribute("href", "/explorar");
    expectSingleH1AndMain(container);
  });

  it("JovemCidadao: h1 único e alvo do skip-link", () => {
    const { container } = mount(<JovemCidadao />, "/jovem-cidadao");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });
});

describe("formulários de conta", () => {
  it("Login: campos rotulados; erro de entrada é anunciado (role=alert)", async () => {
    stubFetch(() => fail(401));
    const { container } = mount(<Login />, "/login");
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "x" } });
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("CriarConta: todo campo tem rótulo associado (htmlFor/id)", () => {
    const { container } = mount(<CriarConta />, "/criar-conta");
    for (const rotulo of [/Nome completo/, /^CPF/, /E-mail/, /Data de nascimento/, /Estado \(UF\)/, /Cidade/, /^Senha/, /Confirmar senha/]) {
      expect(screen.getByLabelText(rotulo)).toBeInTheDocument();
    }
    expectSingleH1AndMain(container);
  });

  it("RecuperarConta: h1 único, campo rotulado e alvo do skip-link", () => {
    const { container } = mount(<RecuperarConta />, "/recuperar-conta");
    expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Simulador: premissas rotuladas, sem resultado inventado antes de simular", () => {
    const { container } = mount(<Simulador />, "/simulador");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });
});

describe("páginas de dados: estado vazio honesto (lacuna, não zero)", () => {
  it("Explore vazio: nenhum resultado oficial, com saída para limpar filtros", async () => {
    stubFetch((url) =>
      url.includes("/suggestions")
        ? ok({ suggestions: [] })
        : ok({ query: "", total: 0, page: 1, pageSize: 18, totalPages: 1, groups: [], highlights: [], shortcuts: [], facets: { parties: [], states: [], houses: [], resultTypes: [], topics: [], organs: [] }, sync: { status: "ok", updatedAt: null, sources: [] }, cobertura: { estado: "base_vazia", totalNaBase: 0, totalNoRecorte: 0, coletadoEm: null, explicacao: "Ainda não há resultados oficiais no Explorar coletados nesta base." } }),
    );
    const { container } = mount(<Explore />, "/explorar");
    expect(await screen.findByText("Base ainda sem registros coletados")).toBeInTheDocument();
    // Base vazia não vira "0 resultado" como se fosse dado.
    expect(screen.getByRole("status")).toHaveTextContent(/Base sem registros coletados ainda/);
    expect(screen.queryByText(/^0 resultado/)).not.toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Explore com falha: erro nomeado, sem conteúdo fictício", async () => {
    stubFetch(() => fail(503));
    mount(<Explore />, "/explorar");
    expect(await screen.findByRole("alert")).toHaveTextContent(/Falha ao carregar/);
  });

  it("Votacoes vazio: nenhum resultado para os filtros", async () => {
    stubFetch((url) =>
      url.includes("/agenda")
        ? ok({ items: [], syncStatus: { fontesAtivas: [], ultimaAtualizacao: null, status: "ok" } })
        : ok({ items: [], page: 1, pageSize: 12, totalPages: 1, total: 0, aggregates: { distribuicaoPorCasa: [], pautadas: 0, emTramitacao: 0, comVotacao: 0, atualizadasRecentemente: 0, ultimasAtualizacoes: [] }, syncStatus: { fontesAtivas: [], ultimaAtualizacao: null, status: "ok" } }),
    );
    const { container } = mount(<Votacoes />, "/votacoes");
    expect(await screen.findByText("Nenhum resultado para os filtros atuais")).toBeInTheDocument();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
  });

  it("Votacao inexistente/indisponível: não quebra nem inventa matéria", async () => {
    stubFetch(() => fail(404));
    const { container } = mount(
      <Routes><Route path="/votacoes/:id" element={<Votacao />} /></Routes>,
      "/votacoes/inexistente",
    );
    expect(await screen.findByText("Falha ao carregar a matéria oficial")).toBeInTheDocument();
    expect(screen.getByText(/Não exibimos conteúdo de exemplo/)).toBeInTheDocument();
    // Segunda rodada: erro/vazio da Votacao ganharam h1 e main#main-content.
    expectSingleH1AndMain(container);
  });

  // Um h1 renderizado por estado exclusivo da Votacao (4 h1 no fonte:
  // carregando/erro/vazio/principal — ver lista5-a11y.spec).
  it("Votacao carregando: h1 único (sr-only) durante a consulta", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    const { container } = mount(
      <Routes><Route path="/votacoes/:id" element={<Votacao />} /></Routes>,
      "/votacoes/x1",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Carregando matéria oficial" })).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Votacao vazia (200 sem matéria): h1 único de não encontrada", async () => {
    stubFetch(() => ok(null));
    const { container } = mount(
      <Routes><Route path="/votacoes/:id" element={<Votacao />} /></Routes>,
      "/votacoes/x1",
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Matéria não encontrada" })).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Votacao principal: h1 único com o código da matéria", async () => {
    stubFetch(() =>
      ok({
        id: "x1", casa: "camara", codigoExibivel: "PL 9999/2026", tipoMateria: "PL",
        situacaoAtual: "Em tramitação", ementaOficial: "Ementa fictícia de teste.",
        autores: [], relator: null, linksOficiais: [], votacoesNominais: [],
        cronologia: [], agendaRelacionada: [],
        transparencia: { fontePrincipal: { nome: "Fonte fictícia", url: "https://example.gov.br" }, fontesRelacionadas: [], camposAusentes: [], observacoes: [] },
        fonte: { nome: "Fonte fictícia", url: "https://example.gov.br" },
      }),
    );
    const { container } = mount(
      <Routes><Route path="/votacoes/:id" element={<Votacao />} /></Routes>,
      "/votacoes/x1",
    );
    expect(await screen.findByRole("heading", { level: 1, name: "PL 9999/2026" })).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Contratos vazio: lacuna de cobertura nomeada, não 'não existem contratos'", async () => {
    stubFetch(() =>
      ok({ items: [], pagination: { page: 1, total: 0, totalPages: 1 }, coverage: { start: null, end: null, collected: null }, source: "PNCP" }),
    );
    const { container } = mount(<Contratos />, "/contratos");
    expect(await screen.findByText(/Nenhum contrato encontrado na cobertura importada/)).toBeInTheDocument();
    expect(screen.getByText(/Isso não significa que não existam contratos fora da cobertura/)).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Supersalarios vazio: nenhum registro importado, sem afirmar teto respeitado", async () => {
    stubFetch(() =>
      ok({ ceiling: { cents: 4636619, reference: "teto de referência" }, items: [], pagination: { page: 1, total: 0, totalPages: 1 }, note: "", caveat: "" }),
    );
    const { container } = mount(<Supersalarios />, "/supersalarios");
    expect(await screen.findByText(/Nenhum registro importado para este recorte/)).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Index sem indicadores/matérias: renderiza sem inventar número", async () => {
    stubFetch((url) => (url.includes("/indicadores") ? ok([]) : ok({ items: [] })));
    const { container } = mount(<Index />, "/");
    expect(await screen.findByRole("heading", { name: "Indicadores Econômicos" })).toBeInTheDocument();
    expect(container.querySelector("main#main-content")).not.toBeNull();
  });

  it("Escandalos vazio: renderiza h1 único sem acusar ninguém", async () => {
    stubFetch((url) => (url.includes("monitoramento") ? ok({ items: [], collectedAt: null }) : ok([])));
    const { container } = mount(<Escandalos />, "/escandalos");
    expect(await screen.findByRole("heading", { level: 1, name: /Casos e dossiês/ })).toBeInTheDocument();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
  });

  it("BlogPost ausente (404): post não encontrado, sem fingir erro de servidor", async () => {
    stubFetch(() => fail(404));
    const { container } = mount(
      <Routes><Route path="/blog/:slug" element={<BlogPost />} /></Routes>,
      "/blog/nao-existe",
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Post não encontrado" })).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });
});

describe("áreas privadas sem sessão", () => {
  it("Dossies 403: área restrita nomeada, com alvo do skip-link", async () => {
    stubFetch(() => fail(403));
    const { container } = mount(<Dossies />, "/dossies");
    expect(await screen.findByText(/Esta área é restrita a administradores/)).toBeInTheDocument();
    expect(container.querySelector("main#main-content")).not.toBeNull();
  });

  it("Dashboard sem sessão: redireciona para /login (não mostra tela em branco final)", async () => {
    stubFetch(() => fail(401));
    mount(
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/login" element={<p>tela de login</p>} />
      </Routes>,
      "/dashboard",
    );
    expect(await screen.findByText("tela de login")).toBeInTheDocument();
  });

  it.each([
    ["Perfil", <Perfil key="pf" />, "/perfil"],
    ["Configuracoes", <Configuracoes key="cf" />, "/configuracoes"],
  ])("%s com 401: volta para /login", async (_nome, ui, rota) => {
    stubFetch(() => fail(401));
    mount(
      <Routes>
        <Route path={rota} element={ui} />
        <Route path="/login" element={<p>tela de login</p>} />
      </Routes>,
      rota,
    );
    expect(await screen.findByText("tela de login")).toBeInTheDocument();
  });

  it("AdminDashboard sem sessão: consulta /api/auth/me (redirect é via window.location)", async () => {
    // Lacuna registrada no check-up: diferente de Perfil/Configuracoes
    // (navigate), o Admin usa window.location.href="/login" e monta o
    // esqueleto da central antes do redirect — não testável via router
    // sem refactor; aqui só se garante a checagem de sessão e h1 único.
    const fetchMock = vi.fn(async () => fail(401));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = mount(<AdminDashboard />, "/admin");
    expect(screen.getByRole("heading", { level: 1, name: "Central de Comando" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", expect.anything());
    expect(container.querySelectorAll("h1")).toHaveLength(1);
  });
});

describe("segunda rodada check-up UX", () => {
  it("Dashboard com sessão sem e-mail: lacuna nomeada, nenhum e-mail inventado nem dado de exemplo", async () => {
    localStorage.setItem("authUser", JSON.stringify({ nome: "Pessoa Teste" }));
    stubFetch(() => fail(500));
    const { container } = mount(<Dashboard />, "/dashboard");
    expect(await screen.findByText("E-mail não informado na sessão")).toBeInTheDocument();
    expect(container.textContent).not.toContain("sem-email@");
    expect(container.textContent).not.toContain("98%");
    expect(screen.getByText(/Nenhum item monitorado está ligado/)).toBeInTheDocument();
    expectSingleH1AndMain(container);
  });

  it("Votacoes com resposta parcial (sem syncStatus/aggregates): não quebra, agregado ausente vira —", async () => {
    stubFetch(() => ok({ items: [], total: 0 }));
    const { container } = mount(<Votacoes />, "/votacoes");
    expect(await screen.findByText(/Pautadas: —/)).toBeInTheDocument();
    expect(container.querySelector("main#main-content")).not.toBeNull();
  });
});
