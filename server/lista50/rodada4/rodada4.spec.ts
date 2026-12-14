import { describe, expect, it } from "vitest";
import type { BlogPost } from "@shared/blog";
import { buildDraft, publishPost, type RawFeedItem } from "../../blog/core";
import { BLOG_SOURCES } from "../../blog/sources";
import {
  blogParaConteudoEntrada,
  newsletterDeAprovados,
  podcastDeAprovados,
  videoCurtoDeAprovado,
} from "./derivados";
import {
  avaliarFontesBlog,
  fontesParaColeta,
  planoColetaBlog,
  validarHabilitacao,
} from "./fontesOficiais";
import {
  auditarDossiesSeed,
  listarMonitoramento,
  tentarPromoverMonitoramento,
} from "./monitoramento";
import {
  buscarPostsPublicados,
  montarPostPublico,
  rssBlogPublicados,
  sitemapBlogPublicados,
  slugsNaoPublicadosNoXml,
} from "./postPublico";
import { aplicarDecisaoRevisao, montarFilaRevisao } from "./revisao";
import { registerLista50Rodada4Routes } from "./routes";

const AGORA = "2026-12-13T15:00:00.000Z";
const agenciaBrasil = BLOG_SOURCES[0];

function rascunho(item: Partial<RawFeedItem> = {}, extra: Partial<BlogPost> = {}): BlogPost {
  const draft = buildDraft({
    item: {
      title: "Câmara aprova projeto de lei do orçamento",
      link: "https://agenciabrasil.ebc.com.br/politica/noticia/2026-12/exemplo",
      description: "O plenário aprovou o texto por 300 votos. O valor previsto é de R$ 10 bilhões.",
      publishedAt: "2026-12-13T10:00:00.000Z",
      guid: "1",
      ...item,
    },
    source: agenciaBrasil,
    collectedAt: AGORA,
  });
  if (!draft) throw new Error("fixture sem categoria");
  return { ...draft, ...extra };
}

const publicado = (extra: Partial<BlogPost> = {}): BlogPost => ({
  ...publishPost(rascunho(), "jefferson", AGORA),
  ...extra,
});

describe("31 fontes oficiais conferidas", () => {
  it("só Agência Brasil coleta; demais desligadas com lacuna documentada", () => {
    expect(fontesParaColeta().map((f) => f.id)).toEqual(["agencia-brasil"]);
    const avaliadas = avaliarFontesBlog();
    for (const fonte of avaliadas.filter((f) => f.id !== "agencia-brasil")) {
      expect(fonte.habilitada).toBe(false);
      expect(fonte.podeColetar).toBe(false);
      expect(fonte.lacuna).toContain("Lacuna");
    }
    const plano = planoColetaBlog();
    expect(plano.coletando).toEqual(["Agência Brasil (EBC)"]);
    expect(plano.desligadasComLacuna).toHaveLength(5);
  });

  it("gate de habilitação recusa sem feed/termos conferidos", () => {
    const camara = BLOG_SOURCES.find((s) => s.id === "agencia-camara")!;
    const gate = validarHabilitacao(camara, undefined);
    expect(gate.ok).toBe(false);
    const ok = validarHabilitacao(camara, {
      sourceId: camara.id,
      feedConferidoEm: "2026-12-14",
      termosConferidosEm: "2026-12-14",
      termosResumo: "conferido em staging (fixture)",
      ultimaTentativa: "fixture",
    });
    expect(ok.ok).toBe(true);
  });
});

describe("32 fila de revisão", () => {
  it("lista pendentes com checklist e estado vazio honesto", () => {
    const fila = montarFilaRevisao([rascunho(), publicado()]);
    expect(fila.resumo.total).toBe(1);
    expect(fila.fila[0].prontoParaAprovar).toBe(true);
    expect(fila.fila[0].fontes[0].rotulo).toBe("Fonte oficial");
    expect(montarFilaRevisao([]).estadoVazio).toContain("Fila vazia");
  });

  it("aprovar publica pelo gate e gera trilha; sem revisor recusa", () => {
    const ok = aplicarDecisaoRevisao(rascunho(), "aprovar", "jefferson", AGORA);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.post.status).toBe("publicado");
      expect(ok.trilha).toMatchObject({ decisao: "aprovado", revisorId: "jefferson" });
    }
    expect(aplicarDecisaoRevisao(rascunho(), "aprovar", "", AGORA).ok).toBe(false);
    expect(aplicarDecisaoRevisao(publicado(), "aprovar", "jefferson", AGORA).ok).toBe(false);
  });

  it("rejeitar exige motivo registrado e gera trilha", () => {
    expect(aplicarDecisaoRevisao(rascunho(), "rejeitar", "jefferson", AGORA).ok).toBe(false);
    const ok = aplicarDecisaoRevisao(rascunho(), "rejeitar", "jefferson", AGORA, "número não confere com a fonte");
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.post.status).toBe("rejeitado");
      expect(ok.trilha.motivo).toContain("número não confere");
    }
  });

  it("gate barra aprovação de post sem fonte", () => {
    const semFonte = rascunho({}, { sources: [], numbers: [] });
    const resultado = aplicarDecisaoRevisao(semFonte, "aprovar", "jefferson", AGORA);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.motivo).toContain("sem fonte");
    expect(montarFilaRevisao([semFonte]).fila[0].prontoParaAprovar).toBe(false);
  });
});

