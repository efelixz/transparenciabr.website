import { createHash } from "node:crypto";
import { parse } from "csv-parse";
import { pipeline } from "node:stream/promises";
import { Transform, type Readable } from "node:stream";

export type DonationSummary = {
  electionYear: number;
  totalCents: number;
  receiptCount: number;
  receiptDocumentCount: number;
  donorCount: number;
  sourceGeneratedAt: string | null;
  missingDonorNameCount: number;
  missingReceiptIdCount: number;
  sumarioTop10: Array<{ donor: string; amount: number }>;
};
type Accumulator = {
  total: number;
  receipts: Set<string>;
  records: number;
  missingNames: number;
  missingReceipts: number;
  donors: Map<string, { name: string; cents: number }>;
  generated: string | null;
};

export function moneyToCents(value: string) {
  const normalized = value.trim();
  if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(normalized)) throw new Error("Valor monetário TSE inválido");
  const cents = Number(normalized.replace(/[.,]/g, ""));
  if (!Number.isSafeInteger(cents)) throw new Error("Valor monetário acima do limite seguro");
  return cents;
}
function sum(a: number, b: number) {
  const result = a + b;
  if (!Number.isSafeInteger(result)) throw new Error("Total acima do limite seguro");
  return result;
}
const usable = (value: string | undefined) => value?.trim() && !["#NULO", "#NE", "-1", "-3"].includes(value.trim()) ? value.trim() : null;

export async function aggregateDonationStreams(streams: AsyncIterable<Readable>, year: number, targets: Set<string>) {
  const candidates = new Map<string, Accumulator>();
  let rowsRead = 0;
  let duplicates = 0;
  for await (const input of streams) {
    let bytes = 0;
    const limit = new Transform({ transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > 6 * 1024 ** 3 ? new Error("CSV acima do limite de 6 GB") : null, chunk);
    } });
    const parser = parse({
      encoding: "latin1", delimiter: ";", bom: true, skip_empty_lines: true, max_record_size: 1024 * 1024,
      columns(header: string[]) {
        for (const name of ["AA_ELEICAO", "SQ_CANDIDATO", "SQ_RECEITA", "NM_DOADOR", "VR_RECEITA"]) {
          if (!header.includes(name)) throw new Error(`Coluna obrigatória ausente: ${name}`);
        }
        if (new Set(header).size !== header.length) throw new Error("Cabeçalho com colunas duplicadas");
        return header;
      },
    });
    await pipeline(input, limit, parser, async (records) => {
      for await (const row of records as AsyncIterable<Record<string, string>>) {
        rowsRead++;
        if (rowsRead % 500000 === 0) console.log(`[TSE] ${rowsRead.toLocaleString("pt-BR")} itens de receita lidos`);
        if (row.AA_ELEICAO !== String(year)) throw new Error("Ano do CSV difere do ano solicitado");
        const id = row.SQ_CANDIDATO;
        if (!targets.has(id)) continue;
        const receiptId = usable(row.SQ_RECEITA);
        const cents = moneyToCents(row.VR_RECEITA);
        const originalName = usable(row.NM_DOADOR_RFB) || usable(row.NM_DOADOR);
        const name = originalName || "Doador não informado pelo TSE";
        const identity = usable(row.NR_CPF_CNPJ_DOADOR) || (originalName ? `nome:${originalName}` : `não-identificado:${id}:${rowsRead}`);
        const donorRef = createHash("sha256").update(`${year}:${identity}`).digest("hex");
        const state = candidates.get(id) ?? { total: 0, receipts: new Set(), records: 0, missingNames: 0, missingReceipts: 0, donors: new Map(), generated: usable(row.DT_GERACAO) };
        // Estimated contributions can have multiple item rows for the same receipt.
        // Select disjoint ZIP partitions, but preserve every official receipt item.
        if (receiptId) {
          if (state.receipts.has(receiptId)) duplicates++;
          state.receipts.add(receiptId);
        } else state.missingReceipts++;
        if (!originalName) state.missingNames++;
        state.records++;
        const donor = state.donors.get(donorRef) ?? { name, cents: 0 };
        donor.cents = sum(donor.cents, cents);
        state.donors.set(donorRef, donor);
        state.total = sum(state.total, cents);
        candidates.set(id, state);
      }
    });
  }
  if (!rowsRead) throw new Error("Nenhuma receita lida; dados anteriores preservados");
  const summaries = new Map<string, DonationSummary>();
  for (const [id, state] of candidates) {
    summaries.set(id, {
      electionYear: year, totalCents: state.total, receiptCount: state.records, receiptDocumentCount: state.receipts.size,
      donorCount: state.donors.size, sourceGeneratedAt: state.generated,
      missingDonorNameCount: state.missingNames, missingReceiptIdCount: state.missingReceipts,
      sumarioTop10: [...state.donors].sort((a, b) => b[1].cents - a[1].cents || a[0].localeCompare(b[0])).slice(0, 10)
        .map(([, donor]) => ({ donor: donor.name, amount: donor.cents / 100 })),
    });
  }
  return { summaries, rowsRead, duplicates };
}

export function selectReceiptFiles<T extends { path: string }>(files: T[], year: number) {
  const national = files.filter((file) => file.path === `receitas_candidatos_${year}_BRASIL.csv`);
  if (national.length > 1) throw new Error("Partição nacional duplicada");
  if (national.length) return national;
  const stateFiles = files.filter((file) => new RegExp(`^receitas_candidatos_${year}_[A-Z]{2}\\.csv$`).test(file.path));
  if (!stateFiles.length || new Set(stateFiles.map((file) => file.path)).size !== stateFiles.length) throw new Error("Partições de receitas ausentes ou duplicadas");
  const states = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");
  const expected = year % 4 === 0 ? states.filter((state) => state !== "DF") : [...states, "BR"];
  if (expected.some((state) => !stateFiles.some((file) => file.path === `receitas_candidatos_${year}_${state}.csv`)) || stateFiles.length !== expected.length) {
    throw new Error("Conjunto estadual incompleto; snapshot anterior preservado");
  }
  return stateFiles.sort((a, b) => a.path.localeCompare(b.path));
}
