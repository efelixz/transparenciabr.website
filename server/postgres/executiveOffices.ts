import * as cheerio from "cheerio";

/**
 * Cargos do Executivo, governadores, ex-presidentes e presidências das casas.
 *
 * Regras de identidade (docs/CARGOS_EXECUTIVO.md):
 * - Vínculo pessoa↔cargo só por ID oficial da fonte (SQ_CANDIDATO do TSE,
 *   código da Câmara/Senado) ou por nome civil completo EXATO e único.
 * - Apelido só resolve com vínculo verificado registrado em
 *   VERIFIED_ALIASES (com fonte); nunca por semelhança parcial.
 * - Correspondência parcial nunca é "exata" nem recebe confiança alta:
 *   é devolvida como candidata, com aviso, para o usuário escolher.
 * - Eleito (TSE) não é "em exercício": exercício atual só vem de fonte
 *   oficial atual (Planalto para ministros, mesas das casas). Governador
 *   eleito sem confirmação estadual fica como eleito, com gap explícito.
 */

export const PLANALTO_MINISTROS_URL =
  "https://www.gov.br/planalto/pt-br/conheca-a-presidencia/ministros-e-ministras";
export const PLANALTO_EX_PRESIDENTES_URL =
  "https://www.gov.br/planalto/pt-br/conheca-a-presidencia/biblioteca-da-pr/galeria-de-ex-presidentes";
export const PLANALTO_PRESIDENTE_URL =
  "https://www.gov.br/planalto/pt-br/conheca-a-presidencia/biografia-do-presidente";
export const PLANALTO_VICE_PRESIDENTE_URL =
  "https://www.gov.br/planalto/pt-br/vice-presidencia/acesso-a-informacao/institucional/biografia-do-vice-presidente-da-republica-1";
export const PLANALTO_AGENDA_PRIMEIRA_DAMA_URL =
  "https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/agenda-da-primeira-dama/agenda-da-primeira-dama";
export const PLANALTO_PRIMEIRA_DAMA_NOME_URL =
  "https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/noticias/2024/09/governo-federal-homenageia-personalidades-por-contribuicoes-a-saude-publica-no-brasil";
export const PLANALTO_SEGUNDA_DAMA_URL =
  "https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/discursos-e-pronunciamentos/2026/01/discurso-do-presidente-lula-durante-a-cerimonia-em-defesa-da-democracia";
export const FUNDO_SOCIAL_SP_LU_ALCKMIN_URL =
  "https://www.fundosocial.sp.gov.br/quem-somos/primeira-dama/maria-lucia-guimaraes-ribeiro-lu-alckmin/";
export const STF_COMPOSICAO_URL =
  "https://portal.stf.jus.br/textos/verTexto.asp?servico=bibliotecaConsultaProdutoBibliotecaPastaMinistro&pagina=ComposicaoAtual";
export const MPF_PGR_URL = "https://www.mpf.mp.br/pgr";
export const BCB_PRESIDENTES_URL = "https://www.bcb.gov.br/acessoinformacao/presidentes";
export const CAMARA_API_BASE = "https://dadosabertos.camara.leg.br/api/v2";
export const SENADO_API_BASE = "https://legis.senado.leg.br/dadosabertos";
export const tseConsultaCandUrl = (year: number) =>
  `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_${year}.zip`;

export type OfficeStatus =
  | "em_exercicio"
  | "eleito"
  | "ex-presidente"
  | "historico"
  // Primeira/segunda-dama: função institucional NÃO eletiva, sem mandato.
  // Nunca rotular como cargo eletivo nem "em exercício" de mandato.
  | "funcao_institucional";

export interface ExecutiveOfficeRecord {
  /** Código estável do cargo: presidente, vice-presidente, ministro,
   *  governador, vice-governador, ex-presidente,
   *  presidente-camara, presidente-senado. */
  officeCode: string;
  /** Rótulo completo como consta na fonte (ex.: "Ministro de Estado da Fazenda"). */
  officeTitle: string;
  scope: "federal" | "estadual" | "legislativo" | "judiciario";
  jurisdictionCode: string | null; // "BR" ou UF
  jurisdictionName: string | null;
  status: OfficeStatus;
  isCurrent: boolean;
  startDate: string | null; // ISO yyyy-mm-dd quando a fonte informa
  endDate: string | null;
  electionYear: number | null;
  sourceName: string;
  sourceUrl: string;
  /** Data de atualização declarada pela fonte, quando existe. */
  sourceUpdatedAt: string | null;
  /** Observação honesta de limitação (ex.: exercício não confirmado). */
  note: string | null;
  person: {
    displayName: string;
    fullName: string;
    partyAcronym: string | null;
    partyName: string | null;
    state: string | null;
    /** ID oficial na fonte (SQ_CANDIDATO, código Câmara/Senado), se houver. */
    externalId: string | null;
    source: string;
    sourceHouse: string;
    /** Slug preferido quando a pessoa ainda não existe na base. */
    preferredSlug: string;
  };
}

export function normalizeName(value: string | null | undefined): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function slugifyName(value: string): string {
  return normalizeName(value).replace(/\s+/g, "-").slice(0, 100);
}

