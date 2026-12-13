/**
 * Check-up SEO rodada 2: builders de título/meta por entidade ligados
 * nas 4 páginas dinâmicas. Fixtures fictícias — nenhum dado real.
 */
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Votacao from "./Votacao";
import Escandalos from "./Escandalos";
import MunicipioPage from "./rodada2/Municipio";
import PoliticoProfile from "./PoliticoProfile";

vi.mock("@/components/Header", () => ({ default: () => null }));
// Filhos pesados do dossiê não são o objeto deste spec (meta da página).
vi.mock("@/components/ScandalDossier", () => ({ default: () => null }));
vi.mock("@/components/ConnectionGraph", () => ({ ConnectionGraph: () => null }));
vi.mock("@/components/EngagementPanel", () => ({ EngagementPanel: () => null }));
vi.mock("@/components/OfficialActivityPanel", () => ({ default: () => null }));
vi.mock("@/components/GastosPublicos", () => ({ default: () => null }));
vi.mock("@/components/ProfileEvidenceReview", () => ({ default: () => null }));
vi.mock("@/components/ScoringCard", () => ({ default: () => null }));
vi.mock("@/lib/politicians-client", () => ({
  prefetchPoliticianPhoto: () => {},
  fetchPoliticianDetail: async () => ({
    slug: "fulana-ficticia", nome: "Fulana Fictícia", nomeCompleto: null,
    cargo: "Deputada Federal", partido: "PF", estado: "SP", casa: "camara",
    fotoUrl: null, fonteUrl: null, nivelRisco: "baixo", regiao: "Sudeste",
    statusAtual: null, cargosAtuais: [], atualizadoEm: null, updatedAt: null,
    // Seções vazias (lacuna honesta): o objeto deste spec é a meta, não a ficha.
    detalhe: new Proxy(
      { camposEstruturados: [], scoreDeRisco: null, identificadoresPublicos: null,
        idade: null, dataNascimento: null, estadoNascimento: null, naturalidade: null,
        cpf: null, carreiraPolitica: "", sumarioIA: "", baseEleitoral: "", estado: "SP", regiao: "Sudeste" },
      {
        get: (alvo: Record<string, unknown>, chave: string) =>
          chave in alvo
            ? alvo[chave]
            : ["mandatos", "ultimasNoticias", "redesSociais"].includes(chave)
              ? []
              : { titulo: "", descricao: "", itens: [] },
      },
    ),
  }),
}));

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

function mount(ui: React.ReactElement, url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  document.head.innerHTML = "";
  document.title = "";
});
afterEach(() => vi.unstubAllGlobals());

describe("SEO por entidade nas páginas dinâmicas", () => {
  it("votação: título traz a matéria e a casa; canonical no domínio de produção", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      ok({
        id: "x1", casa: "camara", codigoExibivel: "PL 9999/2026", tipoMateria: "PL",
        situacaoAtual: "Em tramitação", ementaOficial: "Ementa fictícia de teste.",
        autores: [], relator: null, linksOficiais: [], votacoesNominais: [],
        cronologia: [], agendaRelacionada: [],
        transparencia: { fontePrincipal: { nome: "Fonte fictícia", url: "https://example.gov.br" }, fontesRelacionadas: [], camposAusentes: [], observacoes: [] },
        fonte: { nome: "Fonte fictícia", url: "https://example.gov.br" },
      }),
    ));
    mount(<Routes><Route path="/votacoes/:id" element={<Votacao />} /></Routes>, "/votacoes/x1");
    await waitFor(() => expect(document.title).toContain("PL 9999/2026"));
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href"))
      .toBe("https://transparenciabr.website/votacoes/x1");
    const breadcrumb = JSON.parse(
      document.head.querySelector('script[data-seo-jsonld="breadcrumb"]')!.textContent!,
    );
    expect(breadcrumb.itemListElement.at(-1).name).toBe("PL 9999/2026");
  });

  it("caso/dossiê: título traz o caso, sem virar acusação", async () => {
    const caso = {
      id: "caso-ficticio", titulo: "Caso Fictício de Teste", subtitulo: "sub", status: "investigacao",
      ultimaAtualizacao: "2026-01-01", valorEnvolvido: "não informado", orgaosEnvolvidos: [],
      resumo30s: "resumo", explicacaoSimples: "", explicacaoDetalhada: "", explicacaoTecnica: "",
      fatosConfirmados: [], emInvestigacao: [], narrativasPoliticas: [], timeline: [],
      envolvidos: [], votos: [], documentos: [], glossario: {}, mudancasHoje: [],
    };
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      String(url).includes("monitoramento") ? ok({ items: [], collectedAt: null }) : ok([caso]),
    ));
    mount(<Routes><Route path="/escandalos/:id" element={<Escandalos />} /></Routes>, "/escandalos/caso-ficticio");
    await waitFor(() => expect(document.title).toContain("Caso Fictício de Teste"));
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content"))
      .toContain("Monitoramento não é acusação");
  });

  it("ficha do político: título com nome, cargo e partido/UF", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok([])));
    mount(<Routes><Route path="/politicos/:id" element={<PoliticoProfile />} /></Routes>, "/politicos/fulana-ficticia");
    await waitFor(() => expect(document.title).toContain("Fulana Fictícia"));
    expect(document.title).toContain("deputada federal");
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content")).toContain("(PF/SP)");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href"))
      .toBe("https://transparenciabr.website/politicos/fulana-ficticia");
  });

  it("município piloto: título com São Paulo (SP)", async () => {
    mount(<Routes><Route path="/municipio/:uf/:ibgeId" element={<MunicipioPage />} /></Routes>, "/municipio/SP/3550308");
    await waitFor(() => expect(document.title).toContain("São Paulo (SP)"));
  });

  it("município fora do piloto: não herda o nome do piloto nem no título nem na página", async () => {
    mount(<Routes><Route path="/municipio/:uf/:ibgeId" element={<MunicipioPage />} /></Routes>, "/municipio/RJ/3304557");
    expect(await screen.findByRole("heading", { name: /Município não identificado nesta base · RJ/ })).toBeTruthy();
    expect(document.title).not.toContain("São Paulo");
    expect(document.body.textContent).not.toContain("São Paulo · SP");
  });
});