describe("33–35 post público, busca e RSS/sitemap", () => {
  it("não publicado não vira post público; divergência/contraditório honestos", () => {
    expect(montarPostPublico(rascunho())).toBeNull();
    const publico = montarPostPublico(publicado())!;
    expect(publico.divergencia.presente).toBe(false);
    expect(publico.divergencia.texto).toContain("Nenhuma divergência");
    expect(publico.contraditorio.presente).toBe(false);
    expect(publico.fontes[0].rotulo).toBe("Fonte oficial");
    expect(publico.revisao.registrada).toBe(true);
    const comDivergencia = montarPostPublico(
      publicado({ divergence: "Fonte A diz X; fonte B diz Y.", counterpoint: "Citado negou." }),
    )!;
    expect(comDivergencia.divergencia).toEqual({ presente: true, texto: "Fonte A diz X; fonte B diz Y." });
    expect(comDivergencia.contraditorio.presente).toBe(true);
  });

  it("imprensa é rotulada como alegação, não fato", () => {
    const post = publicado();
    post.sources = [{ ...post.sources[0], kind: "imprensa", sourceName: "Veículo X" }];
    expect(montarPostPublico(post)!.fontes[0].rotulo).toContain("alegação noticiada");
  });

  it("busca/categorias só contam publicados; categoria inválida é erro", () => {
    const posts = [publicado(), rascunho({ link: "https://agenciabrasil.ebc.com.br/politica/noticia/2026-12/outro" })];
    const busca = buscarPostsPublicados(posts, { q: "orcamento" }); // sem acento
    expect(busca.posts).toHaveLength(1);
    expect(busca.posts[0].categoria).toBe("economia"); // termo "orçamento" classifica
    expect(busca.categorias.find((c) => c.id === "economia")?.publicados).toBe(1);
    expect(buscarPostsPublicados(posts, { categoria: "fofoca" }).erro).toContain("inválida");
    expect(buscarPostsPublicados([], {}).estadoVazio).toContain("Nenhum post publicado");
  });

  it("RSS e sitemap não vazam slug não publicado", () => {
    const posts = [
      publicado(),
      rascunho({ title: "Senado vota projeto de lei sigiloso", link: "https://agenciabrasil.ebc.com.br/politica/noticia/2026-12/rascunho" }),
    ];
    for (const xml of [rssBlogPublicados(posts, "https://transparenciabr.website"), sitemapBlogPublicados(posts, "https://transparenciabr.website")]) {
      expect(xml).toContain(posts[0].slug);
      expect(slugsNaoPublicadosNoXml(xml, posts)).toEqual([]);
    }
  });
});

