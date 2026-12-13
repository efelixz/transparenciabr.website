import type { BlogFeedSource } from "./core";

/**
 * Fontes do blog automatizado.
 *
 * Regra: fonte só entra habilitada com termos de reprodução conhecidos.
 * Agência Brasil (EBC) declara que suas notícias podem ser reproduzidas
 * desde que citada a fonte — mesmo assim, o blog usa título próprio e
 * resumo curto atribuído, nunca texto integral.
 *
 * As demais fontes oficiais ficam configuradas e DESLIGADAS até a
 * confirmação de URL do feed e termos em staging; ligar é trocar
 * `enabled` após registrar a conferência em docs/BLOG_AUTOMATIZADO.md.
 * Imprensa comercial não entra por padrão: só com RSS público e termos
 * que permitam, sempre como camada rotulada.
 */
export const BLOG_SOURCES: BlogFeedSource[] = [
  {
    id: "agencia-brasil",
    name: "Agência Brasil (EBC)",
    kind: "oficial",
    feedUrl: "https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml",
    termsNote:
      "Agência pública da EBC; notícias podem ser reproduzidas desde que citada a fonte. O blog usa resumo curto próprio com atribuição e link.",
    enabled: true,
  },
  {
    id: "agencia-camara",
    name: "Agência Câmara",
    kind: "oficial",
    feedUrl: "https://www.camara.leg.br/noticias/rss",
    termsNote: "Confirmar URL do feed e termos de reprodução em staging antes de habilitar.",
    enabled: false,
  },
  {
    id: "agencia-senado",
    name: "Agência Senado",
    kind: "oficial",
    feedUrl: "https://www12.senado.leg.br/noticias/rss",
    termsNote:
      "Matérias da Agência Senado costumam trazer 'reprodução autorizada mediante citação'; confirmar URL do feed e termos em staging antes de habilitar.",
    enabled: false,
  },
  {
    id: "ibge",
    name: "Agência de Notícias IBGE",
    kind: "oficial",
    feedUrl: "https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa.html?format=feed&type=rss",
    termsNote: "Confirmar feed e termos em staging antes de habilitar.",
    enabled: false,
  },
  {
    id: "banco-central",
    name: "Banco Central do Brasil",
    kind: "oficial",
    feedUrl: "https://www.bcb.gov.br/api/servico/sitebcb/noticias",
    termsNote: "Confirmar formato/termos da API de notícias em staging antes de habilitar.",
    enabled: false,
  },
  {
    id: "planalto",
    name: "Planalto / gov.br",
    kind: "oficial",
    feedUrl: "https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/noticias/RSS",
    termsNote: "Confirmar URL do feed e termos em staging antes de habilitar.",
    enabled: false,
  },
];
