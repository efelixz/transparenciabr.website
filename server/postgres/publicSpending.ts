/**
 * Gastos com dinheiro público — módulo puro (parse + agregação + guardas).
 *
 * Fontes oficiais abertas do Portal da Transparência (CGU):
 * - CPGF:  https://portaldatransparencia.gov.br/download-de-dados/cpgf/AAAAMM
 * - Viagens (SCDP): https://portaldatransparencia.gov.br/download-de-dados/viagens/AAAA
 * A API REST do Portal exige chave (401 sem chave); os downloads abertos não.
 *
 * Regras inegociáveis (contrato em shared/public-spending.ts):
 * - Nenhum número sem fonte primária oficial https verificável.
 * - Categorias nunca são somadas entre si: não existe função de total.
 * - Estrutura do órgão nunca vira gasto pessoal.
 * - Linha sob sigilo vira lacuna (PublicSpendingGap), nunca valor atribuído a pessoa.
 * - Imprensa nunca entra aqui; é camada separada.
 */
import {
  STRUCTURE_CATEGORIES,
  type PressLayerItem,
  type PublicSpendingCategory,
  type PublicSpendingGap,
  type PublicSpendingRecord,
} from "@shared/public-spending";

export const CPGF_SOURCE_NAME = "Portal da Transparência (CGU) — CPGF, download de dados abertos";
export const VIAGENS_SOURCE_NAME = "Portal da Transparência (CGU) — Viagens a serviço (SCDP), download de dados abertos";

export function cpgfDownloadUrl(yearMonth: string): string {
  if (!/^\d{6}$/.test(yearMonth)) throw new Error(`Mês CPGF inválido (esperado AAAAMM): ${yearMonth}`);
  return `https://portaldatransparencia.gov.br/download-de-dados/cpgf/${yearMonth}`;
}

export function viagensDownloadUrl(year: string): string {
  if (!/^\d{4}$/.test(year)) throw new Error(`Ano de viagens inválido (esperado AAAA): ${year}`);
  return `https://portaldatransparencia.gov.br/download-de-dados/viagens/${year}`;
}

/* ---------------- valores e texto ---------------- */

/** "1.454.014,28" -> 145401428. Vazio/inválido -> null. Sem float: matemática em string. */
export function parsePtBrMoneyToCents(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const text = raw.trim().replace(/^R\$\s*/i, "");
  if (!text) return null;
  const match = /^(-?)(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const reais = match[2].replace(/\./g, "");
  const centavos = (match[3] ?? "").padEnd(2, "0");
  const cents = Number(reais) * 100 + Number(centavos);
  return match[1] === "-" ? -cents : cents;
}

export function decodeLatin1(buffer: Buffer | Uint8Array): string {
  return new TextDecoder("iso-8859-1").decode(buffer);
}

/** Normalização para casamento de nome exato (sem acento, maiúsculas, espaços únicos). */
export function normalizePersonName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

/**
 * Casa nome da fonte com aliases por igualdade normalizada — nunca por substring
 * (ex.: "JANJA" não pode casar com "ROVIAN ALEXANDRE JANJAR" nas viagens 2025).
 */
export function matchesPersonAliases(sourceName: string, aliases: readonly string[]): boolean {
  const normalized = normalizePersonName(sourceName);
  return aliases.some((alias) => normalizePersonName(alias) === normalized);
}

/** Parser CSV com separador ";" e campos entre aspas (formato Portal da Transparência). */
export function parseSemicolonCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    if (row.length > 1 || row[0].trim() !== "") rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ";") {
      pushField();
    } else if (ch === "\n") {
      pushRow();
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) pushRow();
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.replace(/^﻿/, "").trim());
  return rows.slice(1).map((values) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = (values[index] ?? "").trim();
    });
    return record;
  });
}

/* ---------------- validação e guardas ---------------- */

const OFFICIAL_HOST_SUFFIXES = [".gov.br", ".leg.br", ".jus.br", ".mp.br", ".tc.br"] as const;

export function isOfficialSourceUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return OFFICIAL_HOST_SUFFIXES.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
  } catch {
    return false;
  }
}