const REGION_BY_STATE: Record<string, string> = {
  AC: "Norte", AL: "Nordeste", AP: "Norte", AM: "Norte", BA: "Nordeste",
  CE: "Nordeste", DF: "Centro-Oeste", ES: "Sudeste", GO: "Centro-Oeste",
  MA: "Nordeste", MT: "Centro-Oeste", MS: "Centro-Oeste", MG: "Sudeste",
  PA: "Norte", PB: "Nordeste", PR: "Sul", PE: "Nordeste", PI: "Nordeste",
  RJ: "Sudeste", RN: "Nordeste", RS: "Sul", RO: "Norte", RR: "Norte",
  SC: "Sul", SP: "Sudeste", SE: "Nordeste", TO: "Norte",
};
export const regionByState = (uf: string | null | undefined) =>
  uf ? REGION_BY_STATE[uf.toUpperCase()] ?? null : null;

/**
 * Apelidos com vínculo verificado. Cada entrada precisa de fonte oficial
 * que ligue o apelido à pessoa; sem isso, o apelido não entra aqui e a
 * busca devolve candidatos parciais em vez de chutar uma pessoa.
 */
export const VERIFIED_ALIASES: Array<{
  alias: string;
  fullName: string;
  sourceName: string;
  sourceUrl: string;
  note: string;
}> = [
  {
    alias: "lula",
    fullName: "Luiz Inácio Lula da Silva",
    sourceName: "TSE · consulta_cand (nome civil e nome de urna) / Planalto",
    sourceUrl: PLANALTO_EX_PRESIDENTES_URL,
    note: "\"Lula\" integra o nome civil registrado e é o nome de urna no TSE; não confundir com homônimos parciais (ex.: Lula da Fonte).",
  },
  {
    alias: "janja",
    fullName: "Rosângela Lula da Silva",
    sourceName: "Presidência da República · Planalto (agenda e notícias oficiais)",
    sourceUrl: PLANALTO_AGENDA_PRIMEIRA_DAMA_URL,
    note: "\"Janja\" é como a fonte oficial do Planalto identifica Rosângela Lula da Silva, primeira-dama do Brasil (função institucional não eletiva).",
  },
  {
    alias: "lu alckmin",
    fullName: "Maria Lúcia Guimarães Ribeiro Alckmin",
    sourceName: "Fundo Social de São Paulo (nome completo) / Planalto (segunda-dama)",
    sourceUrl: FUNDO_SOCIAL_SP_LU_ALCKMIN_URL,
    note: "\"Lu Alckmin\" é como as fontes oficiais identificam Maria Lúcia Guimarães Ribeiro Alckmin, segunda-dama do Brasil (função institucional não eletiva).",
  },
];

// ---------------------------------------------------------------------------
// Resolver de entidade: exata/alias só com vínculo verificado.
// ---------------------------------------------------------------------------

export interface ResolutionCandidate {
  slug: string;
  displayName: string | null;
  fullName: string | null;
  officeTitle: string | null;
  sourceUrl: string | null;
  /** Apelidos verificados registrados para esta pessoa (politician_aliases). */
  aliases?: string[];
}

export interface ResolutionResult {
  nome_encontrado: string | null;
  aliases: string[];
  cargo: string | null;
  fonte_principal: string | null;
  fontes_secundarias: string[];
  confidence: number;
  metodo: "exata" | "alias" | "parcial" | "ambigua" | "nao_encontrada";
  slug: string | null;
  aviso: string | null;
  candidatos: Array<{
    slug: string;
    nome: string | null;
    cargo: string | null;
    confidence: number;
    metodo: "exata" | "alias" | "parcial";
  }>;
}

function tokenSubset(query: string, name: string): boolean {
  const nameTokens = new Set(name.split(" ").filter(Boolean));
  return query.split(" ").filter(Boolean).every((t) => nameTokens.has(t));
}

export function resolveEntity(
  query: string,
  candidates: ResolutionCandidate[],
): ResolutionResult {
  const q = normalizeName(query);
  const empty: ResolutionResult = {
    nome_encontrado: null, aliases: [], cargo: null, fonte_principal: null,
    fontes_secundarias: [], confidence: 0, metodo: "nao_encontrada",
    slug: null, aviso: null, candidatos: [],
  };
  if (!q) return empty;

  const verified = VERIFIED_ALIASES.find((a) => normalizeName(a.alias) === q);

  type Scored = {
    candidate: ResolutionCandidate;
    confidence: number;
    metodo: "exata" | "alias" | "parcial";
  };
  const scored: Scored[] = [];

  for (const candidate of candidates) {
    const display = normalizeName(candidate.displayName);
    const full = normalizeName(candidate.fullName);
    const aliases = (candidate.aliases ?? []).map(normalizeName);

    if (q === display || (full && q === full)) {
      scored.push({ candidate, confidence: 0.98, metodo: "exata" });
      continue;
    }
    // Apelido verificado: só resolve para a pessoa cujo nome civil completo
    // confere exatamente com o vínculo registrado (ou que tem o apelido
    // gravado em politician_aliases pelo importador).
    if (
      (verified && full === normalizeName(verified.fullName)) ||
      aliases.includes(q)
    ) {
      scored.push({ candidate, confidence: 0.95, metodo: "alias" });
      continue;
    }
    // Parcial: prefixo, substring ou subconjunto de tokens. NUNCA exata.
    // Ex.: "lula" em "Lula da Fonte" é parcial de baixa confiança.
    if (
      (display && (display.startsWith(q) || display.includes(q) || tokenSubset(q, display))) ||
      (full && (full.includes(q) || tokenSubset(q, full)))
    ) {
      const startsWith = display.startsWith(q) || full.startsWith(q);
      scored.push({
        candidate,
        confidence: startsWith ? 0.55 : 0.45,
        metodo: "parcial",
      });
    }
  }

  scored.sort((a, b) => b.confidence - a.confidence);
  const candidatos = scored.slice(0, 8).map((s) => ({
    slug: s.candidate.slug,
    nome: s.candidate.displayName || s.candidate.fullName,
    cargo: s.candidate.officeTitle,
    confidence: s.confidence,
    metodo: s.metodo,
  }));

  if (scored.length === 0) {
    return {
      ...empty,
      aviso: verified
        ? `"${query}" tem vínculo verificado com ${verified.fullName}, mas essa pessoa ainda não está na base integrada. Nenhum homônimo parcial foi apresentado como sendo ela.`
        : `Nenhum registro corresponde a "${query}" na base integrada.`,
    };
  }

  const top = scored[0];
  const tied = scored.filter(
    (s) => s.confidence === top.confidence && s.metodo === top.metodo,
  );

  // Empate no topo ou só correspondências parciais múltiplas: não escolhe
  // uma pessoa pelo usuário.
  if (tied.length > 1 || (top.metodo === "parcial" && scored.length > 1)) {
    return {
      ...empty,
      metodo: "ambigua",
      confidence: top.confidence,
      aviso:
        "Mais de um registro corresponde parcialmente à busca. Homônimo ou nome parecido não é a mesma pessoa: escolha entre os candidatos.",
      candidatos,
    };
  }

  const c = top.candidate;
  return {
    nome_encontrado: c.displayName || c.fullName,
    aliases:
      c.fullName && c.displayName && c.fullName !== c.displayName
        ? [c.fullName]
        : [],
    cargo: c.officeTitle,
    fonte_principal: c.sourceUrl,
    fontes_secundarias: c.sourceUrl ? [c.sourceUrl] : [],
    confidence: top.confidence,
    metodo: top.metodo,
    slug: c.slug,
    aviso:
      top.metodo === "parcial"
        ? "Correspondência parcial: o nome buscado é apenas parte do nome deste registro. Confira se é a pessoa procurada antes de abrir o perfil."
        : top.metodo === "alias" && verified
          ? verified.note
          : null,
    candidatos,
  };
}

