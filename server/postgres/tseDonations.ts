import { createHash } from "node:crypto";
import { parse } from "csv-parse";
import { Transform, type Readable } from "node:stream";

/**
 * Tipo do doador derivado do documento declarado ao TSE
 * (NR_CPF_CNPJ_DOADOR): 11 dígitos = pessoa física, 14 = pessoa jurídica.
 * Documento ausente ou em formato não reconhecível vira "naoIdentificado" —
 * nunca é adivinhado. Relevante desde a EC 143/2026, que retomou a
 * permissão de financiamento por pessoas jurídicas (regulamentação por
 * lei específica ainda pendente): o desenho separa empresa de pessoa
 * física na origem, sem inventar dado.
 */
export type DonationDonorKind = "pessoaFisica" | "pessoaJuridica" | "naoIdentificado";

export function donorKindFromDocument(documento: string | null | undefined): DonationDonorKind {
  const digits = (documento ?? "").replace(/\D/g, "");
  if (digits.length === 11) return "pessoaFisica";
  if (digits.length === 14) return "pessoaJuridica";
  return "naoIdentificado";
}

export type DonationSummary = {
  electionYear: number;
  totalCents: number;
  receiptCount: number;
  receiptDocumentCount: number;
  donorCount: number;
  sourceGeneratedAt: string | null;
  missingDonorNameCount: number;
  missingReceiptIdCount: number;
  /** Só quando a edição do arquivo traz DS_NATUREZA_RECEITA; ausente = não coletado, nunca zero. */
  byNature?: Array<{ nature: string; totalCents: number; receiptCount: number }>;
  /** Só quando DT_RECEITA vem em formato reconhecível (dd/mm/aaaa ou aaaa-mm-dd). */
  firstReceiptDate?: string;
  lastReceiptDate?: string;
  sumarioTop10: Array<{ donor: string; amount: number; donorKind?: DonationDonorKind }>;
  /** Totais por tipo de doador, só quando há documento reconhecível. Ausente = não coletado. */
  byDonorKind?: Array<{ kind: DonationDonorKind; totalCents: number; receiptCount: number }>;
};
type Accumulator = {
  total: number;
  receipts: Set<string>;
  records: number;
  missingNames: number;
  missingReceipts: number;
  donors: Map<string, { name: string; cents: number; kind: DonationDonorKind }>;
  donorKinds: Map<DonationDonorKind, { totalCents: number; receiptCount: number }>;
  generated: string | null;
  natures: Map<string, { totalCents: number; receiptCount: number }>;
  firstDate: string | null;
  lastDate: string | null;
};

export function parseTseReceiptDate(value: string | undefined): string | null {
  const raw = usable(value);
  if (!raw) return null;
  // Formatos conferidos: dd/mm/aaaa (moderno), d/m/aaaa (2008),
  // dd/mm/aa (2012), dd/mm/aaaaHH:mm:ss (2014/2016), aaaa-mm-dd.
  const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:\d{2}:\d{2}:\d{2})?$/);
  const iso = br
    ? `${br[3].length === 2 ? `20${br[3]}` : br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`
    : /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  if (!iso) return null;
  const date = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

export function moneyToCents(value: string) {
  const normalized = value.trim();
  if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(normalized)) throw new Error("Valor monetário TSE inválido");
  const cents = Number(normalized.replace(/[.,]/g, ""));
  if (!Number.isSafeInteger(cents)) throw new Error("Valor monetário acima do limite seguro");
  return cents;
}
/**
 * Valor de receita nos layouts legados (2008–2016): inteiro em reais
 * ("5000") ou decimal com vírgula. Layout moderno usa moneyToCents
 * estrito; aqui só aceitamos formas conferidas nos arquivos oficiais.
 */
export function legacyMoneyToCents(value: string) {
  const normalized = value.trim();
  // Legado também traz 1 casa decimal ("741,6") e sem parte inteira (",04").
  const decimal = normalized.match(/^(-?)(\d{1,3}(?:\.\d{3})*|\d*),(\d{1,2})$/);
  if (decimal) {
    const reais = decimal[2] ? Number(decimal[2].replace(/\./g, "")) : 0;
    const cents = (reais * 100 + Number(decimal[3].padEnd(2, "0"))) * (decimal[1] === "-" ? -1 : 1);
    if (!Number.isSafeInteger(cents)) throw new Error("Valor monetário acima do limite seguro");
    return cents;
  }
  if (normalized.includes(",")) return moneyToCents(normalized);
  if (/^-?\d+$/.test(normalized)) {
    const cents = Number(normalized) * 100;
    if (!Number.isSafeInteger(cents)) throw new Error("Valor monetário acima do limite seguro");
    return cents;
  }
  if (/^-?\d+\.\d{2}$/.test(normalized)) return moneyToCents(normalized.replace(".", ","));
  throw new Error("Valor monetário TSE inválido");
}

function sum(a: number, b: number) {
  const result = a + b;
  if (!Number.isSafeInteger(result)) throw new Error("Total acima do limite seguro");
  return result;
}
const usable = (value: string | undefined) => value?.trim() && !["#NULO", "#NULO#", "#NE", "#NE#", "-1", "-3"].includes(value.trim()) ? value.trim() : null;