/** Registro sem fonte oficial https é rejeitado — número sem fonte não é exibido. */
export function assertValidRecord(record: PublicSpendingRecord): PublicSpendingRecord {
  if (!isOfficialSourceUrl(record.sourceUrl)) {
    throw new Error(
      `Registro de gasto público rejeitado: fonte não é URL oficial https (${record.sourceUrl || "vazia"}).`,
    );
  }
  if (!record.sourceName.trim()) throw new Error("Registro de gasto público rejeitado: sourceName vazio.");
  if (!Number.isInteger(record.amountCents)) throw new Error("amountCents deve ser inteiro (centavos).");
  if (!/^\d{4}(-\d{2})?$/.test(record.period)) throw new Error(`Período inválido: ${record.period}`);
  // Estrutura nunca vira pessoal, mesmo se quem montou o registro errar a flag.
  if (STRUCTURE_CATEGORIES.has(record.category) && !record.isStructure) {
    return { ...record, isStructure: true };
  }
  return record;
}

export function validateRecords(records: readonly PublicSpendingRecord[]): PublicSpendingRecord[] {
  return records.map(assertValidRecord);
}

/** Apenas registros pessoais: estrutura fica fora por construção. */
export function personalRecords(records: readonly PublicSpendingRecord[]): PublicSpendingRecord[] {
  return records.filter((r) => !r.isStructure && !STRUCTURE_CATEGORIES.has(r.category));
}

export function structureRecords(records: readonly PublicSpendingRecord[]): PublicSpendingRecord[] {
  return records.filter((r) => r.isStructure || STRUCTURE_CATEGORIES.has(r.category));
}

/** Agrupa por categoria para exibição. Propositalmente NÃO há total entre categorias. */
export function groupRecordsByCategory(
  records: readonly PublicSpendingRecord[],
): Partial<Record<PublicSpendingCategory, PublicSpendingRecord[]>> {
  const grouped: Partial<Record<PublicSpendingCategory, PublicSpendingRecord[]>> = {};
  for (const record of records) {
    (grouped[record.category] ??= []).push(record);
  }
  return grouped;
}

/** Comparação entre pares só vale na mesma categoria e no mesmo período. */
export function assertComparable(a: PublicSpendingRecord, b: PublicSpendingRecord): void {
  if (a.category !== b.category) {
    throw new Error(`Comparação inválida: categorias diferentes (${a.category} × ${b.category}).`);
  }
  if (a.period !== b.period) {
    throw new Error(`Comparação inválida: períodos diferentes (${a.period} × ${b.period}).`);
  }
  if (a.isStructure !== b.isStructure) {
    throw new Error("Comparação inválida: estrutura do órgão não se compara com gasto pessoal.");
  }
}

/**
 * Custo por habitante só com população do mesmo ano do período do registro.
 * Retorna centavos por habitante (pode ser fracionário; arredondar é da exibição).
 */
export function perCapitaCents(
  record: PublicSpendingRecord,
  population: number,
  populationYear: number,
): number {
  const recordYear = Number(record.period.slice(0, 4));
  if (populationYear !== recordYear) {
    throw new Error(
      `Per capita inválido: população de ${populationYear} para gasto de ${record.period}. Use o ano compatível.`,
    );
  }
  if (!Number.isFinite(population) || population <= 0) {
    throw new Error("Per capita inválido: população deve ser positiva.");
  }
  return record.amountCents / population;
}

/* ---------------- CPGF ---------------- */

export interface CpgfRow {
  orgaoSuperiorCodigo: string;
  orgaoSuperiorNome: string;
  orgaoNome: string;
  unidadeGestoraNome: string;
  anoExtrato: string;
  mesExtrato: string;
  portadorNome: string;
  favorecidoNome: string;
  transacao: string;
  valorCents: number | null;
  /** Linha protegida por sigilo: portador/favorecido vêm como "Sigiloso". */
  sealed: boolean;
}

