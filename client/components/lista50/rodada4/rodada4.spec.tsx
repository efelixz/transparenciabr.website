import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewsletterAprovados, PodcastAprovados, VideoCurtoAprovado } from "./DerivadosBlog";
import { FilaRevisaoAdmin } from "./FilaRevisaoAdmin";
import { DossiesSeedGate, MonitoramentoSemPromover } from "./MonitoramentoDossies";
import { BuscaCategoriasBlog, PostBlogPublico } from "./PostBlog";
import type { PostPublicoCliente } from "./comum";

const post: PostPublicoCliente = {
  slug: "exemplo-1234",
  titulo: "Economia em pauta: orçamento aprovado",
  categoria: "economia",
  categoriaRotulo: "Economia",
  resumo: "Resumo do post aprovado.",
  resumoRotulo: "Resumo automático a partir da fonte coletada, revisado antes de publicar.",
  fatos: ["A fonte oficial Agência Brasil (EBC) publicou o tema."],
  inferencias: [],
  numeros: [{ trecho: "aprovado por 300 votos", fonteUrl: "https://agenciabrasil.ebc.com.br/x" }],
  divergencia: { presente: false, texto: "Nenhuma divergência entre fontes foi registrada neste post." },
  contraditorio: { presente: false, texto: "Contraditório não consta na fonte coletada." },
  comoIssoTeAfeta: { presente: false, texto: "Impacto direto ainda não analisado." },
  fontes: [
    {
      nome: "Agência Brasil (EBC)",
      tipo: "oficial",
      rotulo: "Fonte oficial",
      url: "https://agenciabrasil.ebc.com.br/x",
      publicadoEm: "2026-12-13T10:00:00.000Z",
    },
  ],
  monitoramento: false,
  avisoMonitoramento: null,
  revisao: { registrada: true, revisadoEm: "2026-12-13T15:00:00.000Z", publicadoEm: "2026-12-13T15:00:00.000Z" },
};

