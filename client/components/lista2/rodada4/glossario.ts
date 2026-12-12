/**
 * Lista 2, item 17 — Glossário sem juridiquês.
 *
 * Base de termos neutros e curtos: definição em linguagem simples, sem
 * juízo de valor sobre governo, partido ou pessoa. Nenhum número, data ou
 * fato específico aqui — só o significado geral do termo. Para conferir,
 * cada termo pode apontar uma fonte oficial de referência (Câmara/Senado/
 * Planalto); a definição exibida continua sendo o texto curto abaixo.
 *
 * ligarTermos() quebra um texto em segmentos marcando os termos do
 * glossário, para o componente transformar cada ocorrência em explicação
 * acessível (botão + descrição), sem mexer no restante do texto.
 */

export type TermoGlossario = {
  /** Forma canônica exibida (ex.: "PEC"). */
  termo: string;
  /** Outras formas que também devem ser reconhecidas no texto. */
  aliases?: string[];
  /** Definição curta, neutra, em linguagem simples. */
  definicao: string;
  /** Referência oficial para quem quiser conferir (opcional). */
  fonte?: { nome: string; url: string };
};

const CAMARA = { nome: "Câmara dos Deputados", url: "https://www.camara.leg.br" };
const SENADO = { nome: "Senado Federal", url: "https://www12.senado.leg.br" };
const PLANALTO = { nome: "Planalto — legislação", url: "https://www.planalto.gov.br" };
const TESOURO = { nome: "Tesouro Nacional", url: "https://www.gov.br/tesouronacional" };
const PORTAL = { nome: "Portal da Transparência", url: "https://portaldatransparencia.gov.br" };

export const GLOSSARIO: TermoGlossario[] = [
  {
    termo: "PEC",
    aliases: ["proposta de emenda à Constituição", "proposta de emenda constitucional"],
    definicao:
      "Proposta para mudar um trecho da Constituição. Precisa de votação em dois turnos na Câmara e no Senado, com maioria qualificada (três quintos) em cada um.",
    fonte: CAMARA,
  },
  {
    termo: "emenda constitucional",
    definicao: "Mudança aprovada e incorporada ao texto da Constituição, a partir de uma PEC aprovada.",
    fonte: PLANALTO,
  },
  {
    termo: "emenda parlamentar",
    aliases: ["emenda ao orçamento"],
    definicao:
      "Indicação de um parlamentar para direcionar parte do orçamento público a uma obra, serviço ou entidade. A execução e o destino devem ser públicos e rastreáveis.",
    fonte: PORTAL,
  },
  {
    termo: "contingenciamento",
    definicao:
      "Segurar temporariamente parte do gasto previsto no orçamento para cumprir as metas fiscais. Não é corte definitivo: o valor pode ser liberado depois.",
    fonte: TESOURO,
  },
  {
    termo: "precatório",
    aliases: ["precatórios"],
    definicao:
      "Dívida do poder público reconhecida pela Justiça em decisão definitiva, paga seguindo uma fila e regras próprias de prazo.",
    fonte: TESOURO,
  },
  {
    termo: "CPGF",
    aliases: ["cartão de pagamento do governo federal", "cartão corporativo"],
    definicao:
      "Cartão usado por órgãos do governo federal para despesas de pequeno valor e viagens oficiais. Os gastos são publicados no Portal da Transparência, com exceções previstas em lei (sigilo).",
    fonte: PORTAL,
  },
  {
    termo: "CEAP",
    aliases: ["cota para o exercício da atividade parlamentar"],
    definicao:
      "Verba mensal para custear o trabalho do deputado federal (passagens, escritório, divulgação etc.), com reembolso mediante nota e publicação dos gastos.",
    fonte: CAMARA,
  },
  {
    termo: "LOA",
    aliases: ["lei orçamentária anual"],
    definicao: "Lei que estima quanto o governo deve arrecadar e autoriza quanto pode gastar em cada área no ano seguinte.",
    fonte: TESOURO,
  },
  {
    termo: "LDO",
    aliases: ["lei de diretrizes orçamentárias"],
    definicao: "Lei anual que define as metas e prioridades do orçamento do ano seguinte, orientando a LOA.",
    fonte: TESOURO,
  },
  {
    termo: "PPA",
    aliases: ["plano plurianual"],
    definicao: "Plano de quatro anos com os programas e metas do governo, que orienta os orçamentos anuais desse período.",
    fonte: TESOURO,
  },
  {
    termo: "relator",
    aliases: ["relatora", "relatoria"],
    definicao:
      "Parlamentar responsável por analisar uma proposta e apresentar um parecer com recomendação de aprovação, rejeição ou mudanças. O plenário é quem decide.",
    fonte: CAMARA,
  },
  {
    termo: "votação nominal",
    definicao: "Votação em que o voto de cada parlamentar fica registrado pelo nome e pode ser consultado depois.",
    fonte: CAMARA,
  },
  {
    termo: "quórum",
    definicao: "Número mínimo de parlamentares presentes para uma votação ou sessão valer.",
    fonte: SENADO,
  },
  {
    termo: "sanção",
    definicao:
      "Aprovação de um projeto aprovado pelo Congresso pelo chefe do Executivo (presidente, governador ou prefeito), transformando-o em lei.",
    fonte: PLANALTO,
  },
  {
    termo: "veto",
    definicao:
      "Recusa do chefe do Executivo a um projeto ou trecho dele. O Congresso pode derrubar o veto em nova votação.",
    fonte: PLANALTO,
  },
  {
    termo: "promulgação",
    definicao: "Ato que oficializa uma lei ou emenda constitucional e a coloca em vigor, com publicação oficial.",
    fonte: PLANALTO,
  },
  {
    termo: "CPI",
    aliases: ["comissão parlamentar de inquérito"],
    definicao:
      "Comissão do Congresso ou de assembleia/câmara para investigar um fato determinado, com prazo certo. Pode ouvir pessoas e pedir documentos; o relatório final pode sugerir encaminhamentos à Justiça e ao Ministério Público.",
    fonte: SENADO,
  },
  {
    termo: "inquérito",
    definicao:
      "Investigação para apurar se um fato aconteceu e quem pode estar envolvido. Estar em um inquérito não significa culpa: é uma fase de coleta de provas.",
  },
  {
    termo: "denúncia",
    definicao:
      "No processo penal, é a acusação formal apresentada pelo Ministério Público à Justiça. Denúncia não é condenação: o acusado se defende e o juiz decide.",
  },
  {
    termo: "condenação",
    definicao:
      "Decisão da Justiça que reconhece a responsabilidade de alguém por um fato, após o processo. Pode caber recurso, conforme o caso.",
  },
  {
    termo: "improbidade administrativa",
    aliases: ["improbidade"],
    definicao:
      "Conduta de agente público que viola deveres da função ou causa prejuízo ao patrimônio público, apurada em processo próprio, com direito de defesa.",
    fonte: PLANALTO,
  },
  {
    termo: "licitação",
    definicao:
      "Processo público para o governo comprar bens, contratar serviços ou obras, com regras de concorrência entre interessados.",
    fonte: PORTAL,
  },
  {
    termo: "pregão",
    definicao: "Modalidade de licitação para compras e serviços comuns, em que vence em geral a proposta de menor preço.",
    fonte: PORTAL,
  },
  {
    termo: "PNCP",
    aliases: ["portal nacional de contratações públicas"],
    definicao: "Portal oficial onde são publicados editais e contratos de compras públicas de todo o país.",
    fonte: { nome: "PNCP", url: "https://pncp.gov.br" },
  },
  {
    termo: "TSE",
    aliases: ["tribunal superior eleitoral"],
    definicao:
      "Tribunal responsável por organizar as eleições nacionais e julgar questões eleitorais. Publica dados de candidaturas, bens declarados e contas de campanha.",
    fonte: { nome: "TSE", url: "https://www.tse.jus.br" },
  },
  {
    termo: "alvará judicial",
    aliases: ["alvará"],
    definicao: "Autorização dada por um juiz para um ato específico, quando a lei exige essa permissão prévia.",
  },
];

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type SegmentoTexto =
  | { tipo: "texto"; texto: string }
  | { tipo: "termo"; texto: string; termo: TermoGlossario };

