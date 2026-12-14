import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  BuscaNaturalLigada, ComparadorLigado, ModoEleicaoLigado, PerfilLigado,
  type FetchFn,
} from "./componentes";

// Fixtures sintéticas de apresentação (não são dados reais).
const json = (corpo: unknown, status = 200): Response =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

const blocoLacuna = (item: number, titulo: string, dados: unknown) => ({
  item, titulo, estado: "lacuna", lacunas: [`Loader de ${titulo} não ligado (fixture).`], dados,
});

const perfilLacuna = {
  identidade: { politicoId: "p1", slug: "fulana-teste", nome: "Fulana Teste" },
  lacunaIdentidade: null,
  resumoLigacao: { comDado: 0, parcial: 0, lacuna: 7, total: 7 },
  blocos: {
    ficha30s: blocoLacuna(11, "Ficha em 30 segundos", {
      status: "sem-dado", aviso: "Só entra o que tem fonte oficial.",
      campos: [], indicadores: [],
      cobertura: { disponiveis: 0, total: 0, percentual: null, formula: "cobertura da ficha" },
    }),
    votoDecisivo: blocoLacuna(13, "Votos matematicamente decisivos", {
      status: "sem-dado", aviso: "Decisivo é matemática do placar.",
      lacuna: { status: "sem-dado", motivo: "Nenhuma votação carregada." },
      resumo: { votacoes: 0, decisivas: 0, naoDecisivas: 0, indeterminadas: 0 }, avaliacoes: [],
    }),
    quemFinancia: blocoLacuna(14, "Quem financia quem (TSE)", {
      status: "sem-dado", aviso: "Relação documentada não é acusação.",
      arestas: [], doadoresPF: [], doadoresPJ: [],
      totais: { PF: 0, PJ: 0, geral: 0, arestas: 0 },
      lacuna: { status: "sem-dado", motivo: "Nenhuma doação documentada carregada." },
    }),
    promessas: blocoLacuna(15, "Promessas documentadas", { publicas: [], emRevisao: 2, lacuna: "sem promessa publicável" }),
    discursoVoto: blocoLacuna(16, "Discurso × voto", { itens: [], lacuna: "sem pares", aviso: "nunca rótulo automático" }),
    linhaDoTempo: blocoLacuna(17, "Linha do tempo", {
      events: [], semData: [], gaps: ["cargos"], camadas: { oficial: 0, noticia: 0 }, aviso: "camadas separadas",
    }),
    card: blocoLacuna(18, "Card compartilhável (como votou)", { disponivel: false, svgDisponivel: false }),
  },
};

describe("componentes lista50/rodada2", () => {
  it("perfil ligado sem loaders: resumo honesto, lacunas nomeadas, sem card fingido", async () => {
    const fetchFn: FetchFn = async () => json(perfilLacuna);
    render(<PerfilLigado idOuSlug="fulana-teste" fetchFn={fetchFn} />);
    expect(await screen.findByText(/7 em lacuna, de 7/)).toBeTruthy();
    expect(screen.getByText(/Item 11 · Ficha em 30 segundos · sem dado carregado/)).toBeTruthy();
    expect(screen.getByText(/2 promessa\(s\) aguardando revisão editorial/)).toBeTruthy();
    expect(screen.getByText(/nunca há rótulo\s+automático de incoerência/)).toBeTruthy();
    expect(screen.getByText(/Camadas separadas: 0 evento\(s\) oficial\(is\) × 0 notícia\(s\)/)).toBeTruthy();
    expect(screen.getByText(/Card de compartilhamento indisponível/)).toBeTruthy();
    expect(screen.queryByText(/Baixar card/)).toBeNull();
  });

  it("perfil ligado: erro de rede é lacuna de carregamento, não ausência de dado", async () => {
    const fetchFn: FetchFn = async () => { throw new Error("rede fora"); };
    render(<PerfilLigado idOuSlug="fulana-teste" fetchFn={fetchFn} />);
    expect(await screen.findByText(/lacuna de carregamento, não ausência de dado/)).toBeTruthy();
  });

  it("comparador ligado sem perfis: lacuna, sem vencedor", async () => {
    const fetchFn: FetchFn = async () => json({
      item: 12, estado: "lacuna", a: null, b: null, camposExtras: [],
      lacunas: ["Loader do comparador não ligado (fixture)."],
      aviso: "Comparação descritiva: o portal não calcula vencedor.",
    });
    render(<ComparadorLigado a="x" b="y" fetchFn={fetchFn} />);
    expect(await screen.findByText(/não foi encontrado\/comparável/)).toBeTruthy();
    expect(screen.getByText(/não calcula vencedor/)).toBeTruthy();
  });

  it("busca ligada: exemplos do servidor e fora de escopo honesto", async () => {
    const fetchFn: FetchFn = async (url) => {
      if (!url.includes("?q=")) {
        return json({ status: "erro", motivo: "Informe uma pergunta.",
          perguntasSuportadas: ["Quem votou contra/a favor da PEC 26/2026?"] }, 400);
      }
      return json({
        status: "lacuna", fonte: "Busca determinística (sem IA)", fonteUrl: null, periodo: null,
        limitacoes: ["Reconhece apenas padrões listados."],
        lacunas: ["Pergunta fora do escopo suportado. Veja perguntasSuportadas."],
        dados: { pergunta: "quem é o melhor?", interpretacao: { intencao: "fora_de_escopo" },
          perguntasSuportadas: ["Quem votou contra/a favor da PEC 26/2026?"], resultado: null },
      });
    };
    render(<BuscaNaturalLigada fetchFn={fetchFn} />);
    expect(await screen.findByText(/Quem votou contra\/a favor da PEC 26\/2026/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Sua pergunta"), { target: { value: "quem é o melhor?" } });
    fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
    expect(await screen.findByText(/Fora do escopo suportado/)).toBeTruthy();
    expect(screen.getAllByText(/Pergunta fora do escopo suportado/).length).toBeGreaterThan(0);
  });

  it("modo eleição ligado: calendário TSE + lacunas + sem dado pessoal", async () => {
    const fetchFn: FetchFn = async () => json({
      eleicao: {
        status: "lacuna", fonte: "TSE — Resolução nº 23.760/2026",
        fonteUrl: "https://www.tse.jus.br/teste", periodo: "Eleições Gerais de 2026",
        limitacoes: [], lacunas: ["Loader de candidaturas TSE não ligado (fixture)."],
        dados: {
          fase: "pos_eleicao", uf: "SP",
          calendario: [{ data: "2026-10-04", ate: null, evento: "1º turno das Eleições Gerais de 2026" }],
          porCargo: [{ cargo: "governador", rotulo: "Governador", candidatos: [] }],
        },
      },
      calendario: {
        proximos: [], passados: [], semDataConfirmada: [],
        documentosCitadosNasFontes: [], aviso: "Confira sempre no site oficial do TSE.", lacuna: null,
      },
      orientacaoLocalVotacao: {
        passos: ["Consulte no canal oficial do TSE/TRE."],
        lacuna: "Não exibimos o local de votação de ninguém.",
      },
      lacunas: ["Loader de candidaturas TSE não ligado (fixture)."],
    });
    render(<ModoEleicaoLigado uf="SP" fetchFn={fetchFn} />);
    expect(await screen.findByText(/calendário oficial do TSE · fase: pos_eleicao/)).toBeTruthy();
    expect(screen.getByText(/1º turno das Eleições Gerais de 2026/)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/Loader de candidaturas TSE não ligado/).length).toBeGreaterThan(0));
    expect(screen.getByText(/Não exibimos o local de votação de ninguém/)).toBeTruthy();
  });
});