// ---------------------------------------------------------------------------
// Planalto — Ministros e Ministras (em exercício segundo a página oficial)
// ---------------------------------------------------------------------------


/** Texto com quebra de linha entre blocos (cheerio .text() concatena <p>). */
function htmlToLines($: ReturnType<typeof cheerio.load>): string[] {
  $("br").replaceWith("\n");
  $("p, div, li, h1, h2, h3, h4, tr").each((_, el) => {
    $(el).append("\n");
  });
  return $("body")
    .text()
    .replace(/\u00a0/g, " ")
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const MINISTER_TITLE_RE =
  /^(Ministr[oa] de Estado\b.*|Advocacia-Geral da União|Controladoria-Geral da União)$/i;

export function parseMinistrosPlanaltoHtml(html: string): {
  records: ExecutiveOfficeRecord[];
  sourceUpdatedAt: string | null;
} {
  const $ = cheerio.load(html);
  const text = $("body").text().replace(/\u00a0/g, " ");
  const updatedMatch = text.match(
    /Atualizado em\s+(\d{2})\/(\d{2})\/(\d{4})/i,
  );
  const sourceUpdatedAt = updatedMatch
    ? `${updatedMatch[3]}-${updatedMatch[2]}-${updatedMatch[1]}`
    : null;

  const pairs: Array<{ title: string; name: string }> = [];

  // Estrutura da página: cargo em destaque (strong/b) seguido do nome.
  $("strong, b").each((_, el) => {
    const title = $(el).text().replace(/\s+/g, " ").trim();
    if (!MINISTER_TITLE_RE.test(title)) return;
    // Nome: próximo texto não vazio após o elemento do cargo.
    let name = "";
    const parentText = $(el).parent().text().replace(/\s+/g, " ").trim();
    if (parentText.startsWith(title) && parentText.length > title.length) {
      name = parentText.slice(title.length).trim();
    }
    if (!name) {
      let node = $(el).parent().next();
      for (let i = 0; i < 3 && node.length && !name; i += 1) {
        name = node.text().replace(/\s+/g, " ").trim();
        node = node.next();
      }
    }
    if (name && !MINISTER_TITLE_RE.test(name)) pairs.push({ title, name });
  });

  // Fallback linha a linha (se o HTML mudar de marcação).
  if (pairs.length === 0) {
    const lines = htmlToLines($);
    for (let i = 0; i < lines.length - 1; i += 1) {
      if (MINISTER_TITLE_RE.test(lines[i]) && !MINISTER_TITLE_RE.test(lines[i + 1])) {
        pairs.push({ title: lines[i], name: lines[i + 1] });
      }
    }
  }

  const seen = new Set<string>();
  const records: ExecutiveOfficeRecord[] = [];
  for (const { title, name } of pairs) {
    const key = `${normalizeName(title)}|${normalizeName(name)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    records.push({
      officeCode: "ministro",
      officeTitle: title,
      scope: "federal",
      jurisdictionCode: "BR",
      jurisdictionName: "Brasil",
      status: "em_exercicio",
      isCurrent: true,
      startDate: null, // a página não informa posse; não inventar
      endDate: null,
      electionYear: null,
      sourceName: "Presidência da República · Planalto (Ministros e Ministras)",
      sourceUrl: PLANALTO_MINISTROS_URL,
      sourceUpdatedAt,
      note: sourceUpdatedAt
        ? `Titular segundo a página oficial do Planalto atualizada em ${sourceUpdatedAt.split("-").reverse().join("/")}; data de posse não informada na fonte.`
        : "Titular segundo a página oficial do Planalto; data de posse e de atualização não informadas na fonte.",
      person: {
        displayName: name,
        fullName: name,
        partyAcronym: null, // a página não informa partido
        partyName: null,
        state: null,
        externalId: null,
        source: "planalto_ministros",
        sourceHouse: "executivo_federal",
        preferredSlug: `exec-ministro-${slugifyName(name)}`,
      },
    });
  }
  return { records, sourceUpdatedAt };
}

// ---------------------------------------------------------------------------
// Planalto — Galeria de ex-presidentes (histórico; sem período na listagem)
// ---------------------------------------------------------------------------

export function parseExPresidentesHtml(html: string): string[] {
  const $ = cheerio.load(html);
  const names: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string) => {
    const name = raw
      .replace(/\s+/g, " ")
      .replace(/\s*\d{2}\/\d{2}\/\d{4}\s*$/, "")
      .trim();
    const tokens = name.split(" ").filter(Boolean);
    if (tokens.length < 2 || tokens.length > 7) return;
    if (/galeria|anterior|próximo|proximo|presidente/i.test(name)) return;
    if (!/^[A-ZÀ-Ú]/.test(name)) return;
    const key = normalizeName(name);
    if (seen.has(key)) return;
    seen.add(key);
    names.push(name);
  };
  // Itens da galeria são links para a ficha de cada ex-presidente.
  $("a").each((_, el) => {
    const href = $(el).attr("href") || "";
    if (/ex-presidentes\//.test(href)) push($(el).text());
  });
  if (names.length === 0) {
    // Fallback: linhas "Nome dd/mm/aaaa" da listagem.
    for (const line of htmlToLines($)) {
      if (/\d{2}\/\d{2}\/\d{4}\s*$/.test(line.trim())) push(line);
    }
  }
  return names;
}

export function exPresidenteRecord(fullName: string): ExecutiveOfficeRecord {
  return {
    officeCode: "ex-presidente",
    officeTitle: "Ex-presidente da República",
    scope: "federal",
    jurisdictionCode: "BR",
    jurisdictionName: "Brasil",
    status: "ex-presidente",
    isCurrent: false,
    startDate: null, // período fica na ficha individual; não inventar
    endDate: null,
    electionYear: null,
    sourceName: "Presidência da República · Biblioteca (Galeria de ex-Presidentes)",
    sourceUrl: PLANALTO_EX_PRESIDENTES_URL,
    sourceUpdatedAt: null,
    note: "Consta na galeria oficial de ex-presidentes; período do mandato não informado na listagem importada.",
    person: {
      displayName: fullName,
      fullName,
      partyAcronym: null,
      partyName: null,
      state: null,
      externalId: null,
      source: "planalto_galeria_ex_presidentes",
      sourceHouse: "executivo_federal",
      preferredSlug: `exec-ex-presidente-${slugifyName(fullName)}`,
    },
  };
}


// ---------------------------------------------------------------------------
// Planalto — presidente e vice em exercício (páginas oficiais de biografia)
// ---------------------------------------------------------------------------

const MONTHS_PT: Record<string, string> = {
  janeiro: "01", fevereiro: "02", "março": "03", abril: "04", maio: "05",
  junho: "06", julho: "07", agosto: "08", setembro: "09", outubro: "10",
  novembro: "11", dezembro: "12",
};

export function parsePlanaltoTitularHtml(
  html: string,
  kind: "presidente" | "vice-presidente",
): ExecutiveOfficeRecord | null {
  const $ = cheerio.load(html);
  const text = $("body").text().replace(/\u00a0/g, " ");
  const lines = htmlToLines($);
  const updatedMatch = text.match(/Atualizado em\s+(\d{2})\/(\d{2})\/(\d{4})/i);
  const sourceUpdatedAt = updatedMatch
    ? `${updatedMatch[3]}-${updatedMatch[2]}-${updatedMatch[1]}`
    : null;

  let fullName: string | null = null;
  let startDate: string | null = null;

  if (kind === "presidente") {
    // Estrutura oficial: "BIOGRAFIA / <Nome> / 39º Presidente do Brasil".
    const idx = lines.findIndex((l) => /^\d+º\s+Presidente/i.test(l));
    if (idx > 0) fullName = lines[idx - 1];
  } else {
    // "Desde 1º de janeiro de 2023, é o 26º vice-presidente da República"
    // precedido de "<Nome completo> é ..." no início da biografia.
    const flat = lines.join(" ");
    const since = flat.match(
      /Desde\s+(\d{1,2})º?\s+de\s+(\w+)\s+de\s+(\d{4}),?\s+é\s+o\s+\d+º\s+vice-presidente/i,
    );
    if (since && MONTHS_PT[since[2].toLowerCase()]) {
      startDate = `${since[3]}-${MONTHS_PT[since[2].toLowerCase()]}-${since[1].padStart(2, "0")}`;
    }
    const subject = flat.match(
      /([A-ZÀ-Ú][\wÀ-ú]+(?:\s+(?:de|da|do|das|dos|e)\s+[\wÀ-ú]+|\s+[A-ZÀ-Ú][\wÀ-ú]+){1,6})\s+é\s+/,
    );
    if (subject) fullName = subject[1].trim();
  }

  if (!fullName || fullName.split(" ").length < 2) return null;
  const isPresident = kind === "presidente";
  return {
    officeCode: kind,
    officeTitle: isPresident ? "Presidente da República" : "Vice-presidente da República",
    scope: "federal",
    jurisdictionCode: "BR",
    jurisdictionName: "Brasil",
    status: "em_exercicio",
    isCurrent: true,
    startDate,
    endDate: null,
    electionYear: null,
    sourceName: isPresident
      ? "Presidência da República · Planalto (Biografia do Presidente)"
      : "Vice-Presidência da República · Planalto (Biografia do Vice-Presidente)",
    sourceUrl: isPresident ? PLANALTO_PRESIDENTE_URL : PLANALTO_VICE_PRESIDENTE_URL,
    sourceUpdatedAt,
    note: "Titular em exercício segundo a página oficial do Planalto na coleta.",
    person: {
      displayName: fullName,
      fullName,
      partyAcronym: null,
      partyName: null,
      state: null,
      externalId: null,
      source: "planalto_presidencia",
      sourceHouse: "executivo_federal",
      preferredSlug: `exec-${kind}-${slugifyName(fullName)}`,
    },
  };
}

// ---------------------------------------------------------------------------
// TSE consulta_cand — eleitos para Executivo federal/estadual
// ---------------------------------------------------------------------------

const TSE_EXECUTIVE_OFFICES: Record<
  string,
  { code: string; title: string; scope: "federal" | "estadual" }
> = {
  PRESIDENTE: { code: "presidente", title: "Presidente da República", scope: "federal" },
  "VICE-PRESIDENTE": { code: "vice-presidente", title: "Vice-presidente da República", scope: "federal" },
  GOVERNADOR: { code: "governador", title: "Governador", scope: "estadual" },
  "VICE-GOVERNADOR": { code: "vice-governador", title: "Vice-governador", scope: "estadual" },
};

const NAME_PARTICLES = new Set(["de", "da", "do", "das", "dos", "e"]);

/** TSE publica nomes em caixa alta; exibe em caixa de título sem inventar grafia nova. */
export function titleCaseName(value: string): string {
  if (value !== value.toUpperCase()) return value;
  return value
    .toLowerCase()
    .split(/\s+/)
    .map((word, i) =>
      i > 0 && NAME_PARTICLES.has(word)
        ? word
        : word.replace(/(^|[-'])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase()),
    )
    .join(" ");
}

function tseNullable(value: string | undefined): string | null {
  const v = (value || "").trim();
  if (!v || v === "#NULO" || v === "-1" || v === "-4") return null;
  return v;
}

export function mapTseExecutiveRow(
  columns: string[],
  index: Record<string, number>,
  electionYear: number,
): ExecutiveOfficeRecord | null {
  const get = (field: string) =>
    Number.isInteger(index[field]) ? tseNullable(columns[index[field]]) : null;

  const situacao = get("DS_SIT_TOT_TURNO") || "";
  if (!normalizeName(situacao).startsWith("eleito")) return null;

  const cargo = (get("DS_CARGO") || "").toUpperCase();
  const office = TSE_EXECUTIVE_OFFICES[cargo];
  if (!office) return null;

  const sq = get("SQ_CANDIDATO");
  const fullName = get("NM_CANDIDATO");
  const ballotName = get("NM_URNA_CANDIDATO");
  const uf = get("SG_UF");
  if (!sq || !fullName) return null;
  if (office.scope === "estadual" && (!uf || uf === "BR")) return null;

  const sourceUrl = `${tseConsultaCandUrl(electionYear)}#${get("CD_ELEICAO") || "0"}-${get("SG_UE") || "00000"}-${sq}`;
  const jurisdictionName =
    office.scope === "federal" ? "Brasil" : titleCaseName(get("NM_UE") || uf || "");

  return {
    officeCode: office.code,
    officeTitle:
      office.scope === "estadual"
        ? `${office.title} · ${jurisdictionName} (${uf})`
        : office.title,
    scope: office.scope,
    jurisdictionCode: office.scope === "federal" ? "BR" : uf,
    jurisdictionName,
    // Eleito no TSE ≠ em exercício. Exercício atual exige fonte atual
    // (Planalto/estadual); aqui fica o registro eleitoral, rotulado.
    status: "eleito",
    isCurrent: false,
    startDate: null,
    endDate: null,
    electionYear,
    sourceName: `TSE · consulta_cand ${electionYear} (eleitos)`,
    sourceUrl,
    sourceUpdatedAt: null,
    note:
      office.scope === "estadual"
        ? `Eleito em ${electionYear} segundo o TSE (${situacao}). Exercício atual não confirmado por fonte oficial estadual nesta importação — renúncia, afastamento ou posse do sucessor não aparecem no registro eleitoral.`
        : `Eleito em ${electionYear} segundo o TSE (${situacao}). O registro eleitoral, sozinho, não comprova exercício na data da consulta.`,
    person: {
      displayName: titleCaseName(ballotName || fullName),
      fullName: titleCaseName(fullName),
      partyAcronym: get("SG_PARTIDO"),
      partyName: get("NM_PARTIDO"),
      state: office.scope === "estadual" ? uf : null,
      externalId: sq,
      source: `tse_consulta_cand_${electionYear}`,
      sourceHouse: "tse",
      // Mesmo slug do importador geral do TSE: reimportar não duplica.
      preferredSlug: `tse-${electionYear}-${sq}-${slugifyName(cargo)}`,
    },
  };
}

// ---------------------------------------------------------------------------
// Mesas da Câmara e do Senado (presidência da casa, com período da fonte)
// ---------------------------------------------------------------------------

export function parseCamaraMesa(payload: unknown): ExecutiveOfficeRecord[] {
  const dados =
    payload && typeof payload === "object" && Array.isArray((payload as any).dados)
      ? ((payload as any).dados as any[])
      : Array.isArray(payload)
        ? (payload as any[])
        : [];
  const records: ExecutiveOfficeRecord[] = [];
  for (const item of dados) {
    const cargo = String(item?.cargo || item?.descricaoCargo || "").trim();
    if (!/^presidente$/i.test(cargo)) continue;
    const id = item?.id ?? item?.idDeputado ?? item?.deputado?.id;
    const nome = String(item?.nome || item?.nomeDeputado || item?.deputado?.nome || "").trim();
    if (!id || !nome) continue;
    records.push({
      officeCode: "presidente-camara",
      officeTitle: "Presidente da Câmara dos Deputados",
      scope: "legislativo",
      jurisdictionCode: "BR",
      jurisdictionName: "Câmara dos Deputados",
      status: "em_exercicio",
      isCurrent: true,
      startDate: typeof item?.dataInicio === "string" ? item.dataInicio.slice(0, 10) : null,
      endDate: typeof item?.dataFim === "string" ? item.dataFim.slice(0, 10) : null,
      electionYear: null,
      sourceName: "Câmara dos Deputados · Dados Abertos (Mesa Diretora)",
      sourceUrl: `${CAMARA_API_BASE}/deputados/${id}`,
      sourceUpdatedAt: null,
      note: "Presidência da Mesa segundo a API de Dados Abertos da Câmara na coleta.",
      person: {
        displayName: nome,
        fullName: nome,
        partyAcronym: item?.siglaPartido || null,
        partyName: null,
        state: item?.siglaUf || null,
        externalId: String(id),
        source: "camara_api",
        sourceHouse: "camara",
        preferredSlug: `dep-${id}-${slugifyName(nome)}`,
      },
    });
  }
  return records;
}

/**
 * Senado: /senador/{codigo}/cargos devolve os cargos em órgãos. Parser
 * tolerante a variações de forma (XML convertido): procura objetos com
 * descrição de cargo "Presidente" em órgão da Comissão Diretora/Mesa,
 * sem data de fim passada em relação a `today`.
 */
export function parseSenadoCargosPresidencia(
  payload: unknown,
  senator: { codigo: string; nome: string; nomeCompleto?: string | null; partido?: string | null; uf?: string | null },
  today = new Date().toISOString().slice(0, 10),
): ExecutiveOfficeRecord[] {
  const found: ExecutiveOfficeRecord[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const obj = node as Record<string, unknown>;
    const values = Object.values(obj).filter((v) => typeof v === "string") as string[];
    const joined = normalizeName(values.join(" "));
    const isPresidentRole =
      /\bpresidente\b/.test(joined) &&
      /(comissao diretora|mesa)/.test(joined) &&
      !/vice presidente/.test(joined);
    if (isPresidentRole) {
      const dates = values
        .map((v) => v.match(/\d{4}-\d{2}-\d{2}/)?.[0])
        .filter(Boolean) as string[];
      const start = dates[0] ?? null;
      const end = dates.length > 1 ? dates[dates.length - 1] : null;
      const current = !end || end >= today;
      if (current && found.length === 0) {
        found.push({
          officeCode: "presidente-senado",
          officeTitle: "Presidente do Senado Federal",
          scope: "legislativo",
          jurisdictionCode: "BR",
          jurisdictionName: "Senado Federal",
          status: "em_exercicio",
          isCurrent: true,
          startDate: start,
          endDate: end,
          electionYear: null,
          sourceName: "Senado Federal · Dados Abertos (cargos do senador)",
          sourceUrl: `${SENADO_API_BASE}/senador/${senator.codigo}/cargos`,
          sourceUpdatedAt: null,
          note: "Presidência da Comissão Diretora (Mesa) segundo os Dados Abertos do Senado na coleta.",
          person: {
            displayName: senator.nome,
            fullName: senator.nomeCompleto || senator.nome,
            partyAcronym: senator.partido || null,
            partyName: null,
            state: senator.uf || null,
            externalId: senator.codigo,
            source: "senado_api",
            sourceHouse: "senado",
            preferredSlug: `sen-${senator.codigo}-${slugifyName(senator.nome)}`,
          },
        });
      }
    }
    Object.values(obj).forEach(visit);
  };
  visit(payload);
  return found;
}


// ---------------------------------------------------------------------------
// Primeira-dama e segunda-dama: função institucional NÃO eletiva.
// Sem mandato, sem salário/patrimônio inventados. A fonte oficial precisa
// nomear a pessoa na função; sem isso, nada é criado (lacuna documentada).
// ---------------------------------------------------------------------------

function flatText(html: string): string {
  const $ = cheerio.load(html);
  return $("body").text().replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export function parsePrimeiraDamaHtml(
  agendaHtml: string,
  nomeCompletoHtml?: string,
): ExecutiveOfficeRecord | null {
  const agenda = flatText(agendaHtml);
  // Agenda oficial: "Primeira-dama Janja Lula da Silva".
  const display = agenda.match(/Primeira-dama\s+([A-ZÀ-Ú][\wÀ-ú]+(?:\s+(?:de|da|do|das|dos)\s+[\wÀ-ú]+|\s+[A-ZÀ-Ú][\wÀ-ú]+){1,4})/);
  if (!display) return null;
  const displayName = display[1].trim();
  // Nome civil completo só se uma fonte oficial o afirmar junto do apelido:
  // "primeira-dama do Brasil, Rosângela Lula da Silva, a Janja".
  let fullName = displayName;
  const extra = nomeCompletoHtml ? flatText(nomeCompletoHtml) : "";
  const civil = extra.match(
    /primeira-dama do Brasil,\s+([A-ZÀ-Ú][\wÀ-ú]+(?:\s+(?:de|da|do|das|dos)\s+[\wÀ-ú]+|\s+[A-ZÀ-Ú][\wÀ-ú]+){1,5}),\s+a\s+Janja/i,
  );
  if (civil) fullName = civil[1].trim();
  return {
    officeCode: "primeira-dama",
    officeTitle: "Primeira-dama do Brasil",
    scope: "federal",
    jurisdictionCode: "BR",
    jurisdictionName: "Brasil",
    status: "funcao_institucional",
    isCurrent: true,
    startDate: null, // fonte não informa início da função; não inventar
    endDate: null,
    electionYear: null,
    sourceName: "Presidência da República · Planalto (Agenda da Primeira-Dama)",
    sourceUrl: PLANALTO_AGENDA_PRIMEIRA_DAMA_URL,
    sourceUpdatedAt: null,
    note: "Função institucional não eletiva, sem mandato: a agenda oficial do Planalto publica compromissos da primeira-dama. Salário, patrimônio e período não constam nesta fonte e não são estimados.",
    person: {
      displayName,
      fullName,
      partyAcronym: null,
      partyName: null,
      state: null,
      externalId: null,
      source: "planalto_primeira_dama",
      sourceHouse: "executivo_federal",
      preferredSlug: `exec-primeira-dama-${slugifyName(fullName)}`,
    },
  };
}

export function parseSegundaDamaHtml(
  planaltoHtml: string,
  nomeCompletoHtml?: string,
): ExecutiveOfficeRecord | null {
  const text = flatText(planaltoHtml);
  // Fonte oficial federal: "segunda-dama do Brasil" / "segunda-dama Lu Alckmin".
  const display = text.match(/segunda-dama(?:\s+do Brasil)?[,\s]+([A-ZÀ-Ú][\wÀ-ú]+\s+[A-ZÀ-Ú][\wÀ-ú]+)/i);
  if (!display) return null;
  const displayName = display[1].trim();
  let fullName = displayName;
  const extra = nomeCompletoHtml ? flatText(nomeCompletoHtml) : "";
  const civil = extra.match(
    /([A-ZÀ-Ú][\wÀ-ú]+(?:\s+[A-ZÀ-Ú][\wÀ-ú]+){2,5})\s*\(Lu\)\s*Alckmin/,
  );
  if (civil) {
    // A página mistura navegação capitalizada antes do título; o nome
    // civil são os últimos 4 tokens antes de "(Lu) Alckmin".
    const tokens = civil[1].trim().split(/\s+/).slice(-4);
    fullName = `${tokens.join(" ")} Alckmin`;
  }
  return {
    officeCode: "segunda-dama",
    officeTitle: "Segunda-dama do Brasil",
    scope: "federal",
    jurisdictionCode: "BR",
    jurisdictionName: "Brasil",
    status: "funcao_institucional",
    isCurrent: true,
    startDate: null,
    endDate: null,
    electionYear: null,
    sourceName: "Presidência da República · Planalto (pronunciamento oficial) / Fundo Social de São Paulo (nome completo)",
    sourceUrl: PLANALTO_SEGUNDA_DAMA_URL,
    sourceUpdatedAt: null,
    note: "Função institucional não eletiva, sem mandato. Não há página permanente da segunda-dama no Planalto: a confirmação vem de pronunciamento oficial datado, então conferir a data da fonte. Salário, patrimônio e período não são estimados.",
    person: {
      displayName,
      fullName,
      partyAcronym: null,
      partyName: null,
      state: null,
      externalId: null,
      source: "planalto_segunda_dama",
      sourceHouse: "executivo_federal",
      preferredSlug: `exec-segunda-dama-${slugifyName(fullName)}`,
    },
  };
}

// ---------------------------------------------------------------------------
// Autoridades de topo fora do Executivo: STF, PGR, Banco Central.
// Parser só cria registro se a página oficial nomear o titular na função.
// AGU já entra pela página de ministros do Planalto (Advocacia-Geral da União).
// ---------------------------------------------------------------------------

function topAuthorityRecord(args: {
  officeCode: string; officeTitle: string; scope: ExecutiveOfficeRecord["scope"];
  fullName: string; sourceName: string; sourceUrl: string; note: string;
  source: string; sourceHouse: string;
}): ExecutiveOfficeRecord {
  return {
    officeCode: args.officeCode,
    officeTitle: args.officeTitle,
    scope: args.scope,
    jurisdictionCode: "BR",
    jurisdictionName: "Brasil",
    status: "em_exercicio",
    isCurrent: true,
    startDate: null, // período só entra se a fonte coletada informar
    endDate: null,
    electionYear: null,
    sourceName: args.sourceName,
    sourceUrl: args.sourceUrl,
    sourceUpdatedAt: null,
    note: args.note,
    person: {
      displayName: args.fullName,
      fullName: args.fullName,
      partyAcronym: null,
      partyName: null,
      state: null,
      externalId: null,
      source: args.source,
      sourceHouse: args.sourceHouse,
      preferredSlug: `exec-${args.officeCode}-${slugifyName(args.fullName)}`,
    },
  };
}

export function parseStfPresidenteHtml(html: string): ExecutiveOfficeRecord | null {
  const text = flatText(html);
  // Composição atual do STF: "Ministro Edson Fachin (Presidente)".
  const m = text.match(/Ministr[oa]\s+([A-ZÀ-Ú][\wÀ-ú]+(?:\s+[A-ZÀ-Ú][\wÀ-ú]+){1,4})\s*\(Presidente\)/);
  if (!m) return null;
  return topAuthorityRecord({
    officeCode: "presidente-stf",
    officeTitle: "Presidente do Supremo Tribunal Federal",
    scope: "judiciario",
    fullName: m[1].trim(),
    sourceName: "Supremo Tribunal Federal · Composição Atual",
    sourceUrl: STF_COMPOSICAO_URL,
    note: "Presidência do STF segundo a composição atual publicada pelo tribunal na coleta; período do biênio não extraído desta página.",
    source: "stf_composicao",
    sourceHouse: "judiciario",
  });
}

export function parsePgrHtml(html: string): ExecutiveOfficeRecord | null {
  const text = flatText(html);
  const m = text.match(
    /[Pp]rocurador-geral da República,\s+([A-ZÀ-Ú][\wÀ-ú]+(?:\s+[A-ZÀ-Ú][\wÀ-ú]+){1,4})/,
  );
  if (!m) return null;
  return topAuthorityRecord({
    officeCode: "procurador-geral-republica",
    officeTitle: "Procurador-Geral da República",
    scope: "federal",
    fullName: m[1].trim(),
    sourceName: "Ministério Público Federal · Procuradoria-Geral da República",
    sourceUrl: MPF_PGR_URL,
    note: "Titular da PGR segundo página oficial do MPF na coleta; período do mandato não extraído desta página.",
    source: "mpf_pgr",
    sourceHouse: "ministerio_publico",
  });
}

export function parseBcbPresidenteHtml(html: string): ExecutiveOfficeRecord | null {
  const text = flatText(html);
  const m =
    text.match(/([A-ZÀ-Ú][\wÀ-ú]+(?:\s+[A-ZÀ-Ú][\wÀ-ú]+){1,4})\s+Presidente do Banco Central/) ||
    text.match(/Governor\s*-\s*President\s+([A-ZÀ-Ú][\wÀ-ú]+(?:\s+[A-ZÀ-Ú][\wÀ-ú]+){1,4})/);
  if (!m) return null;
  return topAuthorityRecord({
    officeCode: "presidente-banco-central",
    officeTitle: "Presidente do Banco Central do Brasil",
    scope: "federal",
    fullName: m[1].trim(),
    sourceName: "Banco Central do Brasil · Presidentes",
    sourceUrl: BCB_PRESIDENTES_URL,
    note: "Presidência do Banco Central segundo página oficial do BCB na coleta; período do mandato não extraído desta página.",
    source: "bcb_presidentes",
    sourceHouse: "banco_central",
  });
}

// ---------------------------------------------------------------------------
// Leitura: cargo atual a partir dos cargos registrados
// ---------------------------------------------------------------------------

export interface StoredOffice {
  officeCode: string;
  officeTitle: string;
  status: string;
  isCurrent: boolean;
  startDate: string | null;
  endDate: string | null;
  electionYear: number | null;
  jurisdictionName: string | null;
  electoralState: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  sourceUpdatedAt: string | null;
  collectedAt: string | null;
  note: string | null;
}

const OFFICE_PRIORITY: Record<string, number> = {
  presidente: 0,
  "vice-presidente": 1,
  ministro: 2,
  governador: 3,
  "vice-governador": 4,
  "presidente-camara": 5,
  "presidente-senado": 5,
  "primeira-dama": 2,
  "segunda-dama": 2,
  "presidente-stf": 5,
  "procurador-geral-republica": 6,
  "presidente-banco-central": 6,
  senador: 6,
  deputado_federal: 7,
  "ex-presidente": 9,
};

/** Rótulos de cargo atual (em exercício) em ordem de relevância. */
export function currentOfficeLabels(offices: StoredOffice[]): string[] {
  return offices
    .filter((o) => o.isCurrent && (o.status === "em_exercicio" || o.status === "funcao_institucional"))
    .sort(
      (a, b) =>
        (OFFICE_PRIORITY[a.officeCode] ?? 8) - (OFFICE_PRIORITY[b.officeCode] ?? 8),
    )
    .map((o) =>
      o.status === "funcao_institucional"
        ? `${o.officeTitle} (função institucional não eletiva)`
        : o.officeTitle,
    );
}

/**
 * Cargo principal para exibição: cargo em exercício mais relevante; se não
 * houver, o registro eleitoral mais recente rotulado como eleito; senão o
 * cargo do cadastro de origem.
 */
export function primaryOfficeLabel(
  offices: StoredOffice[],
  fallbackOfficeTitle: string | null,
): string {
  const current = currentOfficeLabels(offices);
  if (current.length > 0) return current[0];
  const elected = offices
    .filter((o) => o.status === "eleito")
    .sort((a, b) => (b.electionYear ?? 0) - (a.electionYear ?? 0))[0];
  if (elected) {
    return `${elected.officeTitle} (eleito em ${elected.electionYear ?? "ano não informado"}; exercício atual não confirmado)`;
  }
  return fallbackOfficeTitle || "Cargo não informado";
}

export function officeToMandate(office: StoredOffice) {
  return {
    titulo: office.officeTitle,
    casa:
      office.jurisdictionName ||
      (office.officeCode === "presidente-camara"
        ? "Câmara dos Deputados"
        : office.officeCode === "presidente-senado"
          ? "Senado Federal"
          : "Executivo"),
    estado: office.electoralState,
    inicio: office.startDate,
    fim: office.endDate,
    status: office.status,
    fonteNome: office.sourceName,
    fonteUrl: office.sourceUrl,
    coletadoEm: office.collectedAt,
    eleicaoAno: office.electionYear,
    observacao: office.note,
  };
}
