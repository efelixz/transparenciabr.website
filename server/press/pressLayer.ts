/**
 * Camada 2 — imprensa (alegação noticiada, nunca fato confirmado).
 *
 * Módulo puro: sem coleta, sem rede, sem banco. Reutiliza o que já é
 * coletado em `politician_news` / `ultimasNoticias` e apenas classifica,
 * extrai e deduplica para exibição rotulada (contrato em
 * `shared/public-spending.ts`).
 *
 * Garantias estruturais:
 * - Nenhuma função soma `allegedAmountCents` entre matérias nem com valor
 *   oficial, e não existe total da camada de imprensa.
 * - Nada aqui promove alegação a fato: sem documento primário oficial, o
 *   item permanece alegação, mesmo quando comparado a registro oficial.
 * - Status processual e contraditório só aparecem quando o próprio texto
 *   da matéria os traz (trecho literal); caso contrário, `null`.
 */
import type {
  PressClaimType,
  PressLayerItem,
  PublicSpendingRecord,
} from "@shared/public-spending";

/* ------------------------------ utilidades ------------------------------ */

/** Minúsculas, sem acentos, espaços colapsados. Base de todas as regras. */
export function normalizePressText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function formatBrlCents(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/** Frase (trecho literal) do texto que contém um dos marcadores, ou null. */
function sentenceWith(text: string, markers: RegExp): string | null {
  const sentences = text.split(/(?<=[.!?])\s+|\n+/);
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (trimmed && markers.test(normalizePressText(trimmed))) {
      return trimmed.length > 280 ? `${trimmed.slice(0, 277)}…` : trimmed;
    }
  }
  return null;
}

/* ------------------- 1) classificação da alegação ------------------- */

/**
 * Regras transparentes, avaliadas nesta ordem de prioridade (a primeira
 * que casa decide). A ordem coloca o estágio processual mais avançado /
 * específico acima do custo: "MP denuncia gasto de R$ X" é denúncia
 * noticiada, não custo alegado. Classificar não afirma que o fato ocorreu;
 * só descreve o que a matéria alega (rótulos em PRESS_CLAIM_LABELS).
 */
export const PRESS_CLAIM_RULES: ReadonlyArray<{
  claimType: Exclude<PressClaimType, "outro">;
  description: string;
  /** Termos/frases no texto normalizado (sem acento, minúsculo). */
  terms: readonly string[];
}> = [
  {
    claimType: "decisao",
    description: "Decisão judicial/administrativa noticiada (condenação, absolvição, sentença, liminar).",
    terms: [
      "condena", "condenou", "condenado", "condenada", "condenacao",
      "absolve", "absolveu", "absolvido", "absolvida",
      "absolvicao", "sentenca", "acordao", "liminar concedida",
      "liminar negada", "julga procedente", "julga improcedente",
      "julgou procedente", "julgou improcedente", "cassacao do mandato",
      "mandato cassado", "determina o bloqueio", "determinou o bloqueio",
      "decisao do stf", "decisao do stj", "decisao da justica",
      "decisao do tribunal", "mantem a condenacao", "manteve a condenacao",
    ],
  },
  {
    claimType: "processo",
    description: "Processo/ação em tramitação noticiado (réu, ação civil/penal, improbidade).",
    terms: [
      "responde a processo", "responde ao processo", "vira reu", "virou reu",
      "reu em acao", "acao civil publica", "acao penal", "acao de improbidade",
      "improbidade administrativa", "processo judicial", "processo tramita",
      "tramita na justica", "audiencia de instrucao", "denuncia recebida",
      "recebeu a denuncia", "tornou-se reu",
    ],
  },
  {
    claimType: "denuncia",
    description: "Denúncia/acusação formal noticiada (MP, representação, acusação).",
    terms: [
      "denuncia", "denunciado", "denunciada", "denunciou", "acusado de",
      "acusada de", "acusacao", "representacao ao mp", "representacao ao tcu",
      "representacao a procuradoria", "aponta irregularidade",
      "apontou irregularidade", "indiciado", "indiciada", "indiciamento",
    ],
  },
  {
    claimType: "investigacao",
    description: "Investigação/apuração noticiada (inquérito, operação, apuração).",
    terms: [
      "investiga", "investigacao", "inquerito", "apura", "apuracao",
      "alvo de operacao", "operacao da policia federal", "busca e apreensao",
      "suspeita de", "suspeito de", "sob investigacao", "cpi",
    ],
  },
  {
    claimType: "custo_alegado",
    description: "Custo/gasto alegado pela matéria (valor em R$ ou termos de gasto), sem estágio processual acima.",
    terms: [
      "r$", "gastou", "gasto de", "gastos de", "custou", "custo de",
      "despesa de", "despesas de", "diaria", "diarias", "passagem aerea",
      "passagens aereas", "fretamento", "verba de", "pagou", "pagamento de",
      "contrato de", "aluguel de", "reembolso de",
    ],
  },
];