describe("36–38 derivados só de aprovados", () => {
  const comCidade = publicado({
    city: { uf: "SP", ibgeId: "3550308", name: "São Paulo" },
  });

  it("conversão rebaixa publicado sem revisão registrada", () => {
    const semRevisao = publicado({ reviewerId: null, reviewedAt: null });
    const conversao = blogParaConteudoEntrada([semRevisao, rascunho()]);
    expect(conversao.excluidosSemRevisao).toBe(1);
    expect(conversao.entradas.every((e) => e.status !== "aprovado")).toBe(true);
  });

  it("newsletter da cidade só de aprovado, fila local, sem envio externo", () => {
    const resultado = newsletterDeAprovados([comCidade, rascunho()], {
      cidade: "São Paulo",
      data: "2026-12-13",
      assinaturas: [
        {
          id: "nl-1",
          email: "a@exemplo.com",
          cidade: "São Paulo",
          status: "ativa",
          consentimento: {
            optInExplicito: true,
            textoVersao: "newsletter-cidade-v1",
            consentidoEm: AGORA,
            origem: "fixture",
          },
          descadastradoEm: null,
        },
      ],
      agora: AGORA,
    });
    expect(resultado.envioExterno).toBe("desativado");
    expect(resultado.envelope.dados.edicao?.itens).toHaveLength(1);
    expect(resultado.filaLocal?.ok).toBe(true);
    if (resultado.filaLocal?.ok) {
      expect(resultado.filaLocal.novos[0].status).toBe("na_fila_local");
      expect(resultado.filaLocal.novos[0].destinatarioMascarado).not.toContain("a@exemplo");
    }
    const vazia = newsletterDeAprovados([rascunho()], {
      cidade: "São Paulo",
      data: "2026-12-13",
      agora: AGORA,
    });
    expect(vazia.envelope.dados.edicao).toBeNull();
    expect(vazia.filaLocal).toBeNull();
  });

  it("podcast: roteiro de aprovado, áudio em lacuna, voz real recusada", () => {
    const env = podcastDeAprovados([publicado(), rascunho()], { data: "2026-12-13" });
    expect(env.dados.episodio).not.toBeNull();
    expect(env.dados.episodio!.audio.status).toBe("lacuna");
    expect(env.dados.episodio!.divulgacaoVoz).toContain("sem imitar");
    const recusado = podcastDeAprovados([publicado()], {
      data: "2026-12-13",
      vozTipo: "clone_de_apresentador",
    });
    expect(recusado.dados.episodio).toBeNull();
    expect(recusado.lacunas.join(" ")).toContain("recusada");
    expect(podcastDeAprovados([rascunho()], { data: "2026-12-13" }).dados.episodio).toBeNull();
  });

  it("vídeo curto: SVG com fonte na tela; rascunho recusado", () => {
    const env = videoCurtoDeAprovado(publicado());
    expect(env.dados.video).not.toBeNull();
    expect(env.dados.video!.svg).toContain("Fonte: Agência Brasil (EBC)");
    const cenas = env.dados.video!.cenas;
    expect(cenas[cenas.length - 1].textoNaTela).toContain("Fonte:");
    expect(videoCurtoDeAprovado(rascunho()).dados.video).toBeNull();
    expect(videoCurtoDeAprovado(null).status).toBe("lacuna");
  });
});

describe("39–40 monitoramento e dossiês seed", () => {
  const monitoramento = () =>
    rascunho({
      title: "Polícia Federal abre investigação sobre fraude em contrato",
      link: "https://agenciabrasil.ebc.com.br/politica/noticia/2026-12/monitoramento",
      description: "A investigação foi aberta nesta semana, segundo a fonte oficial.",
    });

  it("monitoramento rotulado, presunção visível, promoção recusada", () => {
    const lista = listarMonitoramento([monitoramento(), publicado()]);
    expect(lista.total).toBe(1);
    expect(lista.promovidos).toBe(0);
    expect(lista.itens[0].rotulo).toContain("não é acusação");
    expect(lista.itens[0].presuncaoInocencia).toContain("presunção de inocência");
    expect(tentarPromoverMonitoramento(lista.itens[0].slug).ok).toBe(false);
  });

  it("dossiês seed: segundo revisor pendente e zero confirmados por desenho", () => {
    const auditoria = auditarDossiesSeed();
    expect(auditoria.total).toBeGreaterThan(0);
    expect(auditoria.confirmados).toBe(0);
    expect(auditoria.segundoRevisor).toContain("PENDENTE");
    expect(auditoria.dossies.every((d) => !d.confirmado && !d.publicavelComoDossie)).toBe(true);
    expect(
      auditoria.dossies.some((d) => d.lacunasGate.some((l) => l.includes("segundo revisor"))),
    ).toBe(true);
    // Nomear o revisor não confirma nada sozinho: gate continua pendente.
    expect(auditarDossiesSeed({ segundoRevisorNomeado: "Pessoa Fixture" }).confirmados).toBe(0);
  });
});

describe("rotas (fiação)", () => {
  it("registra rotas públicas e admin sem publicar nada", () => {
    const rotas: string[] = [];
    const app = {
      get: (path: string) => rotas.push(`GET ${path}`),
      post: (path: string) => rotas.push(`POST ${path}`),
    };
    registerLista50Rodada4Routes(app as never, {
      requireAdmin: ((_req: unknown, _res: unknown, next: () => void) => next()) as never,
    });
    expect(rotas).toContain("GET /api/lista50/rodada4/blog/fontes");
    expect(rotas).toContain("GET /api/lista50/rodada4/admin/revisao");
    expect(rotas).toContain("POST /api/lista50/rodada4/admin/revisao/:slug/rejeitar");
    expect(rotas).toContain("POST /api/lista50/rodada4/admin/derivados/podcast");
  });
});