export function parseCpgfCsv(text: string): CpgfRow[] {
  return parseSemicolonCsv(text).map((r) => {
    const portadorNome = r["NOME PORTADOR"] ?? "";
    const transacao = r["TRANSAÇÃO"] ?? "";
    return {
      orgaoSuperiorCodigo: r["CÓDIGO ÓRGÃO SUPERIOR"] ?? "",
      orgaoSuperiorNome: r["NOME ÓRGÃO SUPERIOR"] ?? "",
      orgaoNome: r["NOME ÓRGÃO"] ?? "",
      unidadeGestoraNome: r["NOME UNIDADE GESTORA"] ?? "",
      anoExtrato: r["ANO EXTRATO"] ?? "",
      mesExtrato: (r["MÊS EXTRATO"] ?? "").padStart(2, "0"),
      portadorNome,
      favorecidoNome: r["NOME FAVORECIDO"] ?? "",
      transacao,
      valorCents: parsePtBrMoneyToCents(r["VALOR TRANSAÇÃO"]),
      sealed:
        normalizePersonName(portadorNome) === "SIGILOSO" ||
        /sigilo/i.test(transacao),
    };
  });
}

export interface SpendingSubjectEntry {
  subjectType: "person" | "organization";
  subjectName: string;
  record: PublicSpendingRecord;
}

export interface CpgfAggregation {
  /** Um registro por portador identificado (categoria cartão corporativo). */
  byHolder: SpendingSubjectEntry[];
  /** Um registro de estrutura por órgão superior, só com linhas identificadas. */
  byOrganization: SpendingSubjectEntry[];
  /** Sigilo por órgão superior: lacuna com o agregado que a própria fonte publica. */
  gaps: { subjectName: string; gap: PublicSpendingGap }[];
  totalRows: number;
  sealedRows: number;
}

export function aggregateCpgf(
  rows: readonly CpgfRow[],
  opts: { period: string; sourceUrl: string; collectedAt: string },
): CpgfAggregation {
  if (!isOfficialSourceUrl(opts.sourceUrl)) {
    throw new Error(`Fonte CPGF rejeitada (não é oficial https): ${opts.sourceUrl}`);
  }
  const holderMap = new Map<string, { name: string; orgao: string; cents: number; count: number }>();
  const orgMap = new Map<string, { name: string; cents: number; count: number }>();
  const sealedMap = new Map<string, { name: string; cents: number; count: number }>();
  let sealedRows = 0;

  for (const row of rows) {
    if (row.valorCents == null) continue;
    if (row.sealed) {
      sealedRows++;
      const key = row.orgaoSuperiorCodigo || row.orgaoSuperiorNome;
      const entry = sealedMap.get(key) ?? { name: row.orgaoSuperiorNome, cents: 0, count: 0 };
      entry.cents += row.valorCents;
      entry.count++;
      sealedMap.set(key, entry);
      continue;
    }
    const holderKey = `${normalizePersonName(row.portadorNome)}|${row.orgaoSuperiorCodigo}`;
    const holder = holderMap.get(holderKey) ?? {
      name: row.portadorNome,
      orgao: row.orgaoSuperiorNome,
      cents: 0,
      count: 0,
    };
    holder.cents += row.valorCents;
    holder.count++;
    holderMap.set(holderKey, holder);

    const orgKey = row.orgaoSuperiorCodigo || row.orgaoSuperiorNome;
    const org = orgMap.get(orgKey) ?? { name: row.orgaoSuperiorNome, cents: 0, count: 0 };
    org.cents += row.valorCents;
    org.count++;
    orgMap.set(orgKey, org);
  }

  const byHolder: SpendingSubjectEntry[] = [...holderMap.values()].map((h) => ({
    subjectType: "person",
    subjectName: h.name,
    record: assertValidRecord({
      category: "cartao_corporativo",
      isStructure: false,
      amountCents: h.cents,
      period: opts.period,
      payerOrganization: h.orgao,
      description: `Transações do cartão corporativo (CPGF) com portador identificado como ${h.name}, extrato ${opts.period}.`,
      sourceName: CPGF_SOURCE_NAME,
      sourceUrl: opts.sourceUrl,
      collectedAt: opts.collectedAt,
      limitation:
        "Soma apenas das linhas com portador identificado neste extrato. Linhas sob sigilo não são atribuídas a nenhuma pessoa.",
      recordCount: h.count,
    }),
  }));

  const byOrganization: SpendingSubjectEntry[] = [...orgMap.values()].map((o) => ({
    subjectType: "organization",
    subjectName: o.name,
    record: assertValidRecord({
      category: "estrutura_gabinete",
      isStructure: true,
      amountCents: o.cents,
      period: opts.period,
      payerOrganization: o.name,
      description: `Cartão corporativo (CPGF) do órgão, linhas com portador identificado, extrato ${opts.period}. Custo da estrutura, não de uma pessoa.`,
      sourceName: CPGF_SOURCE_NAME,
      sourceUrl: opts.sourceUrl,
      collectedAt: opts.collectedAt,
      limitation:
        "Não inclui as linhas sob sigilo (ver lacuna de sigilo do mesmo período) e não é gasto pessoal de nenhum agente.",
      recordCount: o.count,
    }),
  }));

  const gaps = [...sealedMap.values()].map((s) => ({
    subjectName: s.name,
    gap: {
    category: "cartao_corporativo" as const,
    reason: "sigilo" as const,
    description:
      `No extrato ${opts.period}, ${s.count} linhas do CPGF de ${s.name} estão protegidas por sigilo ` +
      `(portador e favorecido publicados como "Sigiloso"). O agregado é o que a própria fonte publica; ` +
      `não é atribuível a nenhuma pessoa.`,
    sourceName: CPGF_SOURCE_NAME,
    sourceUrl: opts.sourceUrl,
    sealedAmountCents: s.cents,
    sealedRecordCount: s.count,
    period: opts.period,
    },
  }));

  return { byHolder, byOrganization, gaps, totalRows: rows.length, sealedRows };
}