/**
 * Marca termos do glossário num texto, sem alterar o conteúdo: a junção
 * dos segmentos reproduz o texto original exatamente.
 *
 * - reconhece termo e aliases, sem diferenciar maiúsculas;
 * - forma mais longa vence ("emenda constitucional" antes de "emenda…");
 * - só marca fronteira de palavra (não marca dentro de outra palavra);
 * - por padrão marca só a PRIMEIRA ocorrência de cada termo (explicar uma
 *   vez basta e não polui o texto); use { todas: true } para todas.
 */
export function ligarTermos(
  texto: string,
  opcoes: { glossario?: TermoGlossario[]; todas?: boolean } = {},
): SegmentoTexto[] {
  const glossario = opcoes.glossario ?? GLOSSARIO;
  const formas: Array<{ forma: string; termo: TermoGlossario }> = [];
  for (const termo of glossario) {
    formas.push({ forma: termo.termo, termo });
    for (const alias of termo.aliases ?? []) formas.push({ forma: alias, termo });
  }
  formas.sort((a, b) => b.forma.length - a.forma.length);
  if (formas.length === 0 || texto.length === 0) return texto ? [{ tipo: "texto", texto }] : [];

  const padrao = new RegExp(
    `(?<![\\p{L}\\p{N}])(${formas.map((f) => escaparRegex(f.forma)).join("|")})(?![\\p{L}\\p{N}])`,
    "giu",
  );
  const porForma = new Map(formas.map((f) => [f.forma.toLowerCase(), f.termo]));
  const jaMarcados = new Set<string>();
  const segmentos: SegmentoTexto[] = [];
  let cursor = 0;
  for (const achado of texto.matchAll(padrao)) {
    const encontrado = achado[1];
    const termo = porForma.get(encontrado.toLowerCase());
    if (!termo) continue;
    const inicio = achado.index ?? 0;
    if (!opcoes.todas && jaMarcados.has(termo.termo)) continue;
    jaMarcados.add(termo.termo);
    if (inicio > cursor) segmentos.push({ tipo: "texto", texto: texto.slice(cursor, inicio) });
    segmentos.push({ tipo: "termo", texto: encontrado, termo });
    cursor = inicio + encontrado.length;
  }
  if (cursor < texto.length) segmentos.push({ tipo: "texto", texto: texto.slice(cursor) });
  return segmentos;
}

export function buscarTermo(nome: string): TermoGlossario | undefined {
  const alvo = nome.trim().toLowerCase();
  return GLOSSARIO.find(
    (t) => t.termo.toLowerCase() === alvo || (t.aliases ?? []).some((a) => a.toLowerCase() === alvo),
  );
}
