/**
 * Lista 50, Rodada 5, item 50 — SEO por entidade e pré-render dinâmico
 * avaliado.
 *
 * Estado real reaproveitado (não reimplementado):
 * - Título/descrição por entidade já existem em shared/seo.ts
 *   (seoFichaPolitico, seoDetalheVotacao, seoCaso, seoMunicipio) e já
 *   são aplicados nas páginas dinâmicas via aplicarSeo — mas só depois
 *   do JS rodar e do dado carregar.
 * - Pré-render de META das rotas públicas estáticas já roda no build
 *   (scripts/prerender-seo.ts) e é servido sem redirect
 *   (server/seo-prerender.ts). Rota dinâmica continua servindo o
 *   index.html genérico para quem não executa JS (buscador sem
 *   renderização, preview de link).
 *
 * Esta rodada entrega: (1) auditoria executável dos títulos por
 * entidade (nome presente, unicidade, tamanho, canonical);
 * (2) gerador puro de meta de entidade sobre o molde do build — a peça
 * que faltava para pré-render dinâmico sob demanda com cache, sem SSR
 * completo; (3) o plano avaliado com evidência e custo/risco.
 * Nenhuma posição em buscador é prometida: SEO aqui é correção técnica
 * (título certo, canonical certo), não garantia de ranking.
 */
import { resolverSeo, urlCanonica, type SeoEntidade } from "@shared/seo";

export type { SeoEntidade };

export const SEM_PROMESSA_POSICAO =
  "Correção técnica de título/descrição/canonical não promete posição em buscador; ranking depende de fatores fora do site e não é garantido aqui.";

export type EntidadeSeoAuditavel = {
  /** Nome/título real da entidade como consta na fonte. */
  nome: string;
  caminho: string;
  seo: SeoEntidade;
};

export type AuditoriaSeoEntidades = {
  total: number;
  problemas: string[];
  titulosUnicos: number;
};

const TITULO_MAX = 90;
const DESCRICAO_MIN = 50;
const DESCRICAO_MAX = 200;

export function auditarSeoEntidades(
  entidades: readonly EntidadeSeoAuditavel[],
): AuditoriaSeoEntidades {
  const problemas: string[] = [];
  const titulos = new Map<string, number>();
  for (const e of entidades) {
    titulos.set(e.seo.titulo, (titulos.get(e.seo.titulo) ?? 0) + 1);
    if (!e.nome.trim() || !e.seo.titulo.includes(e.nome.trim())) {
      problemas.push(`${e.caminho}: título não contém o nome da entidade ("${e.nome}")`);
    }
    if (e.seo.titulo.length > TITULO_MAX) {
      problemas.push(`${e.caminho}: título com ${e.seo.titulo.length} caracteres (máx. ${TITULO_MAX})`);
    }
    if (e.seo.descricao.length < DESCRICAO_MIN || e.seo.descricao.length > DESCRICAO_MAX) {
      problemas.push(
        `${e.caminho}: descrição com ${e.seo.descricao.length} caracteres (esperado ${DESCRICAO_MIN}–${DESCRICAO_MAX})`,
      );
    }
    if (!resolverSeo(e.caminho).indexavel) {
      problemas.push(`${e.caminho}: caminho não indexável segundo shared/seo.ts`);
    }
  }
  for (const [titulo, vezes] of titulos) {
    if (vezes > 1) problemas.push(`título duplicado em ${vezes} entidades: "${titulo}"`);
  }
  return { total: entidades.length, problemas, titulosUnicos: titulos.size };
}