/* ---------------- Viagens (SCDP) ---------------- */

export interface ViagemRow {
  orgaoSuperiorCodigo: string;
  orgaoSuperiorNome: string;
  viajanteNome: string;
  cargo: string;
  situacao: string;
  dataInicio: string;
  diariasCents: number;
  passagensCents: number;
  devolucaoCents: number;
  outrosGastosCents: number;
}

export function parseViagensCsv(text: string): ViagemRow[] {
  return parseSemicolonCsv(text).map(viagemRowFromRecord);
}

export function viagemRowFromRecord(r: Record<string, string>): ViagemRow {
  return {
    orgaoSuperiorCodigo: r["Código do órgão superior"] ?? "",
    orgaoSuperiorNome: r["Nome do órgão superior"] ?? "",
    viajanteNome: r["Nome"] ?? "",
    cargo: r["Cargo"] ?? "",
    situacao: r["Situação"] ?? "",
    dataInicio: r["Período - Data de início"] ?? "",
    diariasCents: parsePtBrMoneyToCents(r["Valor diárias"]) ?? 0,
    passagensCents: parsePtBrMoneyToCents(r["Valor passagens"]) ?? 0,
    devolucaoCents: parsePtBrMoneyToCents(r["Valor devolução"]) ?? 0,
    outrosGastosCents: parsePtBrMoneyToCents(r["Valor outros gastos"]) ?? 0,
  };
}

/** Líquido da viagem na fonte: diárias + passagens + outros gastos − devolução. */
export function viagemNetCents(row: ViagemRow): number {
  return row.diariasCents + row.passagensCents + row.outrosGastosCents - row.devolucaoCents;
}

export interface ViagensAggregation {
  byTraveler: SpendingSubjectEntry[];
  byOrganization: SpendingSubjectEntry[];
  totalRows: number;
}

