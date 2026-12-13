/**
 * Lista 5 · Rodada 3 (itens 11–13) — SEO técnico, sitemap/robots e
 * dados estruturados. Fonte única das rotas públicas: cliente (meta por
 * rota), servidor (sitemap.xml/robots.txt) e testes leem daqui, para a
 * lista de rotas não divergir entre App.tsx, sitemap e robots.
 *
 * Honestidade: nenhum rating/avaliação é emitido (não existe) e nenhuma
 * data de atualização é inventada para página estática (lastmod só em
 * post publicado, com a data real do post).
 *
 * Check-up SEO/AEO 2026-12-13 (docs/CHECKUP_SEO.md): imagem OG 1200×630
 * gerada do logotipo do repo (scripts/gerar-og-image.py), títulos com a
 * intenção real de cada rota, BreadcrumbList, SearchAction apontando
 * para a busca real (/explorar?q=) e builders de título/descrição por
 * entidade (político, votação, município, caso) para as páginas
 * dinâmicas deixarem de compartilhar um título genérico.
 */

export const SITE_NAME = "TransparênciaBR";
export const SITE_URL_PADRAO = "https://transparenciabr.website";
export const SITE_DESCRICAO =
  "Acompanhe votações da Câmara e do Senado, fichas de políticos, contratos públicos e indicadores econômicos, com fontes oficiais verificáveis.";
/** Imagem social 1200×630 (public/og-image.png, gerada do logotipo). */
export const OG_IMAGEM_CAMINHO = "/og-image.png";
export const OG_IMAGEM_LARGURA = 1200;
export const OG_IMAGEM_ALTURA = 630;
export const OG_IMAGEM_ALT =
  "TransparênciaBR — quem decide, como vota e quanto custa. Dados públicos oficiais, com fonte e data.";
/** Logotipo quadrado, usado como logo no schema Organization. */
export const LOGO_CAMINHO = "/icon-512.png";

export interface RotaPublicaSeo {
  path: string;
  titulo: string;
  descricao: string;
  /** Prioridade relativa no sitemap (0–1); é dica para buscador, não fato. */
  prioridade: number;
}