function escaparAttr(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function trocarMeta(html: string, seletor: RegExp, conteudo: string): string {
  if (!seletor.test(html)) throw new Error(`meta não encontrada no molde: ${seletor}`);
  return html.replace(seletor, `$1${escaparAttr(conteudo)}$2`);
}

/**
 * Meta de entidade sobre o molde construído (mesma técnica de
 * scripts/prerender-seo.ts, agora para rota dinâmica): título,
 * descrição, canonical e OG/Twitter da entidade, tudo escapado — nome
 * de entidade com `</title><script>` vira texto, não injeção.
 * Não pré-renderiza o corpo: conteúdo completo pede SSR ou
 * pré-render com dados (ver PLANO_PRERENDER_DINAMICO).
 */
export function gerarMetaEntidadeHtml(
  moldeHtml: string,
  entidade: EntidadeSeoAuditavel,
  siteUrl?: string,
): string {
  const canonica = urlCanonica(entidade.caminho, siteUrl);
  let html = moldeHtml;
  html = html.replace(
    /<title>[^<]*<\/title>/,
    `<title>${escaparAttr(entidade.seo.titulo)}</title>`,
  );
  html = trocarMeta(html, /(<meta name="description" content=")[^"]*(")/, entidade.seo.descricao);
  html = trocarMeta(html, /(<link rel="canonical" href=")[^"]*(")/, canonica);
  html = trocarMeta(html, /(<meta property="og:title" content=")[^"]*(")/, entidade.seo.titulo);
  html = trocarMeta(html, /(<meta property="og:description" content=")[^"]*(")/, entidade.seo.descricao);
  html = trocarMeta(html, /(<meta property="og:url" content=")[^"]*(")/, canonica);
  html = trocarMeta(html, /(<meta name="twitter:title" content=")[^"]*(")/, entidade.seo.titulo);
  html = trocarMeta(html, /(<meta name="twitter:description" content=")[^"]*(")/, entidade.seo.descricao);
  return html;
}

export type OpcaoPrerender = {
  id: string;
  estrategia: string;
  evidenciaAtual: string;
  custoRisco: string;
  recomendada: boolean;
};

/**
 * Plano avaliado com a evidência de hoje (medida nesta rodada e
 * registrada em docs/LISTA50_RODADA5.md). Decisão de implementar é do
 * coordenador/Jefferson; nada aqui promete posição em buscador.
 */
export const PLANO_PRERENDER_DINAMICO: readonly OpcaoPrerender[] = [
  {
    id: "meta-sob-demanda-cache",
    estrategia:
      "Servidor gera só a meta da entidade (gerarMetaEntidadeHtml) na primeira visita à rota dinâmica e cacheia por caminho+versão do registro; corpo continua SPA.",
    evidenciaAtual:
      "Técnica idêntica já roda no build para rotas estáticas (scripts/prerender-seo.ts) e o fallback já serve arquivo por rota sem redirect (server/seo-prerender.ts); falta ligar a consulta da entidade no fallback dinâmico.",
    custoRisco:
      "Baixo: sem SSR, sem dependência nova. Risco: meta velha se o registro mudar sem invalidar o cache — mitigar com TTL curto e chave por updatedAt quando houver.",
    recomendada: true,
  },
  {
    id: "prerender-top-n-deploy",
    estrategia:
      "No deploy, pré-renderizar meta+noscript das N entidades mais acessadas (fichas/votações) como arquivos estáticos.",
    evidenciaAtual:
      "Build já gera 1 arquivo por rota pública estática; entidades são milhares (513 deputados + 80 senadores só no Congresso), então top-N exige métrica de acesso real, hoje inexistente no repo.",
    custoRisco:
      "Médio: tempo de build e arquivos crescem com N; sem métrica de acesso, a escolha do top-N seria chute.",
    recomendada: false,
  },
  {
    id: "ssr-completo",
    estrategia:
      "Renderizar o corpo da página no servidor (SSR) para rotas dinâmicas.",
    evidenciaAtual:
      "Site é SPA Vite sem SSR; nenhuma infraestrutura de renderização no servidor existe hoje (server/ serve API + estático).",
    custoRisco:
      "Alto: mudança arquitetural (hidratação, dados por rota, cache, orçamento de desempenho do item 49). Só com decisão própria e medição de ganho.",
    recomendada: false,
  },
];