export function aggregateViagens(
  rows: readonly ViagemRow[],
  opts: { period: string; sourceUrl: string; collectedAt: string },
): ViagensAggregation {
  if (!isOfficialSourceUrl(opts.sourceUrl)) {
    throw new Error(`Fonte de viagens rejeitada (não é oficial https): ${opts.sourceUrl}`);
  }
  interface Acc {
    name: string;
    orgao: string;
    cents: number;
    diarias: number;
    passagens: number;
    outros: number;
    devolucao: number;
    count: number;
  }
  const travelerMap = new Map<string, Acc>();
  const orgMap = new Map<string, Acc>();
  const add = (map: Map<string, Acc>, key: string, name: string, orgao: string, row: ViagemRow) => {
    const entry =
      map.get(key) ??
      { name, orgao, cents: 0, diarias: 0, passagens: 0, outros: 0, devolucao: 0, count: 0 };
    entry.cents += viagemNetCents(row);
    entry.diarias += row.diariasCents;
    entry.passagens += row.passagensCents;
    entry.outros += row.outrosGastosCents;
    entry.devolucao += row.devolucaoCents;
    entry.count++;
    map.set(key, entry);
  };
  for (const row of rows) {
    if (!row.viajanteNome) continue;
    add(travelerMap, `${normalizePersonName(row.viajanteNome)}|${row.orgaoSuperiorCodigo}`, row.viajanteNome, row.orgaoSuperiorNome, row);
    add(orgMap, row.orgaoSuperiorCodigo || row.orgaoSuperiorNome, row.orgaoSuperiorNome, row.orgaoSuperiorNome, row);
  }
  const components = (a: Acc) =>
    `diárias, passagens e outros gastos menos devolução, conforme a fonte ` +
    `(componentes em centavos: diárias ${a.diarias}, passagens ${a.passagens}, outros ${a.outros}, devolução ${a.devolucao})`;

  const byTraveler: SpendingSubjectEntry[] = [...travelerMap.values()].map((a) => ({
    subjectType: "person",
    subjectName: a.name,
    record: assertValidRecord({
      category: "diarias_viagens",
      isStructure: false,
      amountCents: a.cents,
      period: opts.period,
      payerOrganization: a.orgao,
      description: `Viagens a serviço registradas no SCDP em ${opts.period} para ${a.name}: ${components(a)}.`,
      sourceName: VIAGENS_SOURCE_NAME,
      sourceUrl: opts.sourceUrl,
      collectedAt: opts.collectedAt,
      limitation:
        "Cobre apenas viagens registradas no SCDP neste ano. Deslocamentos custeados por outros meios (ex.: aeronaves oficiais, comitivas) não aparecem aqui.",
      recordCount: a.count,
    }),
  }));

  const byOrganization: SpendingSubjectEntry[] = [...orgMap.values()].map((a) => ({
    subjectType: "organization",
    subjectName: a.name,
    record: assertValidRecord({
      category: "eventos_viagens_orgao",
      isStructure: true,
      amountCents: a.cents,
      period: opts.period,
      payerOrganization: a.orgao,
      description: `Viagens a serviço (SCDP) custeadas pelo órgão em ${opts.period}: ${components(a)}. Custo da estrutura, não de uma pessoa.`,
      sourceName: VIAGENS_SOURCE_NAME,
      sourceUrl: opts.sourceUrl,
      collectedAt: opts.collectedAt,
      limitation: "Agregado do órgão inteiro no SCDP; não é gasto pessoal de nenhum agente.",
      recordCount: a.count,
    }),
  }));

  return { byTraveler, byOrganization, totalRows: rows.length };
}

/* ---------------- lacunas padrão honestas ---------------- */

const ALL_CATEGORIES: PublicSpendingCategory[] = [
  "remuneracao",
  "cota_parlamentar",
  "diarias_viagens",
  "cartao_corporativo",
  "estrutura_gabinete",
  "eventos_viagens_orgao",
];

/**
 * Lacunas exibidas quando ainda não há importação para a pessoa/categoria.
 * Nunca afirmam valor zero: ausência de importação ≠ ausência de gasto.
 */