/** Rotas públicas indexáveis — espelha as rotas públicas de client/App.tsx. */
export const ROTAS_PUBLICAS: readonly RotaPublicaSeo[] = [
  { path: "/", titulo: "TransparênciaBR — Quem decide, como vota e quanto custa", descricao: SITE_DESCRICAO, prioridade: 1 },
  { path: "/explorar", titulo: "Explorar políticos, votações e contratos — TransparênciaBR", descricao: "Busque políticos, votações, contratos e indicadores públicos em um só lugar, sempre com a fonte oficial de cada dado identificada.", prioridade: 0.8 },
  { path: "/politicos", titulo: "Políticos: ficha, votos e gastos — TransparênciaBR", descricao: "Fichas de deputados, senadores e demais agentes públicos com cargo, partido, votos e gastos, sempre com a fonte de cada dado.", prioridade: 0.9 },
  { path: "/votacoes", titulo: "Votações da Câmara e do Senado — TransparênciaBR", descricao: "Votações da Câmara e do Senado: pauta, resultado e como cada parlamentar votou, a partir dos dados abertos das duas casas.", prioridade: 0.9 },
  { path: "/radar-regional", titulo: "Radar regional: dados por estado e cidade — TransparênciaBR", descricao: "Indicadores e dados públicos por estado e município, com fonte, período e limitações de cada série.", prioridade: 0.7 },
  { path: "/verificador", titulo: "Verificador em fontes oficiais — TransparênciaBR", descricao: "Busca determinística em fontes oficiais para conferir proposições e afirmações. Sem IA: o resultado mostra onde foi procurado.", prioridade: 0.7 },
  { path: "/economia", titulo: "Economia: indicadores do BC e do IBGE — TransparênciaBR", descricao: "Indicadores econômicos oficiais (Banco Central e IBGE) com série, data e fonte de cada número.", prioridade: 0.8 },
  { path: "/contratos", titulo: "Contratos públicos do PNCP — TransparênciaBR", descricao: "Contratos e compras públicas do PNCP com órgão, fornecedor, valor e período. Contrato não é irregularidade.", prioridade: 0.8 },
  { path: "/supersalarios", titulo: "Supersalários e o teto constitucional — TransparênciaBR", descricao: "Remunerações acima do teto constitucional a partir de dados oficiais de folha, com período e fonte.", prioridade: 0.6 },
  { path: "/simulador", titulo: "Simulador com premissas visíveis — TransparênciaBR", descricao: "Simulações rotuladas como simulação, com premissas visíveis. Resultado de simulação não é previsão nem dado oficial.", prioridade: 0.5 },
  { path: "/escandalos", titulo: "Casos e dossiês em monitoramento — TransparênciaBR", descricao: "Casos em monitoramento e dossiês com documento vinculado. Monitoramento não é acusação; investigação não é condenação.", prioridade: 0.8 },
  { path: "/jovem-cidadao", titulo: "Jovem cidadão, em linguagem simples — TransparênciaBR", descricao: "Transparência pública em linguagem simples para quem está começando a acompanhar política e dinheiro público.", prioridade: 0.6 },
  { path: "/blog", titulo: "Blog com fonte e revisão editorial — TransparênciaBR", descricao: "Notícias coletadas de fontes identificadas, com resumo automático rotulado como automático e revisão editorial registrada antes de publicar.", prioridade: 0.7 },
  { path: "/como-trabalhamos", titulo: "Como trabalhamos: fontes e metodologia — TransparênciaBR", descricao: "Metodologia, fontes oficiais, gate editorial, correções e contato do TransparênciaBR em linguagem simples.", prioridade: 0.6 },
  { path: "/cobertura", titulo: "Status de cobertura dos dados — TransparênciaBR", descricao: "O que está integrado, o que é código local ainda não publicado e o que é lacuna, módulo a módulo, com a data da última verificação.", prioridade: 0.6 },
  { path: "/correcao", titulo: "Correção e contestação de dados — TransparênciaBR", descricao: "Como pedir correção ou contestar um dado do TransparênciaBR, com documento ou fonte oficial.", prioridade: 0.5 },
  { path: "/termos", titulo: "Termos de uso — TransparênciaBR", descricao: "Termos de uso da plataforma TransparênciaBR: regras de uso, conta, conteúdo publicado e o canal de contato oficial do site.", prioridade: 0.3 },
  { path: "/privacidade", titulo: "Privacidade e LGPD — TransparênciaBR", descricao: "Política de privacidade do TransparênciaBR: quais dados são tratados, direitos do titular previstos na LGPD e como exercê-los.", prioridade: 0.3 },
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
  "/confirmar-email",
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

export interface UrlExtraSitemap {
  /** Caminho público (ex.: "/politicos/123"); admin/API/conta são recusados. */
  caminho: string;
  /** Só data real de atualização do registro; nunca inventar. */
  lastmod?: string | null;
  prioridade?: number;
}

/**
 * Sitemap completo: todas as rotas públicas + posts do blog publicados
 * + URLs dinâmicas que o chamador fornecer (fichas, votações, municípios).
 * Rascunho/em revisão nunca entra; lastmod só com data real. Hoje o
 * servidor só passa posts (limite de 100 em server/blog/routes.ts) —
 * entidades dinâmicas dependem de consulta à base, ver CHECKUP_SEO.md.
 */
export function montarSitemapXml(
  posts: readonly PostParaSitemap[],
  siteUrl: string = SITE_URL_PADRAO,
  extras: readonly UrlExtraSitemap[] = [],
): string {
  const entradas: Array<{ loc: string; lastmod?: string; prioridade: number }> = ROTAS_PUBLICAS.map((r) => ({
    loc: urlCanonica(r.path, siteUrl),
    prioridade: r.prioridade,
  }));
  const vistos = new Set(entradas.map((e) => e.loc));
  const adicionar = (loc: string, lastmod: string | undefined, prioridade: number) => {
    if (vistos.has(loc)) return;
    vistos.add(loc);
    entradas.push({ loc, lastmod, prioridade });
  };
  for (const post of posts) {
    if (post.status !== "publicado" || !post.slug) continue;
    const dataReal = post.updatedAt || post.publishedAt;
    const lastmod = dataReal && !Number.isNaN(Date.parse(dataReal)) ? new Date(dataReal).toISOString().slice(0, 10) : undefined;
    adicionar(urlCanonica(`/blog/${post.slug}`, siteUrl), lastmod, 0.6);
  }
  for (const extra of extras) {
    const caminho = normalizarCaminho(extra.caminho);
    if (!resolverSeo(caminho).indexavel || caminho.startsWith("/api/")) continue;
    const lastmod =
      extra.lastmod && !Number.isNaN(Date.parse(extra.lastmod))
        ? new Date(extra.lastmod).toISOString().slice(0, 10)
        : undefined;
    adicionar(urlCanonica(caminho, siteUrl), lastmod, extra.prioridade ?? 0.6);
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
    "# Resumo factual para assistentes de IA: /llms.txt",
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
    logo: urlCanonica(LOGO_CAMINHO, siteUrl),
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
    // Busca real do site: /explorar lê o parâmetro q (client/pages/Explore.tsx).
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${urlCanonica("/explorar", siteUrl)}?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * BreadcrumbList factual, derivado da hierarquia real de rotas.
 * Home, conta/admin e 404 não emitem (nada a declarar). Em rota
 * dinâmica, a folha usa o rótulo genérico da seção — o nome da
 * entidade só entra quando a página o fornecer via override.
 */
export function breadcrumbJsonLd(pathname: string, siteUrl: string = SITE_URL_PADRAO, nomeFolha?: string | null): Record<string, unknown> | null {
  const caminho = normalizarCaminho(pathname);
  const seo = resolverSeo(caminho);
  if (!seo.indexavel || caminho === "/") return null;
  const nomeDaRota = (path: string) => {
    const rota = ROTAS_PUBLICAS.find((r) => r.path === path);
    return rota ? rota.titulo.split(" — ")[0].split(":")[0] : null;
  };
  const itens: Array<{ name: string; item: string }> = [{ name: "Início", item: urlCanonica("/", siteUrl) }];
  const exata = ROTAS_PUBLICAS.find((r) => r.path === caminho);
  if (exata) {
    itens.push({ name: nomeDaRota(caminho) ?? caminho, item: urlCanonica(caminho, siteUrl) });
  } else {
    const dinamica = DINAMICAS.find((d) => caminho.startsWith(d.prefixo));
    if (!dinamica) return null;
    const secao = dinamica.prefixo.replace(/\/$/, "");
    const nomeSecao = nomeDaRota(secao);
    if (nomeSecao) itens.push({ name: nomeSecao, item: urlCanonica(secao, siteUrl) });
    itens.push({ name: limpar(nomeFolha) || dinamica.titulo.split(" — ")[0], item: urlCanonica(caminho, siteUrl) });
  }
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: itens.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.item,
    })),
  };
}

