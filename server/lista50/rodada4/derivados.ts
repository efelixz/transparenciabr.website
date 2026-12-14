import type { BlogPost } from "@shared/blog";
import type { ConteudoEntrada } from "../../lista3/rodada1/conteudo";
import {
  enfileirarEdicaoLocal,
  gerarEdicaoNewsletter,
  type AssinaturaNewsletter,
  type ItemOutboxLocal,
} from "../../lista3/rodada1/newsletter";
import { DIVULGACAO_VOZ, montarRoteiroPodcast } from "../../lista3/rodada1/podcast";
import type { Envelope } from "../../lista3/rodada1/tipos";
import { gerarVideoCurto } from "../../lista3/rodada1/videoCurto";

/**
 * Itens 36–38 — Newsletter, podcast e vídeo curto SÓ de post aprovado.
 *
 * Ligação blog → lista3/rodada1 (que já recusa tudo fora de "aprovado"):
 * aqui, "aprovado" exige status `publicado` E revisão registrada
 * (reviewerId + reviewedAt). Publicado sem revisão registrada — estado que
 * o gate não deveria permitir — é rebaixado na conversão e excluído com
 * lacuna, nunca derivado. Nenhum envio externo: newsletter vai para a fila
 * local deduplicada; podcast é roteiro (áudio em lacuna, sem provedor e
 * sem imitar voz real); vídeo é roteiro + SVG com a fonte na tela.
 */

export interface ConversaoBlog {
  entradas: ConteudoEntrada[];
  /** Publicados sem revisão registrada, excluídos por segurança. */
  excluidosSemRevisao: number;
  /** Posts com mais de uma fonte: o derivado cita a primeira e registra. */
  comFontesExtras: number;
}

export function blogParaConteudoEntrada(posts: BlogPost[]): ConversaoBlog {
  let excluidosSemRevisao = 0;
  let comFontesExtras = 0;
  const entradas = posts.map((post) => {
    const aprovado =
      post.status === "publicado" && Boolean(post.reviewerId) && Boolean(post.reviewedAt);
    if (post.status === "publicado" && !aprovado) excluidosSemRevisao += 1;
    if (post.sources.length > 1) comFontesExtras += 1;
    const fonte = post.sources[0];
    return {
      id: post.slug,
      titulo: post.title,
      resumo: post.summary,
      cidade: post.city?.name ?? null,
      uf: post.city?.uf ?? null,
      fonteNome: fonte?.sourceName ?? "",
      fonteUrl: fonte?.url ?? "",
      status: aprovado ? "aprovado" : post.status,
      aprovadoEm: aprovado ? post.reviewedAt : null,
      publicadoEm: post.publishedAt,
    } satisfies ConteudoEntrada;
  });
  return { entradas, excluidosSemRevisao, comFontesExtras };
}

function lacunasConversao(conversao: ConversaoBlog): string[] {
  const lacunas: string[] = [];
  if (conversao.excluidosSemRevisao > 0)
    lacunas.push(
      `${conversao.excluidosSemRevisao} post(s) publicado(s) sem revisão registrada foram excluídos do derivado (gate editorial).`,
    );
  if (conversao.comFontesExtras > 0)
    lacunas.push(
      `${conversao.comFontesExtras} post(s) têm mais de uma fonte; o derivado cita a primeira — todas seguem visíveis no post.`,
    );
  return lacunas;
}

function comLacunas<T>(env: Envelope<T>, extras: string[]): Envelope<T> {
  if (!extras.length) return env;
  return {
    ...env,
    status: env.status === "ok" ? "parcial" : env.status,
    lacunas: [...env.lacunas, ...extras],
  };
}

/** Item 36 — edição da cidade só de aprovados + fila local (sem provedor). */
export function newsletterDeAprovados(
  posts: BlogPost[],
  opts: {
    cidade: string;
    data: string;
    assinaturas?: AssinaturaNewsletter[];
    outboxExistente?: ItemOutboxLocal[];
    agora: string;
    limite?: number;
  },
): {
  envelope: ReturnType<typeof gerarEdicaoNewsletter>;
  filaLocal: ReturnType<typeof enfileirarEdicaoLocal> | null;
  envioExterno: "desativado";
} {
  const conversao = blogParaConteudoEntrada(posts);
  const envelope = comLacunas(
    gerarEdicaoNewsletter(conversao.entradas, {
      cidade: opts.cidade,
      data: opts.data,
      limite: opts.limite,
    }),
    [
      ...lacunasConversao(conversao),
      "Post aprovado sem cidade não entra na edição da cidade (pauta nacional não é misturada).",
    ],
  );
  const edicao = envelope.dados.edicao;
  const filaLocal = edicao
    ? enfileirarEdicaoLocal(edicao, opts.assinaturas ?? [], opts.outboxExistente ?? [], {
        canal: "local",
        agora: opts.agora,
      })
    : null;
  return { envelope, filaLocal, envioExterno: "desativado" };
}

/** Item 37 — roteiro de podcast só de aprovados; voz sintética genérica. */
export function podcastDeAprovados(
  posts: BlogPost[],
  opts: { data: string; cidade?: string | null; limite?: number; vozTipo?: string },
): ReturnType<typeof montarRoteiroPodcast> {
  if (opts.vozTipo && opts.vozTipo !== "sintetica_generica") {
    return {
      status: "lacuna",
      fonte: "Posts aprovados do blog",
      fonteUrl: null,
      periodo: opts.data || null,
      limitacoes: [DIVULGACAO_VOZ],
      lacunas: [
        `Voz "${opts.vozTipo}" recusada: só voz sintética genérica; nunca imitar pessoa real.`,
      ],
      dados: { episodio: null },
    };
  }
  const conversao = blogParaConteudoEntrada(posts);
  return comLacunas(
    montarRoteiroPodcast(conversao.entradas, {
      data: opts.data,
      cidade: opts.cidade ?? null,
      limite: opts.limite,
    }),
    lacunasConversao(conversao),
  );
}

/** Item 38 — vídeo curto (roteiro + SVG) de UM post aprovado, fonte na tela. */
export function videoCurtoDeAprovado(
  post: BlogPost | null | undefined,
): ReturnType<typeof gerarVideoCurto> {
  if (!post) return gerarVideoCurto(null);
  const conversao = blogParaConteudoEntrada([post]);
  return comLacunas(gerarVideoCurto(conversao.entradas[0]), lacunasConversao(conversao));
}
