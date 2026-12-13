/**
 * Lista 5 · Rodada 3 (itens 11–13) — SEO técnico, sitemap/robots e
 * dados estruturados. Fonte única das rotas públicas: cliente (meta por
 * rota), servidor (sitemap.xml/robots.txt) e testes leem daqui, para a
 * lista de rotas não divergir entre App.tsx, sitemap e robots.
 *
 * Honestidade: nenhum rating/avaliação é emitido (não existe), nenhuma
 * data de atualização é inventada para página estática (lastmod só em
 * post publicado, com a data real do post) e a imagem OG é o asset já
 * existente no repo (`public/icon-512.png`, quadrado 512×512) — não há
 * imagem 1200×630 no repo; essa é uma lacuna registrada, não preenchida
 * com arte inventada.
 */

export const SITE_NAME = "TransparênciaBR";
export const SITE_URL_PADRAO = "https://transparenciabr.website";
export const SITE_DESCRICAO =
  "TransparênciaBR — plataforma de transparência política e econômica. Acompanhe votações da Câmara e do Senado, fichas de políticos, indicadores econômicos e casos em monitoramento, com fontes oficiais verificáveis.";
/** Asset existente no repo. Lacuna: não é 1200×630 (é quadrado 512×512). */
export const OG_IMAGEM_CAMINHO = "/icon-512.png";
export const OG_IMAGEM_LARGURA = 512;
export const OG_IMAGEM_ALTURA = 512;
export const OG_IMAGEM_ALT = "Logotipo do TransparênciaBR";

export interface RotaPublicaSeo {
  path: string;
  titulo: string;
  descricao: string;
  /** Prioridade relativa no sitemap (0–1); é dica para buscador, não fato. */
  prioridade: number;
}

/** Rotas públicas indexáveis — espelha as rotas públicas de client/App.tsx. */
export const ROTAS_PUBLICAS: readonly RotaPublicaSeo[] = [
  { path: "/", titulo: "TransparênciaBR — Inteligência de Dados & Transparência", descricao: SITE_DESCRICAO, prioridade: 1 },
  { path: "/explorar", titulo: "Explorar — TransparênciaBR", descricao: "Busque políticos, votações, contratos e indicadores públicos com fonte oficial identificada.", prioridade: 0.8 },
  { path: "/politicos", titulo: "Políticos — TransparênciaBR", descricao: "Fichas de deputados, senadores e demais agentes públicos com cargo, partido, votos e gastos, sempre com a fonte de cada dado.", prioridade: 0.9 },
  { path: "/votacoes", titulo: "Votações — TransparênciaBR", descricao: "Votações da Câmara e do Senado: pauta, resultado e como cada parlamentar votou, a partir dos dados abertos das duas casas.", prioridade: 0.9 },
  { path: "/radar-regional", titulo: "Radar regional — TransparênciaBR", descricao: "Indicadores e dados públicos por estado e município, com fonte, período e limitações de cada série.", prioridade: 0.7 },
  { path: "/verificador", titulo: "Verificador — TransparênciaBR", descricao: "Busca determinística em fontes oficiais para conferir proposições e afirmações. Sem IA: o resultado mostra onde foi procurado.", prioridade: 0.7 },
  { path: "/economia", titulo: "Economia — TransparênciaBR", descricao: "Indicadores econômicos oficiais (Banco Central e IBGE) com série, data e fonte de cada número.", prioridade: 0.8 },
  { path: "/contratos", titulo: "Contratos públicos — TransparênciaBR", descricao: "Contratos e compras públicas do PNCP com órgão, fornecedor, valor e período. Contrato não é irregularidade.", prioridade: 0.8 },
  { path: "/supersalarios", titulo: "Supersalários — TransparênciaBR", descricao: "Remunerações acima do teto constitucional a partir de dados oficiais de folha, com período e fonte.", prioridade: 0.6 },
  { path: "/simulador", titulo: "Simulador — TransparênciaBR", descricao: "Simulações rotuladas como simulação, com premissas visíveis. Resultado de simulação não é previsão nem dado oficial.", prioridade: 0.5 },
  { path: "/escandalos", titulo: "Casos e dossiês — TransparênciaBR", descricao: "Casos em monitoramento e dossiês com documento vinculado. Monitoramento não é acusação; investigação não é condenação.", prioridade: 0.8 },
  { path: "/jovem-cidadao", titulo: "Jovem cidadão — TransparênciaBR", descricao: "Transparência pública em linguagem simples para quem está começando a acompanhar política e dinheiro público.", prioridade: 0.6 },
  { path: "/blog", titulo: "Blog — TransparênciaBR", descricao: "Notícias coletadas de fontes identificadas, com resumo automático rotulado e revisão editorial antes de publicar.", prioridade: 0.7 },
  { path: "/como-trabalhamos", titulo: "Como trabalhamos — TransparênciaBR", descricao: "Metodologia, fontes oficiais, gate editorial, correções e contato do TransparênciaBR em linguagem simples.", prioridade: 0.6 },
  { path: "/cobertura", titulo: "Status de cobertura — TransparênciaBR", descricao: "O que está integrado, o que é código local ainda não publicado e o que é lacuna, módulo a módulo, com a data da última verificação.", prioridade: 0.6 },
  { path: "/correcao", titulo: "Correção e contestação — TransparênciaBR", descricao: "Como pedir correção ou contestar um dado do TransparênciaBR, com documento ou fonte oficial.", prioridade: 0.5 },
  { path: "/termos", titulo: "Termos de uso — TransparênciaBR", descricao: "Termos de uso da plataforma TransparênciaBR.", prioridade: 0.3 },
  { path: "/privacidade", titulo: "Privacidade — TransparênciaBR", descricao: "Política de privacidade e direitos previstos na LGPD na plataforma TransparênciaBR.", prioridade: 0.3 },
];