/* -------- Título/descrição por entidade (páginas dinâmicas) --------
 * Sem isto, toda ficha de político compartilha "Ficha do político —
 * TransparênciaBR" e o buscador não distingue uma da outra. As páginas
 * chamam aplicarSeo(caminho, seoFichaPolitico({...})) quando o dado
 * carrega — mesmo padrão já usado pelo post do blog. Campo ausente é
 * omitido, nunca preenchido com chute. */

function limpar(valor: string | null | undefined): string {
  return (valor ?? "").replace(/\s+/g, " ").trim();
}

export interface SeoEntidade {
  titulo: string;
  descricao: string;
}

export function seoFichaPolitico(dados: {
  nome?: string | null;
  cargo?: string | null;
  partido?: string | null;
  uf?: string | null;
}): SeoEntidade {
  const nome = limpar(dados.nome);
  if (!nome) return { titulo: DINAMICAS[0].titulo, descricao: DINAMICAS[0].descricao };
  const cargo = limpar(dados.cargo);
  const partidoUf = [limpar(dados.partido), limpar(dados.uf)].filter(Boolean).join("/");
  const titulo = `${nome}${cargo ? `, ${cargo.toLowerCase()}` : ""}: votos e gastos — ${SITE_NAME}`;
  const descricao = `Ficha de ${nome}${partidoUf ? ` (${partidoUf})` : ""}: cargo, votos, gastos e fontes oficiais de cada dado. Ausência de dado não é zero.`;
  return { titulo, descricao };
}

export function seoDetalheVotacao(dados: { titulo?: string | null; casa?: string | null }): SeoEntidade {
  const titulo = limpar(dados.titulo);
  if (!titulo) return { titulo: DINAMICAS[1].titulo, descricao: DINAMICAS[1].descricao };
  const casa = limpar(dados.casa);
  return {
    titulo: `${titulo} — Votações ${SITE_NAME}`,
    descricao: `Resultado e votos nominais desta votação${casa ? ` na ${casa}` : ""}, a partir dos dados abertos oficiais. Veja como cada parlamentar votou.`,
  };
}

export function seoCaso(dados: { titulo?: string | null }): SeoEntidade {
  const titulo = limpar(dados.titulo);
  if (!titulo) return { titulo: DINAMICAS[2].titulo, descricao: DINAMICAS[2].descricao };
  return {
    titulo: `${titulo} — Casos e dossiês ${SITE_NAME}`,
    descricao:
      "Status editorial, fontes e documentos deste caso. Monitoramento não é acusação; investigação não é condenação.",
  };
}

export function seoMunicipio(dados: { nome?: string | null; uf?: string | null }): SeoEntidade {
  const nome = limpar(dados.nome);
  if (!nome) return { titulo: DINAMICAS[4].titulo, descricao: DINAMICAS[4].descricao };
  const uf = limpar(dados.uf).toUpperCase();
  return {
    titulo: `${nome}${uf ? ` (${uf})` : ""}: dados públicos do município — ${SITE_NAME}`,
    descricao: `Indicadores e dados públicos de ${nome}${uf ? `/${uf}` : ""} com fonte, período e lacunas nomeadas. Ausência de dado não é zero.`,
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
    pergunta: "O TransparênciaBR substitui as fontes oficiais?",
    resposta:
      "Não. A fonte oficial (Câmara, Senado, TSE, IBGE, Banco Central, PNCP e demais órgãos) é a referência final. Aqui, cada registro deve identificar a fonte, a data e as limitações para você conferir na origem; a página de cobertura mostra o que ainda não está integrado.",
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