const DONATION_COLUMNS: Record<string, string[]> = {
  candidateId: ["SQ_CANDIDATO", "SEQUENCIAL_CANDIDATO", "Sequencial Candidato"],
  amount: ["VR_RECEITA", "Valor receita"],
  donorName: ["NM_DOADOR", "Nome do doador"],
  donorNameRfb: ["NM_DOADOR_RFB", "Nome do doador (Receita Federal)"],
  donorDoc: ["NR_CPF_CNPJ_DOADOR", "CD_CPF_CNPJ_DOADOR", "CPF/CNPJ do doador"],
  receiptId: ["SQ_RECEITA", "Numero Recibo Eleitoral", "Número Recibo Eleitoral"],
  date: ["DT_RECEITA", "Data da receita"],
  nature: ["DS_NATUREZA_RECEITA", "Tipo receita", "DS_TITULO"],
  generated: ["DT_GERACAO", "Data e hora"],
};

export async function aggregateDonationStreams(
  streams: AsyncIterable<Readable>,
  year: number,
  targets: Set<string> | null,
  options: { maxRows?: number } = {},
) {
  const candidates = new Map<string, Accumulator>();
  const distinctInFile = new Set<string>();
  let rowsRead = 0;
  let rowsMatched = 0;
  let duplicates = 0;
  let truncated = false;
  for await (const input of streams) {
    let bytes = 0;
    const limit = new Transform({ transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > 6 * 1024 ** 3 ? new Error("CSV acima do limite de 6 GB") : null, chunk);
    } });
    const parser = parse({
      encoding: "latin1", delimiter: ";", bom: true, skip_empty_lines: true, trim: true, max_record_size: 1024 * 1024,
      columns(header: string[]) {
        const trimmed = header.map((name) => name.trim());
        for (const field of ["candidateId", "amount", "donorName"]) {
          if (!DONATION_COLUMNS[field].some((name) => trimmed.includes(name))) {
            throw new Error(`Coluna obrigatória ausente: ${DONATION_COLUMNS[field][0]}`);
          }
        }
        if (new Set(trimmed).size !== trimmed.length) throw new Error("Cabeçalho com colunas duplicadas");
        return trimmed;
      },
    });
    const pick = (row: Record<string, string>, field: string) => {
      for (const name of DONATION_COLUMNS[field]) if (row[name] !== undefined) return row[name];
      return undefined;
    };
    input.on("error", (error) => parser.destroy(error));
    limit.on("error", (error) => parser.destroy(error));
    input.pipe(limit).pipe(parser);
    try {
      for await (const row of parser as AsyncIterable<Record<string, string>>) {
        if (options.maxRows && rowsRead >= options.maxRows) { truncated = true; break; }
        rowsRead++;
        if (rowsRead % 500000 === 0) console.log(`[TSE] ${rowsRead.toLocaleString("pt-BR")} itens de receita lidos`);
        if (row.AA_ELEICAO !== undefined && row.AA_ELEICAO !== String(year)) throw new Error("Ano do CSV difere do ano solicitado");
        const descYear = row["Desc. Eleição"]?.match(/\b(19|20)\d{2}\b/)?.[0];
        if (descYear && descYear !== String(year)) throw new Error("Ano do CSV difere do ano solicitado");
        const id = pick(row, "candidateId")?.trim() ?? "";
        if (id) distinctInFile.add(id);
        if (targets && !targets.has(id)) continue;
        rowsMatched++;
        const receiptId = usable(pick(row, "receiptId"));
        const cents = legacyMoneyToCents(pick(row, "amount") ?? "");
        const originalName = usable(pick(row, "donorNameRfb")) || usable(pick(row, "donorName"));
        const name = originalName || "Doador não informado pelo TSE";
        const donorDoc = usable(pick(row, "donorDoc"));
        const identity = donorDoc || (originalName ? `nome:${originalName}` : `não-identificado:${id}:${rowsRead}`);
        const donorRef = createHash("sha256").update(`${year}:${identity}`).digest("hex");
        const state = candidates.get(id) ?? { total: 0, receipts: new Set(), records: 0, missingNames: 0, missingReceipts: 0, donors: new Map(), donorKinds: new Map(), generated: usable(pick(row, "generated")), natures: new Map(), firstDate: null, lastDate: null };
        // Estimated contributions can have multiple item rows for the same receipt.
        // Select disjoint ZIP partitions, but preserve every official receipt item.
        if (receiptId) {
          if (state.receipts.has(receiptId)) duplicates++;
          state.receipts.add(receiptId);
        } else state.missingReceipts++;
        if (!originalName) state.missingNames++;
        state.records++;
        const nature = usable(pick(row, "nature"));
        if (nature) {
          const bucket = state.natures.get(nature) ?? { totalCents: 0, receiptCount: 0 };
          bucket.totalCents = sum(bucket.totalCents, cents);
          bucket.receiptCount++;
          state.natures.set(nature, bucket);
        }
        const receiptDate = parseTseReceiptDate(pick(row, "date"));
        if (receiptDate) {
          if (!state.firstDate || receiptDate < state.firstDate) state.firstDate = receiptDate;
          if (!state.lastDate || receiptDate > state.lastDate) state.lastDate = receiptDate;
        }
        const kind = donorKindFromDocument(donorDoc);
        const kindBucket = state.donorKinds.get(kind) ?? { totalCents: 0, receiptCount: 0 };
        kindBucket.totalCents = sum(kindBucket.totalCents, cents);
        kindBucket.receiptCount++;
        state.donorKinds.set(kind, kindBucket);
        const donor = state.donors.get(donorRef) ?? { name, cents: 0, kind };
        donor.cents = sum(donor.cents, cents);
        state.donors.set(donorRef, donor);
        state.total = sum(state.total, cents);
        candidates.set(id, state);
      }
    } finally {
      parser.destroy();
      limit.destroy();
      input.destroy();
    }
    if (truncated) break;
  }
  if (!rowsRead) throw new Error("Nenhuma receita lida; dados anteriores preservados");
  const summaries = new Map<string, DonationSummary>();
  for (const [id, state] of candidates) {
    summaries.set(id, {
      electionYear: year, totalCents: state.total, receiptCount: state.records, receiptDocumentCount: state.receipts.size,
      donorCount: state.donors.size, sourceGeneratedAt: state.generated,
      missingDonorNameCount: state.missingNames, missingReceiptIdCount: state.missingReceipts,
      ...(state.natures.size ? { byNature: [...state.natures].map(([nature, bucket]) => ({ nature, ...bucket })).sort((a, b) => b.totalCents - a.totalCents || a.nature.localeCompare(b.nature)) } : {}),
      ...(state.firstDate ? { firstReceiptDate: state.firstDate, lastReceiptDate: state.lastDate ?? state.firstDate } : {}),
      sumarioTop10: [...state.donors].sort((a, b) => b[1].cents - a[1].cents || a[0].localeCompare(b[0])).slice(0, 10)
        .map(([, donor]) => ({ donor: donor.name, amount: donor.cents / 100, donorKind: donor.kind })),
      ...(state.donorKinds.size ? { byDonorKind: [...state.donorKinds].map(([kind, bucket]) => ({ kind, ...bucket })).sort((a, b) => b.totalCents - a.totalCents) } : {}),
    });
  }
  const coverage = {
    rowsRead,
    rowsMatched,
    rowsUnmatched: rowsRead - rowsMatched,
    distinctCandidatesInFile: distinctInFile.size,
    distinctCandidatesMatched: candidates.size,
    truncated,
  };
  return { summaries, rowsRead, duplicates, coverage };
}