/**
 * Rotas que existem mas não devem ser indexadas: conta, admin e a
 * ferramenta interna de dossiês (a API dela exige admin). Ficam fora do
 * sitemap, com noindex no cliente e Disallow no robots.txt. Robots não é
 * controle de acesso — a proteção real é a autenticação do servidor.
 */
export const ROTAS_NAO_INDEXAVEIS: readonly string[] = [
  "/login",
  "/criar-conta",
  "/recuperar-conta",
  "/dashboard",
  "/perfil",
  "/configuracoes",
  "/admin",
  "/dossies",
];

/** Alias de rota duplicada: canonical aponta para a rota principal. */
export const ALIASES_CANONICOS: Readonly<Record<string, string>> = {
  "/votacao": "/votacoes",
};

export interface SeoResolvido {
  titulo: string;
  descricao: string;
  /** Caminho canônico (sem domínio). */
  caminhoCanonico: string;
  indexavel: boolean;
  tipoOg: "website" | "article";
}

function normalizarCaminho(pathname: string): string {
  const semQuery = pathname.split(/[?#]/)[0] || "/";
  const comBarra = semQuery.startsWith("/") ? semQuery : `/${semQuery}`;
  return comBarra.length > 1 ? comBarra.replace(/\/+$/, "") : comBarra;
}

const DINAMICAS: ReadonlyArray<{ prefixo: string; titulo: string; descricao: string; tipoOg: "website" | "article" }> = [
  { prefixo: "/politicos/", titulo: "Ficha do político — TransparênciaBR", descricao: "Cargo, partido, votos, gastos e fontes oficiais desta ficha. Ausência de dado não é zero.", tipoOg: "website" },
  { prefixo: "/votacoes/", titulo: "Detalhe da votação — TransparênciaBR", descricao: "Resultado e votos nominais desta votação, a partir dos dados abertos da Câmara ou do Senado.", tipoOg: "website" },
  { prefixo: "/escandalos/", titulo: "Caso em acompanhamento — TransparênciaBR", descricao: "Status editorial, fontes e documentos deste caso. Monitoramento não é acusação; investigação não é condenação.", tipoOg: "website" },
  { prefixo: "/blog/", titulo: "Blog — TransparênciaBR", descricao: "Post com resumo automático rotulado, fontes com link e revisão editorial registrada.", tipoOg: "article" },
  { prefixo: "/municipio/", titulo: "Município — TransparênciaBR", descricao: "Dados públicos deste município com fonte, período e lacunas nomeadas.", tipoOg: "website" },
];

/** Resolve título/descrição/canonical/indexação para qualquer caminho. */
export function resolverSeo(pathname: string): SeoResolvido {
  const caminho = normalizarCaminho(pathname);
  const alias = ALIASES_CANONICOS[caminho];
  if (alias) {
    const alvo = ROTAS_PUBLICAS.find((r) => r.path === alias);
    if (alvo) return { titulo: alvo.titulo, descricao: alvo.descricao, caminhoCanonico: alias, indexavel: true, tipoOg: "website" };
  }
  const exata = ROTAS_PUBLICAS.find((r) => r.path === caminho);
  if (exata) return { titulo: exata.titulo, descricao: exata.descricao, caminhoCanonico: exata.path, indexavel: true, tipoOg: "website" };
  if (ROTAS_NAO_INDEXAVEIS.some((r) => caminho === r || caminho.startsWith(`${r}/`))) {
    return { titulo: `${SITE_NAME} — área restrita`, descricao: SITE_DESCRICAO, caminhoCanonico: caminho, indexavel: false, tipoOg: "website" };
  }
  const dinamica = DINAMICAS.find((d) => caminho.startsWith(d.prefixo) && caminho.length > d.prefixo.length);
  if (dinamica) return { titulo: dinamica.titulo, descricao: dinamica.descricao, caminhoCanonico: caminho, indexavel: true, tipoOg: dinamica.tipoOg };
  // Rota desconhecida (404): noindex para não indexar página de erro.
  return { titulo: `Página não encontrada — ${SITE_NAME}`, descricao: SITE_DESCRICAO, caminhoCanonico: caminho, indexavel: false, tipoOg: "website" };
}

export function urlCanonica(caminho: string, siteUrl: string = SITE_URL_PADRAO): string {
  const base = siteUrl.replace(/\/+$/, "");
  const path = normalizarCaminho(caminho);
  return path === "/" ? `${base}/` : `${base}${path}`;
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export interface PostParaSitemap {
  slug: string;
  status: string;
  publishedAt?: string | null;
  updatedAt?: string | null;
}

/**
 * Sitemap completo: todas as rotas públicas + posts do blog publicados.
 * Rascunho/em revisão nunca entra; lastmod só com data real do post.
 */
export function montarSitemapXml(posts: readonly PostParaSitemap[], siteUrl: string = SITE_URL_PADRAO): string {
  const entradas: Array<{ loc: string; lastmod?: string; prioridade: number }> = ROTAS_PUBLICAS.map((r) => ({
    loc: urlCanonica(r.path, siteUrl),
    prioridade: r.prioridade,
  }));
  for (const post of posts) {
    if (post.status !== "publicado" || !post.slug) continue;
    const dataReal = post.updatedAt || post.publishedAt;
    const lastmod = dataReal && !Number.isNaN(Date.parse(dataReal)) ? new Date(dataReal).toISOString().slice(0, 10) : undefined;
    entradas.push({ loc: urlCanonica(`/blog/${post.slug}`, siteUrl), lastmod, prioridade: 0.6 });
  }
  const urls = entradas
    .map((e) => `  <url><loc>${xmlEscape(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ""}<priority>${e.prioridade.toFixed(1)}</priority></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
}

/**
 * robots.txt: libera o conteúdo público, bloqueia conta/admin/API.
 * A API pública versionada é exceção explícita. Isto é orientação para
 * buscadores, não segurança: admin/API sensível já exige autenticação.
 */
export function montarRobotsTxt(siteUrl: string = SITE_URL_PADRAO): string {
  const bloqueios = [...ROTAS_NAO_INDEXAVEIS, "/api/"].map((r) => `Disallow: ${r}`).join("\n");
  return [
    "# TransparênciaBR — conteúdo público liberado; conta, admin e API fora dos buscadores.",
    "User-agent: *",
    "Allow: /",
    "Allow: /api/publico/",
    bloqueios,
    "",
    `Sitemap: ${urlCanonica("/sitemap.xml", siteUrl)}`,
    "",
  ].join("\n");
}

/* ---------------- Dados estruturados (schema.org) ----------------
 * Sem aggregateRating/review: não existe avaliação de usuários para
 * declarar. Sem endereço/telefone/e-mail: nenhum canal foi confirmado
 * para schema (ver lacuna de contato em /como-trabalhamos). */

export function organizacaoJsonLd(siteUrl: string = SITE_URL_PADRAO): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: urlCanonica("/", siteUrl),
    logo: urlCanonica(OG_IMAGEM_CAMINHO, siteUrl),
    description: SITE_DESCRICAO,
  };
}

export function websiteJsonLd(siteUrl: string = SITE_URL_PADRAO): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: urlCanonica("/", siteUrl),
    inLanguage: "pt-BR",
    publisher: { "@type": "Organization", name: SITE_NAME, url: urlCanonica("/", siteUrl) },
  };
}

export interface PostParaSchema {
  slug: string;
  title: string;
  summary: string;
  status: string;
  publishedAt?: string | null;
  updatedAt?: string | null;
  sources?: ReadonlyArray<{ url: string }>;
}

/** Article só para post publicado; datas só as reais do post. */
export function artigoBlogJsonLd(post: PostParaSchema, siteUrl: string = SITE_URL_PADRAO): Record<string, unknown> | null {
  if (post.status !== "publicado") return null;
  const url = urlCanonica(`/blog/${post.slug}`, siteUrl);
  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.summary,
    inLanguage: "pt-BR",
    mainEntityOfPage: url,
    url,
    image: urlCanonica(OG_IMAGEM_CAMINHO, siteUrl),
    publisher: { "@type": "Organization", name: SITE_NAME, url: urlCanonica("/", siteUrl) },
  };
  if (post.publishedAt && !Number.isNaN(Date.parse(post.publishedAt))) schema.datePublished = post.publishedAt;
  if (post.updatedAt && !Number.isNaN(Date.parse(post.updatedAt))) schema.dateModified = post.updatedAt;
  const fontes = (post.sources ?? []).map((s) => s.url).filter((u) => /^https:\/\//.test(u));
  if (fontes.length > 0) schema.isBasedOn = fontes;
  return schema;
}

/**
 * Perguntas frequentes exibidas em /como-trabalhamos. O schema FAQPage é
 * gerado exatamente deste texto visível — nada é declarado ao buscador
 * que não esteja na página.
 */
export const COMO_TRABALHAMOS_FAQ: readonly { pergunta: string; resposta: string }[] = [
  {
    pergunta: "De onde vêm os dados do TransparênciaBR?",
    resposta:
      "De fontes oficiais públicas, como Câmara dos Deputados, Senado Federal, TSE, IBGE, Banco Central e PNCP. Cada registro deve mostrar a fonte, a data e as limitações. Notícia de imprensa é uma camada separada e rotulada, nunca misturada com o fato oficial.",
  },
  {
    pergunta: "Estar em monitoramento significa que a pessoa cometeu um crime?",
    resposta:
      "Não. Monitoramento é uma fila de descoberta a partir de notícias, não é acusação. Investigação também não é condenação: só há condenação quando uma decisão judicial assim o declarar, e decisões podem ser revistas em recurso.",
  },
  {
    pergunta: "Por que alguns campos aparecem vazios ou como lacuna?",
    resposta:
      "Porque o dado ainda não foi coletado, a fonte não publica aquela informação ou a integração ainda não foi publicada. Ausência de dado não é zero: zero só aparece quando a coleta respondeu e o resultado é zero de verdade. A página de cobertura mostra o estado de cada módulo.",
  },
  {
    pergunta: "Como um post do blog é publicado?",
    resposta:
      "O post nasce como rascunho coletado de fonte identificada, com resumo automático rotulado. Ele só é publicado depois de revisão editorial registrada, com revisor identificado e data. Sem revisor, nada publica.",
  },
  {
    pergunta: "Encontrei um dado errado. Como peço correção?",
    resposta:
      "Na página de correção e contestação há o passo a passo: envie o link da página, o que está incorreto e um documento ou fonte oficial que comprove a correção, pelo canal de contato publicado nos Termos de uso.",
  },
];

export function faqJsonLd(
  faq: readonly { pergunta: string; resposta: string }[] = COMO_TRABALHAMOS_FAQ,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.pergunta,
      acceptedAnswer: { "@type": "Answer", text: item.resposta },
    })),
  };
}