export interface PressClaimClassification {
  claimType: PressClaimType;
  /** Termos da regra que casaram (transparência); vazio em "outro". */
  matchedTerms: string[];
}

export function classifyPressClaimDetailed(
  title: string,
  summary?: string | null,
): PressClaimClassification {
  const text = normalizePressText(`${title} ${summary ?? ""}`);
  for (const rule of PRESS_CLAIM_RULES) {
    const matchedTerms = rule.terms.filter((term) => {
      if (term === "r$") return text.includes("r$");
      // Fronteira de palavra para não casar "cpi" dentro de outra palavra etc.
      return new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);
    });
    if (matchedTerms.length > 0) {
      return { claimType: rule.claimType, matchedTerms };
    }
  }
  return { claimType: "outro", matchedTerms: [] };
}

export function classifyPressClaim(
  title: string,
  summary?: string | null,
): PressClaimType {
  return classifyPressClaimDetailed(title, summary).claimType;
}

/* ------------- 2) extração conservadora de valor alegado ------------- */

export interface AllegedAmountExtraction {
  /** Centavos, só quando há exatamente um valor explícito em R$ distinto. */
  allegedAmountCents: number | null;
  /** Período literal do texto ("em 2025", "por mês"…), ou null. */
  allegedPeriod: string | null;
  /** Cobertura literal do texto ("incluindo passagens"…), ou null. */
  allegedCoverage: string | null;
}

const MULTIPLIERS: Record<string, number> = {
  mil: 1_000,
  milhao: 1_000_000,
  milhoes: 1_000_000,
  bilhao: 1_000_000_000,
  bilhoes: 1_000_000_000,
  trilhao: 1_000_000_000_000,
  trilhoes: 1_000_000_000_000,
};

/** "1.234.567,89" | "1,2" | "500" -> número; null se formato não reconhecido. */
function parseBrNumber(raw: string): number | null {
  const cleaned = raw.replace(/\./g, "").replace(",", ".");
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/**
 * Só extrai valor quando o texto traz R$ explícito. Conservador:
 * - dois ou mais valores distintos (ex.: faixa "entre R$ X e R$ Y", ou
 *   custo total + diária) => null, porque não dá para saber qual é o
 *   custo alegado sem interpretar a matéria;
 * - valor repetido idêntico conta uma vez;
 * - sem "R$", nenhum número vira valor (ano, quantidade, % ficam fora).
 */
export function extractAllegedAmount(
  title: string,
  summary?: string | null,
): AllegedAmountExtraction {
  const text = `${title} ${summary ?? ""}`;
  const pattern =
    /R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(milh(?:ão|ões)|bilh(?:ão|ões)|trilh(?:ão|ões)|mil)?/gi;
  const distinct = new Set<number>();
  for (const match of text.matchAll(pattern)) {
    const base = parseBrNumber(match[1]);
    if (base === null) continue;
    const multiplier = match[2]
      ? MULTIPLIERS[normalizePressText(match[2])]
      : 1;
    if (!multiplier) continue;
    const cents = Math.round(base * multiplier * 100);
    if (cents > 0) distinct.add(cents);
  }
  return {
    allegedAmountCents: distinct.size === 1 ? [...distinct][0] : null,
    allegedPeriod: extractAllegedPeriod(text),
    allegedCoverage: extractAllegedCoverage(text),
  };
}

const MONTHS =
  "janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const PERIOD_PATTERNS: readonly RegExp[] = [
  new RegExp(`entre (?:${MONTHS}) e (?:${MONTHS}) de \\d{4}`, "i"),
  new RegExp(`(?:em|de) (?:${MONTHS}) de \\d{4}`, "i"),
  /(?:no|em) (?:primeiro|segundo) semestre de \d{4}/i,
  /(?:no ano de|em) \d{4}/i,
  /desde \d{4}/i,
  /nos últimos \d+ (?:meses|anos|dias)/i,
  /nos ultimos \d+ (?:meses|anos|dias)/i,
  /por mês|por mes|mensalmente|ao mês|ao mes/i,
  /por ano|anualmente|ao ano/i,
  /por dia|diariamente/i,
];

