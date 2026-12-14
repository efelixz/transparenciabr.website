import {
  BLOG_CATEGORIES,
  BLOG_CATEGORY_LABELS,
  type BlogCategory,
  type BlogPost,
} from "@shared/blog";
import { buildBlogRss, buildSitemap, normalizeText } from "../../blog/core";
import { rotuloTipoFonte } from "./fontesOficiais";
import { AVISO_MONITORAMENTO } from "./revisao";

/**
 * Itens 33–35 — Post público, categorias/busca e RSS/sitemap.
 *
 * Regra única: só `publicado` (com revisão registrada) aparece. Rascunho,
 * em revisão e rejeitado nunca vazam para lista, busca, RSS ou sitemap —
 * o filtro é reaplicado aqui mesmo se o loader entregar tudo.
 * Divergência/contraditório ausentes viram estado honesto visível
 * ("não registrado"), nunca silêncio nem texto inventado.
 */

export interface SecaoEditorial {
  presente: boolean;
  texto: string;
}

export interface PostPublico {
  slug: string;
  titulo: string;
  categoria: BlogCategory;
  categoriaRotulo: string;
  resumo: string;
  resumoRotulo: string;
  fatos: string[];
  inferencias: string[];
  numeros: Array<{ trecho: string; fonteUrl: string }>;
  divergencia: SecaoEditorial;
  contraditorio: SecaoEditorial;
  comoIssoTeAfeta: SecaoEditorial;
  fontes: Array<{
    nome: string;
    tipo: "oficial" | "imprensa";
    rotulo: string;
    url: string;
    publicadoEm: string | null;
    coletadoEm: string;
  }>;
  monitoramento: boolean;
  avisoMonitoramento: string | null;
  /** Revisão registrada sem expor o id interno do revisor. */
  revisao: { registrada: boolean; revisadoEm: string | null; publicadoEm: string | null };
  cidade: BlogPost["city"];
  politicoSlugs: string[];
}

const secao = (texto: string | null, ausencia: string): SecaoEditorial =>
  texto?.trim()
    ? { presente: true, texto: texto.trim() }
    : { presente: false, texto: ausencia };

/** View-model público; null para qualquer post não publicado. */
export function montarPostPublico(post: BlogPost): PostPublico | null {
  if (post.status !== "publicado") return null;
  const monitoramento = post.category === "escandalos-monitoramento";
  return {
    slug: post.slug,
    titulo: post.title,
    categoria: post.category,
    categoriaRotulo: BLOG_CATEGORY_LABELS[post.category],
    resumo: post.summary,
    resumoRotulo: "Resumo automático a partir da fonte coletada, revisado antes de publicar.",
    fatos: post.facts,
    inferencias: post.inferences,
    numeros: post.numbers.map((n) => ({ trecho: n.excerpt, fonteUrl: n.sourceUrl })),
    divergencia: secao(
      post.divergence,
      "Nenhuma divergência entre fontes foi registrada neste post. Se outra fonte trouxer versão diferente, ela entra aqui — sem vencedor escolhido sem documento.",
    ),
    contraditorio: secao(
      post.counterpoint,
      "Contraditório/resposta do citado não consta na fonte coletada. Ausência registrada, não preenchida por presunção.",
    ),
    comoIssoTeAfeta: secao(
      post.howItAffectsYou,
      "Impacto direto ainda não analisado para este post.",
    ),
    fontes: post.sources.map((s) => ({
      nome: s.sourceName,
      tipo: s.kind,
      rotulo: rotuloTipoFonte(s.kind),
      url: s.url,
      publicadoEm: s.publishedAt,
      coletadoEm: s.collectedAt,
    })),
    monitoramento,
    avisoMonitoramento: monitoramento ? AVISO_MONITORAMENTO : null,
    revisao: {
      registrada: Boolean(post.reviewerId && post.reviewedAt),
      revisadoEm: post.reviewedAt,
      publicadoEm: post.publishedAt,
    },
    cidade: post.city,
    politicoSlugs: post.politicianSlugs,
  };
}

export const apenasPublicados = (posts: BlogPost[]): BlogPost[] =>
  posts.filter((p) => p.status === "publicado");

/** Item 34 — categorias com contagem só de publicados + busca sem acento. */
export function buscarPostsPublicados(
  posts: BlogPost[],
  filtros: { categoria?: string | null; q?: string | null; limite?: number } = {},
): {
  posts: PostPublico[];
  categorias: Array<{ id: BlogCategory; rotulo: string; publicados: number }>;
  estadoVazio: string | null;
  erro: string | null;
} {
  const publicados = apenasPublicados(posts);
  const categorias = BLOG_CATEGORIES.map((id) => ({
    id,
    rotulo: BLOG_CATEGORY_LABELS[id],
    publicados: publicados.filter((p) => p.category === id).length,
  }));
  if (
    filtros.categoria &&
    !(BLOG_CATEGORIES as readonly string[]).includes(filtros.categoria)
  ) {
    return {
      posts: [],
      categorias,
      estadoVazio: null,
      erro: `Categoria inválida. Use uma de: ${BLOG_CATEGORIES.join(", ")}.`,
    };
  }
  const termo = filtros.q ? normalizeText(filtros.q).slice(0, 120) : "";
  const limite = Math.max(1, Math.min(filtros.limite ?? 30, 100));
  const filtrados = publicados
    .filter((p) => !filtros.categoria || p.category === filtros.categoria)
    .filter(
      (p) =>
        !termo ||
        normalizeText(`${p.title} ${p.summary} ${p.facts.join(" ")}`).includes(termo),
    )
    .sort((a, b) =>
      (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt),
    )
    .slice(0, limite);
  return {
    posts: filtrados
      .map(montarPostPublico)
      .filter((p): p is PostPublico => p !== null),
    categorias,
    estadoVazio:
      filtrados.length === 0
        ? "Nenhum post publicado neste filtro ainda. Rascunhos só aparecem após revisão editorial registrada."
        : null,
    erro: null,
  };
}

/** Item 35 — RSS/sitemap do blog, só publicados (filtro reaplicado aqui). */
export function rssBlogPublicados(posts: BlogPost[], siteUrl: string): string {
  return buildBlogRss(apenasPublicados(posts), siteUrl.replace(/\/$/, ""));
}

export function sitemapBlogPublicados(posts: BlogPost[], siteUrl: string): string {
  return buildSitemap(apenasPublicados(posts), siteUrl.replace(/\/$/, ""));
}

/** Auditoria anti-vazamento: nenhum slug não publicado pode estar no XML. */
export function slugsNaoPublicadosNoXml(xml: string, posts: BlogPost[]): string[] {
  return posts
    .filter((p) => p.status !== "publicado" && xml.includes(p.slug))
    .map((p) => p.slug);
}
