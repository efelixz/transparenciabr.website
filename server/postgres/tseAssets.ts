import { parse } from "csv-parse";
import { Transform, type Readable } from "node:stream";
import { moneyToCents } from "./tseDonations";

/**
 * Agregação dos bens declarados ao TSE (bem_candidato_<ano>.csv).
 *
 * Antes o importador guardava só o total por candidato e descartava tipo,
 * descrição e quantidade de itens — a ficha mostrava um número sem contexto.
 * Aqui preservamos, por candidato e eleição: total em centavos, nº de itens,
 * soma por tipo de bem e os maiores itens declarados (tipo + descrição +
 * valor, como declarados). Colunas de detalhe são opcionais: se a edição do
 * arquivo não as trouxer, o resumo sai sem elas em vez de inventar valor.
 * Descrição de bem é texto declarado pelo candidato; pode conter endereço ou
 * placa digitados por ele — por isso guardamos só os maiores itens e a UI
 * deve rotular como "descrição declarada ao TSE".
 */
export type AssetSummary = {
  electionYear: number;
  totalCents: number;
  itemCount: number;
  missingTypeCount: number;
  missingDescriptionCount: number;
  sourceGeneratedAt: string | null;
  byType: Array<{ type: string; itemCount: number; totalCents: number }>;
  topItems: Array<{ type: string | null; description: string | null; amountCents: number }>;
};

type Accumulator = {
  total: number;
  items: number;
  missingType: number;
  missingDescription: number;
  generated: string | null;
  types: Map<string, { itemCount: number; totalCents: number }>;
  top: AssetSummary["topItems"];
};

const TOP_ITEMS = 10;
const usable = (value: string | undefined) =>
  value?.trim() && !["#NULO", "#NULO#", "#NE", "#NE#", "-1", "-3", "-4"].includes(value.trim()) ? value.trim() : null;

function sum(a: number, b: number) {
  const result = a + b;
  if (!Number.isSafeInteger(result)) throw new Error("Total de bens acima do limite seguro");
  return result;
}

export interface AggregateCoverage {
  rowsRead: number;
  rowsMatched: number;
  rowsUnmatched: number;
  distinctCandidatesInFile: number;
  distinctCandidatesMatched: number;
  /** Amostra cortada por maxRows: cobertura parcial, nunca snapshot. */
  truncated: boolean;
}