/** Período só se o texto disser; devolve o trecho literal, nunca inferido. */
function extractAllegedPeriod(text: string): string | null {
  for (const pattern of PERIOD_PATTERNS) {
    const match = text.match(pattern);
    if (match) return match[0].trim();
  }
  return null;
}

const COVERAGE_NOUNS =
  "diárias|diarias|passagens|hospedagem|combustível|combustivel|alimentação|alimentacao|transporte|segurança|seguranca|equipe|cerimonial|fretamento";
const COVERAGE_PATTERNS: readonly RegExp[] = [
  new RegExp(
    `(?:incluindo|inclui|apenas|somente|só|so) [^.,;]{0,60}?(?:${COVERAGE_NOUNS})[^.,;]{0,40}`,
    "i",
  ),
  new RegExp(`com (?:${COVERAGE_NOUNS})(?: e (?:${COVERAGE_NOUNS}))?`, "i"),
];

/** Cobertura só se o texto disser o que o valor inclui/exclui. */
function extractAllegedCoverage(text: string): string | null {
  for (const pattern of COVERAGE_PATTERNS) {
    const match = text.match(pattern);
    if (match) return match[0].trim();
  }
  return null;
}

/* ------- status processual e contraditório: só do texto, ou null ------- */

const PROCEDURAL_MARKERS =
  /\b(inquerito|processo|denuncia|acao civil|acao penal|improbidade|condenad|absolvid|sentenca|liminar|indiciad|investigacao|apuracao|arquivad|prescrit)/;
const RESPONSE_MARKERS =
  /\b(negou|nega|em nota|procurad[oa]|nao se manifestou|nao respondeu|nao comentou|assessoria|defesa (afirmou|alega|disse|negou)|rebateu|contestou|refutou)/;

/**
 * Trecho literal com o status, se a matéria trouxer; senão null.
 * O resumo é procurado antes do título: é onde o estágio costuma estar
 * descrito, e o título sozinho repetiria a manchete.
 */
export function extractProceduralStatus(
  title: string,
  summary?: string | null,
): string | null {
  return (
    (summary ? sentenceWith(summary, PROCEDURAL_MARKERS) : null) ??
    sentenceWith(title, PROCEDURAL_MARKERS)
  );
}

/** Trecho literal do contraditório, se a matéria trouxer; senão null. */
export function extractResponseNote(
  title: string,
  summary?: string | null,
): string | null {
  return (
    (summary ? sentenceWith(summary, RESPONSE_MARKERS) : null) ??
    sentenceWith(title, RESPONSE_MARKERS)
  );
}

/* -------- 3) deduplicação de republicação / sindicação -------- */

/** Agências cuja republicação não conta como origem independente. */
export const KNOWN_WIRE_AGENCIES: ReadonlyArray<{
  slug: string;
  name: string;
  aliases: readonly string[];
}> = [
  { slug: "agencia-brasil", name: "Agência Brasil", aliases: ["agencia brasil", "ebc"] },
  { slug: "agencia-senado", name: "Agência Senado", aliases: ["agencia senado"] },
  { slug: "agencia-camara", name: "Agência Câmara", aliases: ["agencia camara"] },
  { slug: "reuters", name: "Reuters", aliases: ["reuters"] },
  { slug: "folhapress", name: "Folhapress", aliases: ["folhapress"] },
  { slug: "agencia-estado", name: "Agência Estado", aliases: ["agencia estado", "broadcast"] },
  { slug: "afp", name: "AFP", aliases: ["afp", "agence france-presse", "france presse"] },
  { slug: "efe", name: "EFE", aliases: ["agencia efe", "efe"] },
  { slug: "associated-press", name: "Associated Press", aliases: ["associated press"] },
];

/** Agência citada no título/resumo/veículo, ou null. */
export function detectWireAgency(
  title: string,
  summary?: string | null,
  publisher?: string | null,
): string | null {
  const text = ` ${normalizePressText(`${title} ${summary ?? ""} ${publisher ?? ""}`)} `;
  for (const agency of KNOWN_WIRE_AGENCIES) {
    if (agency.aliases.some((alias) => text.includes(` ${alias} `) || text.includes(` ${alias}|`) || text.includes(`(${alias})`) || text.includes(`- ${alias}`))) {
      return agency.slug;
    }
  }
  return null;
}