describe("componentes lista50/rodada4", () => {
  it("32 fila: rejeitar só com motivo; aprovar chama callback; trilha visível", async () => {
    const onAprovar = vi.fn();
    const onRejeitar = vi.fn();
    render(
      <FilaRevisaoAdmin
        fila={[
          {
            slug: "rascunho-1",
            titulo: "Rascunho em revisão",
            categoria: "politica",
            criadoEm: "2026-12-13T12:00:00.000Z",
            monitoramento: false,
            avisoMonitoramento: null,
            fontes: [{ nome: "Agência Brasil (EBC)", rotulo: "Fonte oficial", url: "https://agenciabrasil.ebc.com.br/x" }],
            problemasGate: [],
            prontoParaAprovar: true,
          },
        ]}
        trilha={[{ slug: "antigo", decisao: "rejeitado", revisorId: "jefferson", motivo: "sem fonte", em: "2026-12-13T10:00:00.000Z" }]}
        onAprovar={onAprovar}
        onRejeitar={onRejeitar}
      />,
    );
    const rejeitar = screen.getByRole("button", { name: /Rejeitar com motivo/ }) as HTMLButtonElement;
    expect(rejeitar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Motivo da rejeição/), {
      target: { value: "número não confere" },
    });
    expect(rejeitar.disabled).toBe(false);
    fireEvent.click(rejeitar);
    expect(onRejeitar).toHaveBeenCalledWith("rascunho-1", "número não confere");
    fireEvent.click(screen.getByRole("button", { name: /Aprovar e publicar/ }));
    expect(onAprovar).toHaveBeenCalledWith("rascunho-1");
    expect(screen.getByText(/Trilha de revisão/)).toBeTruthy();
    expect(screen.getByText(/motivo: sem fonte/)).toBeTruthy();
  });

  it("32 fila vazia e sem callbacks é honesta", () => {
    render(<FilaRevisaoAdmin fila={[]} />);
    expect(screen.getByText(/Fila vazia/)).toBeTruthy();
    expect(screen.getByText(/só leitura/)).toBeTruthy();
  });

  it("33 post mostra fontes, divergência e contraditório (ausência visível)", () => {
    render(<PostBlogPublico post={post} />);
    expect(screen.getByText(/Fonte oficial/)).toBeTruthy();
    expect(screen.getByText(/Nenhuma divergência/)).toBeTruthy();
    expect(screen.getByText(/Contraditório não consta/)).toBeTruthy();
    expect(screen.getByText(/Revisão editorial registrada/)).toBeTruthy();
  });

  it("34 categorias com contagem e busca controlada", () => {
    const onBusca = vi.fn();
    render(
      <BuscaCategoriasBlog
        categorias={[{ id: "economia", rotulo: "Economia", publicados: 2 }]}
        categoriaAtiva={null}
        busca=""
        onBusca={onBusca}
        estadoVazio="Nenhum post publicado neste filtro ainda."
      />,
    );
    expect(screen.getByRole("button", { name: /Economia \(2\)/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Buscar nos posts publicados/), {
      target: { value: "orçamento" },
    });
    expect(onBusca).toHaveBeenCalledWith("orçamento");
    expect(screen.getByText(/Nenhum post publicado/)).toBeTruthy();
  });

  it("36–38 derivados mostram lacuna e fonte; nada finge envio/áudio", () => {
    render(
      <>
        <NewsletterAprovados
          env={{
            status: "lacuna",
            lacunas: ["Nenhum conteúdo aprovado."],
            limitacoes: [],
            dados: { cidade: "São Paulo", edicao: null, envioExterno: "desativado" },
          }}
        />
        <PodcastAprovados
          env={{
            status: "parcial",
            lacunas: [],
            limitacoes: [],
            dados: {
              episodio: {
                titulo: "Podcast diário (2026-12-13)",
                divulgacaoVoz: "Narração por voz sintética genérica, sem imitar nenhuma pessoa real.",
                duracaoEstimadaSegundos: 60,
                duracaoEstimativaRotulo: "Estimativa por palavras.",
                roteiro: [{ ordem: 1, texto: "Abertura.", fonteNome: null }],
                audio: { status: "lacuna", motivo: "Nenhum provedor de áudio configurado." },
              },
            },
          }}
        />
        <VideoCurtoAprovado
          env={{
            status: "ok",
            lacunas: [],
            limitacoes: [],
            dados: {
              video: {
                titulo: "Vídeo do post aprovado",
                fonteNome: "Agência Brasil (EBC)",
                fonteDominio: "agenciabrasil.ebc.com.br",
                duracaoEstimadaSegundos: 30,
                svg: "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
                cenas: [{ ordem: 1, textoNaTela: "Fonte: Agência Brasil (EBC)" }],
              },
            },
          }}
        />
      </>,
    );
    expect(screen.getByText(/Nenhuma edição gerada/)).toBeTruthy();
    expect(screen.getByText(/sem imitar nenhuma pessoa real/)).toBeTruthy();
    expect(screen.getByText(/Áudio em lacuna/)).toBeTruthy();
    expect(screen.getByText(/Fonte visível na tela: Agência Brasil/)).toBeTruthy();
  });

  it("39–40 monitoramento não acusa e dossiês mostram zero confirmados", () => {
    render(
      <>
        <MonitoramentoSemPromover
          itens={[
            {
              slug: "m1",
              titulo: "Investigação noticiada",
              rotulo: "Em monitoramento — notícia/alegação não confirmada (não é acusação)",
              presuncaoInocencia: "Vale a presunção de inocência até decisão judicial.",
              fontes: [{ nome: "Agência Brasil (EBC)", rotulo: "Fonte oficial", url: "https://agenciabrasil.ebc.com.br/x" }],
              motivoNaoPromove: "Sair de monitoramento exige documento primário e revisão dupla.",
            },
          ]}
        />
        <DossiesSeedGate
          dossies={[
            {
              id: "d1",
              titulo: "Dossiê em curadoria",
              reviewStatus: "aguardando_revisao_dupla",
              publicavelComoDossie: false,
              gatePronto: false,
              lacunasGate: ["revisão dupla pendente: segundo revisor não assinou"],
              confirmado: false,
            },
          ]}
          confirmados={0}
          segundoRevisor="Segundo revisor PENDENTE — decisão de Jefferson."
          presuncaoInocencia="Presunção de inocência: ser citado não significa culpa."
          lacuna="Sem segundo revisor, confirmados = 0 por desenho."
        />
      </>,
    );
    expect(screen.getAllByText(/não é acusação/).length).toBeGreaterThan(0);
    expect(screen.getByText(/confirmados: 0 de 1/)).toBeTruthy();
    expect(screen.getByText(/Segundo revisor PENDENTE/)).toBeTruthy();
    expect(screen.getByText(/não confirmado \(não publicar como dossiê\)/)).toBeTruthy();
  });
});