export async function aggregateAssetStreams(
  streams: AsyncIterable<Readable>,
  year: number,
  targets: Set<string> | null,
  options: { maxRows?: number } = {},
) {
  const candidates = new Map<string, Accumulator>();
  const distinctInFile = new Set<string>();
  let rowsRead = 0;
  let rowsMatched = 0;
  let truncated = false;
  for await (const input of streams) {
    let bytes = 0;
    const limit = new Transform({
      transform(chunk, _encoding, callback) {
        bytes += chunk.length;
        callback(bytes > 6 * 1024 ** 3 ? new Error("CSV acima do limite de 6 GB") : null, chunk);
      },
    });
    const parser = parse({
      encoding: "latin1",
      delimiter: ";",
      bom: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 1024 * 1024,
      columns(header: string[]) {
        for (const name of ["SQ_CANDIDATO", "VR_BEM_CANDIDATO"]) {
          if (!header.includes(name)) throw new Error(`Coluna obrigatória ausente: ${name}`);
        }
        if (new Set(header).size !== header.length) throw new Error("Cabeçalho com colunas duplicadas");
        return header;
      },
    });
    input.on("error", (error) => parser.destroy(error));
    limit.on("error", (error) => parser.destroy(error));
    input.pipe(limit).pipe(parser);
    try {
      for await (const row of parser as AsyncIterable<Record<string, string>>) {
        if (options.maxRows && rowsRead >= options.maxRows) { truncated = true; break; }
        rowsRead++;
        if (rowsRead % 500000 === 0) console.log(`[TSE] ${rowsRead.toLocaleString("pt-BR")} itens de bens lidos`);
        const declaredYear = usable(row.ANO_ELEICAO);
        if (declaredYear && declaredYear !== String(year)) {
          throw new Error("Ano do CSV de bens difere do ano solicitado");
        }
        const id = row.SQ_CANDIDATO;
        if (id) distinctInFile.add(id);
        if (targets && !targets.has(id)) continue;
        rowsMatched++;
        const cents = moneyToCents(row.VR_BEM_CANDIDATO);
        const type = usable(row.DS_TIPO_BEM_CANDIDATO);
        const description = usable(row.DS_BEM_CANDIDATO);
        const state: Accumulator =
          candidates.get(id) ??
          { total: 0, items: 0, missingType: 0, missingDescription: 0, generated: usable(row.DT_GERACAO), types: new Map(), top: [] };
        state.total = sum(state.total, cents);
        state.items++;
        if (!type) state.missingType++;
        else {
          const bucket = state.types.get(type) ?? { itemCount: 0, totalCents: 0 };
          bucket.itemCount++;
          bucket.totalCents = sum(bucket.totalCents, cents);
          state.types.set(type, bucket);
        }
        if (!description) state.missingDescription++;
        state.top.push({ type, description: description?.slice(0, 240) ?? null, amountCents: cents });
        state.top.sort((a, b) => b.amountCents - a.amountCents);
        if (state.top.length > TOP_ITEMS) state.top.length = TOP_ITEMS;
        candidates.set(id, state);
      }
    } finally {
      parser.destroy();
      limit.destroy();
      input.destroy();
    }
    if (truncated) break;
  }
  if (!rowsRead) throw new Error("Nenhum bem lido; dados anteriores preservados");
  const coverage: AggregateCoverage = {
    rowsRead,
    rowsMatched,
    rowsUnmatched: rowsRead - rowsMatched,
    distinctCandidatesInFile: distinctInFile.size,
    distinctCandidatesMatched: candidates.size,
    truncated,
  };
  const summaries = new Map<string, AssetSummary>();
  for (const [id, state] of candidates) {
    summaries.set(id, {
      electionYear: year,
      totalCents: state.total,
      itemCount: state.items,
      missingTypeCount: state.missingType,
      missingDescriptionCount: state.missingDescription,
      sourceGeneratedAt: state.generated,
      byType: [...state.types]
        .map(([type, bucket]) => ({ type, ...bucket }))
        .sort((a, b) => b.totalCents - a.totalCents || a.type.localeCompare(b.type)),
      topItems: state.top,
    });
  }
  return { summaries, rowsRead, coverage };
}

/**
 * Prefere o arquivo nacional (…_BRASIL.csv, presente em 2008–2022 no
 * diretório oficial); partições estaduais nunca são somadas a ele. Sem o
 * nacional, aceita o conjunto estadual completo da eleição (municipal:
 * 26 UFs sem DF; geral: 27 UFs + BR) — conjunto incompleto é erro, para
 * não gravar snapshot parcial fingindo cobertura nacional.
 */
export function selectAssetFiles<T extends { path: string }>(files: T[], year: number) {
  const national = files.filter((file) => file.path === `bem_candidato_${year}_BRASIL.csv`);
  if (national.length > 1) throw new Error("Partição nacional de bens duplicada");
  if (national.length === 1) return national;
  const states = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");
  const expected = year % 4 === 0 ? states.filter((state) => state !== "DF") : [...states, "BR"];
  const stateFiles = files.filter((file) =>
    new RegExp(`^bem_candidato_${year}_[A-Z]{2}\\.csv$`).test(file.path),
  );
  if (
    stateFiles.length !== expected.length ||
    expected.some((state) => !stateFiles.some((file) => file.path === `bem_candidato_${year}_${state}.csv`))
  ) {
    throw new Error("Arquivo nacional de bens ausente e conjunto estadual incompleto no ZIP; snapshot anterior preservado");
  }
  return stateFiles.sort((a, b) => a.path.localeCompare(b.path));
}