const TITLE_STOPWORDS = new Set([
  "a", "o", "as", "os", "de", "do", "da", "dos", "das", "em", "no", "na",
  "nos", "nas", "e", "que", "para", "por", "com", "sem", "um", "uma",
  "ao", "aos", "se", "foi", "ser", "sobre", "apos", "entre",
]);

/** Tokens significativos do título, sem sufixo de veículo ("- G1", "| UOL"). */
export function titleTokens(title: string): Set<string> {
  const withoutSuffix = title.replace(/\s+[-|–—]\s+[^-|–—]{2,40}$/, "");
  return new Set(
    normalizePressText(withoutSuffix)
      .replace(/[^a-z0-9 ]/g, " ")
      .split(" ")
      .filter((token) => token.length > 2 && !TITLE_STOPWORDS.has(token)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  return intersection / (a.size + b.size - intersection);
}

/**
 * Chave de origem de um item isolado: agência citada (quando há) +
 * impressão digital do título. A deduplicação fuzzy entre itens é feita
 * por `dedupePressItems`, que reatribui a chave do grupo.
 */
export function pressOriginKey(
  title: string,
  summary?: string | null,
  publisher?: string | null,
): string {
  const agency = detectWireAgency(title, summary, publisher);
  const fingerprint = [...titleTokens(title)].sort().join("-");
  return agency ? `agencia:${agency}:${fingerprint}` : `titulo:${fingerprint}`;
}

/**
 * Agrupa republicações: mesmo texto de agência (título similar + mesma
 * agência citada) ou título quase idêntico em qualquer veículo contam
 * como UMA origem. Devolve um representante por origem (o mais antigo;
 * sem data vai por último), com `republicationCount` = tamanho do grupo.
 * Não soma valores de nada — só conta cópias.
 */
export function dedupePressItems(items: PressLayerItem[]): PressLayerItem[] {
  const parent = items.map((_, index) => index);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a: number, b: number) => {
    parent[find(a)] = find(b);
  };

  const tokens = items.map((item) => titleTokens(item.title));
  const agencies = items.map((item) =>
    detectWireAgency(item.title, item.summary, item.publisher),
  );
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const similarity = jaccard(tokens[i], tokens[j]);
      const sameAgency = agencies[i] !== null && agencies[i] === agencies[j];
      if (similarity >= 0.85 || (sameAgency && similarity >= 0.55)) {
        union(i, j);
      }
    }
  }

  const groups = new Map<number, number[]>();
  items.forEach((_, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) ?? []), index]);
  });

  const representatives: Array<{ item: PressLayerItem; firstIndex: number }> = [];
  for (const indices of groups.values()) {
    const sorted = [...indices].sort((a, b) => {
      const dateA = items[a].publishedAt ? Date.parse(items[a].publishedAt) : Number.NaN;
      const dateB = items[b].publishedAt ? Date.parse(items[b].publishedAt) : Number.NaN;
      if (Number.isNaN(dateA) && Number.isNaN(dateB)) return a - b;
      if (Number.isNaN(dateA)) return 1;
      if (Number.isNaN(dateB)) return -1;
      return dateA - dateB || a - b;
    });
    const representative = items[sorted[0]];
    representatives.push({
      firstIndex: Math.min(...indices),
      item: {
        ...representative,
        originKey: pressOriginKey(
          representative.title,
          representative.summary,
          representative.publisher,
        ),
        republicationCount: indices.length,
      },
    });
  }
  return representatives
    .sort((a, b) => a.firstIndex - b.firstIndex)
    .map(({ item }) => item);
}

/** Origens independentes após deduplicar republicação/sindicação. */
export function countIndependentOrigins(items: PressLayerItem[]): number {
  return dedupePressItems(items).length;
}

/* ---------------------- 4) divergência sem vencedor ---------------------- */

/**
 * Compara um item de imprensa COM valor a um registro oficial da mesma
 * categoria/período (quem chama garante a correspondência; aqui só
 * recusamos quando o período alegado cita ano diferente do oficial).
 * Mostra os dois lados rotulados, sem escolher vencedor e sem promover
 * a alegação: sem documento primário adicional, ela continua alegação.
 * Valores iguais => null (não há divergência a mostrar).
 */
