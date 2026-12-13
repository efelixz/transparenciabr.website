/**
 * Lista 5 · Rodada 3 (itens 11 e 13) — aplica meta por rota no cliente.
 *
 * Rotas públicas estáticas têm meta pré-renderizada no build
 * (scripts/prerender-seo.ts); rotas dinâmicas aplicam o título da
 * entidade via JavaScript quando o dado carrega (seoFichaPolitico,
 * seoDetalheVotacao, seoCaso, seoMunicipio em @shared/seo).
 */
import {
  SITE_URL_PADRAO,
  breadcrumbJsonLd,
  OG_IMAGEM_ALT,
  OG_IMAGEM_ALTURA,
  OG_IMAGEM_CAMINHO,
  OG_IMAGEM_LARGURA,
  SITE_NAME,
  faqJsonLd,
  organizacaoJsonLd,
  resolverSeo,
  urlCanonica,
  websiteJsonLd,
} from "@shared/seo";

export interface SeoOverride {
  titulo?: string;
  descricao?: string;
  tipoOg?: "website" | "article";
  /** JSON-LD extra da página (ex.: Article do post). null remove. */
  jsonLdExtra?: Record<string, unknown> | null;
  /** Nome real da entidade para a folha do BreadcrumbList (rota dinâmica). */
  nomeFolha?: string | null;
}

function definirMeta(seletor: string, criar: () => HTMLMetaElement, conteudo: string) {
  let el = document.head.querySelector<HTMLMetaElement>(seletor);
  if (!el) {
    el = criar();
    document.head.appendChild(el);
  }
  el.setAttribute("content", conteudo);
}

function metaNome(nome: string) {
  return () => {
    const el = document.createElement("meta");
    el.setAttribute("name", nome);
    return el;
  };
}

function metaPropriedade(prop: string) {
  return () => {
    const el = document.createElement("meta");
    el.setAttribute("property", prop);
    return el;
  };
}

function definirJsonLd(id: string, dados: Record<string, unknown> | null) {
  const existente = document.head.querySelector<HTMLScriptElement>(`script[data-seo-jsonld="${id}"]`);
  if (!dados) {
    existente?.remove();
    return;
  }
  const el = existente ?? document.createElement("script");
  el.setAttribute("type", "application/ld+json");
  el.setAttribute("data-seo-jsonld", id);
  el.textContent = JSON.stringify(dados);
  if (!existente) document.head.appendChild(el);
}

/** Aplica título, descrição, canonical, OG/Twitter, robots e JSON-LD da rota. */
export function aplicarSeo(pathname: string, override: SeoOverride = {}): void {
  if (typeof document === "undefined") return;
  const seo = resolverSeo(pathname);
  const titulo = override.titulo ?? seo.titulo;
  const descricao = override.descricao ?? seo.descricao;
  const tipoOg = override.tipoOg ?? seo.tipoOg;
  // Canonical sempre no domínio de produção: preview/staging não se
  // declara canônico de si mesmo (duplicaria a página no índice).
  const origem = SITE_URL_PADRAO;
  const canonica = urlCanonica(seo.caminhoCanonico, origem);
  const imagem = urlCanonica(OG_IMAGEM_CAMINHO, origem);

  document.title = titulo;
  definirMeta('meta[name="description"]', metaNome("description"), descricao);
  definirMeta('meta[name="robots"]', metaNome("robots"), seo.indexavel ? "index, follow" : "noindex, nofollow");

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", canonica);

  definirMeta('meta[property="og:title"]', metaPropriedade("og:title"), titulo);
  definirMeta('meta[property="og:description"]', metaPropriedade("og:description"), descricao);
  definirMeta('meta[property="og:type"]', metaPropriedade("og:type"), tipoOg);
  definirMeta('meta[property="og:url"]', metaPropriedade("og:url"), canonica);
  definirMeta('meta[property="og:site_name"]', metaPropriedade("og:site_name"), SITE_NAME);
  definirMeta('meta[property="og:locale"]', metaPropriedade("og:locale"), "pt_BR");
  definirMeta('meta[property="og:image"]', metaPropriedade("og:image"), imagem);
  definirMeta('meta[property="og:image:width"]', metaPropriedade("og:image:width"), String(OG_IMAGEM_LARGURA));
  definirMeta('meta[property="og:image:height"]', metaPropriedade("og:image:height"), String(OG_IMAGEM_ALTURA));
  definirMeta('meta[property="og:image:alt"]', metaPropriedade("og:image:alt"), OG_IMAGEM_ALT);
  definirMeta('meta[property="og:image:type"]', metaPropriedade("og:image:type"), "image/png");

  // og-image.png é 1200×630 (check-up SEO 2026-12-13): cartão grande.
  definirMeta('meta[name="twitter:card"]', metaNome("twitter:card"), "summary_large_image");
  definirMeta('meta[name="twitter:title"]', metaNome("twitter:title"), titulo);
  definirMeta('meta[name="twitter:description"]', metaNome("twitter:description"), descricao);
  definirMeta('meta[name="twitter:image"]', metaNome("twitter:image"), imagem);
  definirMeta('meta[name="twitter:image:alt"]', metaNome("twitter:image:alt"), OG_IMAGEM_ALT);

  const caminho = seo.caminhoCanonico;
  definirJsonLd("organizacao", caminho === "/" || caminho === "/como-trabalhamos" ? organizacaoJsonLd(origem) : null);
  definirJsonLd("website", caminho === "/" ? websiteJsonLd(origem) : null);
  definirJsonLd("faq", caminho === "/como-trabalhamos" ? faqJsonLd() : null);
  definirJsonLd("breadcrumb", breadcrumbJsonLd(caminho, origem, override.nomeFolha));
  if (override.jsonLdExtra !== undefined) definirJsonLd("extra", override.jsonLdExtra);
  else if (!caminho.startsWith("/blog/")) definirJsonLd("extra", null);
}