/**
 * Seleção das partições de receitas de candidatos, sem somar nacional com
 * estadual nem comitê/partido/doador originário. Padrões conferidos no
 * diretório oficial de cada ZIP (2026-12-12):
 * - 2018+: receitas_candidatos_<ano>_BRASIL.csv ou conjunto <UF>.csv;
 * - 2016: receitas_candidatos_prestacao_contas_final_2016_brasil.txt;
 * - 2014/2012: receitas_candidatos_<ano>_brasil.txt;
 * - 2010: candidato/<UF>/ReceitasCandidatos.txt (sem nacional);
 * - 2008: prestacao_contas_2008/receitas_candidatos_2008_brasil.csv.
 * Conjunto estadual incompleto é erro (snapshot parcial não é cobertura).
 */
export function selectReceiptFiles<T extends { path: string }>(files: T[], year: number) {
  const nationalPatterns = [
    `receitas_candidatos_${year}_BRASIL.csv`,
    `receitas_candidatos_${year}_brasil.txt`,
    `receitas_candidatos_prestacao_contas_final_${year}_brasil.txt`,
    `prestacao_contas_${year}/receitas_candidatos_${year}_brasil.csv`,
  ];
  for (const pattern of nationalPatterns) {
    const national = files.filter((file) => file.path === pattern);
    if (national.length > 1) throw new Error("Partição nacional duplicada");
    if (national.length === 1) return national;
  }
  const states = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");
  const expected = year % 4 === 0 ? states.filter((state) => state !== "DF") : [...states, "BR"];
  const candidatesFor = (state: string) => [
    `receitas_candidatos_${year}_${state}.csv`,
    `receitas_candidatos_${year}_${state}.txt`,
    `receitas_candidatos_prestacao_contas_final_${year}_${state}.txt`,
    `candidato/${state}/ReceitasCandidatos.txt`,
  ];
  const selected: T[] = [];
  for (const state of expected) {
    const found = candidatesFor(state)
      .map((path) => files.filter((file) => file.path === path))
      .find((matches) => matches.length > 0);
    if (!found || found.length !== 1) {
      throw new Error("Conjunto estadual incompleto; snapshot anterior preservado");
    }
    selected.push(found[0]);
  }
  return selected.sort((a, b) => a.path.localeCompare(b.path));
}