export function buildDivergenceNote(
  press: PressLayerItem,
  official: PublicSpendingRecord | null,
): string | null {
  if (!official || press.allegedAmountCents === null) return null;
  if (press.allegedAmountCents === official.amountCents) return null;

  const allegedYear = press.allegedPeriod?.match(/\d{4}/)?.[0];
  const officialYear = official.period.match(/\d{4}/)?.[0];
  if (allegedYear && officialYear && allegedYear !== officialYear) return null;

  const allegedPeriod = press.allegedPeriod ? `, período alegado: ${press.allegedPeriod}` : "";
  const coverage = press.allegedCoverage ? `, cobertura alegada: ${press.allegedCoverage}` : "";
  return (
    `Divergência sem vencedor — imprensa: ${press.publisher} alega ` +
    `${formatBrlCents(press.allegedAmountCents)}${allegedPeriod}${coverage} ` +
    `(alegação noticiada, não fato confirmado). ` +
    `Oficial: ${official.sourceName} registra ${formatBrlCents(official.amountCents)} ` +
    `no período ${official.period} (${official.description}). ` +
    `Os dois valores são exibidos lado a lado, sem soma e sem escolha de um deles; ` +
    `sem documento primário adicional, o valor da imprensa permanece alegação.`
  );
}

/** Novo item com a nota de divergência (não muta o original nem o promove). */
export function withDivergenceNote(
  press: PressLayerItem,
  official: PublicSpendingRecord | null,
): PressLayerItem {
  return { ...press, divergenceNote: buildDivergenceNote(press, official) };
}

/* ------------- 6) mapeamento politician_news -> PressLayerItem ------------- */

/**
 * Linha de `politician_news` como já coletada. `sentiment`,
 * `relevance_score` e `source_type` são aceitos e deliberadamente NÃO
 * carregados: sentimento/relevância não viram classificação nem fato.
 * `summary` é opcional porque a tabela atual pode não tê-lo.
 */
export interface PoliticianNewsRow {
  title: string | null;
  url: string | null;
  publisher: string | null;
  published_at: string | Date | null;
  summary?: string | null;
  sentiment?: string | null;
  relevance_score?: number | null;
  source_type?: string | null;
}

function toPublishedAt(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  return Number.isNaN(Date.parse(value)) ? null : value;
}

/**
 * Preserva veículo/data/link como coletados. Sem título ou sem link não
 * há item exibível (null) — nunca inventamos matéria. Status processual
 * e contraditório só do texto; senão null.
 */
export function mapPoliticianNewsRow(row: PoliticianNewsRow): PressLayerItem | null {
  const title = row.title?.trim();
  const url = row.url?.trim();
  if (!title || !url) return null;
  const summary = row.summary?.trim() ? row.summary.trim() : null;
  const publisher = row.publisher?.trim() || "Veículo não informado na coleta";
  const amount = extractAllegedAmount(title, summary);
  return {
    title,
    summary,
    publisher,
    url,
    publishedAt: toPublishedAt(row.published_at),
    claimType: classifyPressClaim(title, summary),
    allegedAmountCents: amount.allegedAmountCents,
    allegedPeriod: amount.allegedPeriod,
    allegedCoverage: amount.allegedCoverage,
    proceduralStatus: extractProceduralStatus(title, summary),
    responseNote: extractResponseNote(title, summary),
    originKey: pressOriginKey(title, summary, publisher),
    republicationCount: 1,
    divergenceNote: null,
  };
}

/** Item de `ultimasNoticias` (perfil) pelo mesmo caminho, sem nova coleta. */
export function mapUltimasNoticiasItem(item: {
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
}): PressLayerItem | null {
  return mapPoliticianNewsRow({
    title: item.title,
    url: item.link,
    publisher: item.source,
    published_at: item.publishedAt,
  });
}

/**
 * Monta os campos `press` + `pressIndependentOrigins` do perfil a partir
 * das linhas já coletadas, já deduplicadas. Nenhum total é calculado.
 */
export function buildPressLayer(rows: PoliticianNewsRow[]): {
  press: PressLayerItem[];
  pressIndependentOrigins: number;
} {
  const mapped = rows
    .map(mapPoliticianNewsRow)
    .filter((item): item is PressLayerItem => item !== null);
  const press = dedupePressItems(mapped);
  return { press, pressIndependentOrigins: press.length };
}