export function defaultGapsForRole(
  officeTitle: string | null,
  coveredCategories: ReadonlySet<PublicSpendingCategory> = new Set(),
): PublicSpendingGap[] {
  const role = normalizePersonName(officeTitle ?? "");
  const isFirstLady = role.includes("PRIMEIRA DAMA") || role.includes("PRIMEIRO CAVALHEIRO");
  const isParliamentarian = /DEPUTAD|SENADOR|VEREADOR/.test(role);

  const gaps: PublicSpendingGap[] = [];
  for (const category of ALL_CATEGORIES) {
    if (coveredCategories.has(category)) continue;
    if (category === "remuneracao" && isFirstLady) {
      gaps.push({
        category,
        reason: "nao_aplicavel",
        description:
          "Não localizamos, em fonte primária oficial importada, remuneração pública associada a este papel, " +
          "que não é um cargo público eletivo ou comissionado da estrutura do Executivo. Tratamos como não " +
          "aplicável até uma fonte oficial confirmar o contrário; isto não afirma nenhum valor.",
        sourceName: null,
        sourceUrl: null,
        sealedAmountCents: null,
        sealedRecordCount: null,
        period: null,
      });
    } else if (category === "cota_parlamentar" && officeTitle && !isParliamentarian) {
      gaps.push({
        category,
        reason: "nao_aplicavel",
        description:
          "Cota parlamentar (CEAP/CEAPS ou equivalente) é instrumento de mandato legislativo; " +
          "não se aplica ao cargo registrado para esta pessoa.",
        sourceName: null,
        sourceUrl: null,
        sealedAmountCents: null,
        sealedRecordCount: null,
        period: null,
      });
    } else {
      gaps.push({
        category,
        reason: "aguardando_importacao",
        description:
          "Ainda não importamos esta categoria de fonte primária oficial para esta pessoa. " +
          "Ausência de dado aqui não significa gasto zero.",
        sourceName: null,
        sourceUrl: null,
        sealedAmountCents: null,
        sealedRecordCount: null,
        period: null,
      });
    }
  }
  return gaps;
}

export const PUBLIC_SPENDING_METHODOLOGY_NOTE =
  "Camada oficial: cada número vem de fonte primária oficial (link em cada registro) e as categorias " +
  "nunca são somadas entre si — remuneração, cota, diárias, cartão corporativo e estrutura do órgão são " +
  "coisas diferentes. Custo de estrutura não é gasto pessoal. Linhas sob sigilo aparecem como lacuna com " +
  "o agregado que a própria fonte publica, sem atribuição a pessoa. Camada de imprensa: alegações " +
  "noticiadas, rotuladas como não oficiais, nunca somadas aos números oficiais nem entre matérias.";

/* ---------------- camada de imprensa (mapeamento mínimo local) ----------------
 * A frente de imprensa (server/press/pressLayer.ts) ainda não existia quando este
 * módulo foi criado; este mapeamento mínimo converte politician_news em
 * PressLayerItem sem extrair valor alegado (allegedAmountCents sempre null:
 * não inventamos número a partir de título). Quando o módulo de imprensa
 * existir, a rota deve preferi-lo e este mapeamento vira fallback. */

export interface PoliticianNewsRow {
  title: string;
  url: string;
  publisher: string | null;
  published_at: string | Date | null;
}

export function mapNewsToPressLayer(rows: readonly PoliticianNewsRow[]): PressLayerItem[] {
  const byTitle = new Map<string, PressLayerItem>();
  for (const row of rows) {
    if (!row.title || !row.url) continue;
    const originKey = normalizePersonName(row.title).toLowerCase();
    const existing = byTitle.get(originKey);
    if (existing) {
      existing.republicationCount++;
      continue;
    }
    byTitle.set(originKey, {
      title: row.title,
      summary: null,
      publisher: row.publisher?.trim() || "Veículo não identificado na coleta",
      url: row.url,
      publishedAt:
        row.published_at instanceof Date
          ? row.published_at.toISOString()
          : row.published_at,
      claimType: "outro",
      allegedAmountCents: null,
      allegedPeriod: null,
      allegedCoverage: null,
      proceduralStatus: null,
      responseNote: null,
      originKey,
      republicationCount: 0,
      divergenceNote: null,
    });
  }
  return [...byTitle.values()];
}
