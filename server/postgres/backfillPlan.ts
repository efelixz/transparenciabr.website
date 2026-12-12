import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Planejamento e retomada do backfill histórico (votos nominais + ficha TSE).
 *
 * Este módulo é puro (sem banco, sem rede): catálogo de fontes oficiais por
 * ano, parsing de CLI compartilhado pelos importadores, plano de janelas/anos
 * e o arquivo de estado que permite retomar sem refazer janela concluída.
 * A execução fica em backfillHistorico.ts e nos importadores existentes.
 *
 * Regras: nunca inventar dado; janela/ano inválido é erro explícito (não
 * vira "0 registros"); dry-run não grava nada; estado só marca concluído o
 * que terminou sem erro e sem truncamento.
 */

export const TSE_CDN = "https://cdn.tse.jus.br/estatistica/sead/odsele";

/** Anos eleitorais do backfill TSE pré-2024 (benchmark Politicômetro: 2008+). */
export const TSE_BACKFILL_YEARS = [2008, 2010, 2012, 2014, 2016, 2018, 2020, 2022] as const;

export type TseSourceKind = "consulta" | "bens" | "prestacao";

export interface TseYearSources {
  year: number;
  /** Eleição municipal (anos divisíveis por 4) ou geral. */
  electionType: "municipal" | "geral";
  consultaUrl: string;
  bensUrl: string;
  prestacaoUrl: string;
  /**
   * Layout interno da prestação de contas:
   * - "moderno" (2018+): receitas_candidatos_<ano>_<UF|BRASIL>.csv com
   *   AA_ELEICAO/SQ_CANDIDATO/SQ_RECEITA/VR_RECEITA;
   * - "legado": nome de arquivo e colunas variam por ano (ver
   *   docs/BACKFILL_HISTORICO.md); o seletor/parser aceita os padrões
   *   conferidos no diretório oficial, e coluna obrigatória ausente é erro.
   */
  prestacaoLayout: "moderno" | "legado";
  /**
   * Tamanhos dos ZIPs medidos por HEAD no CDN oficial em 2026-12-12
   * (bytes). Servem só para estimativa de volume; o TSE pode republicar.
   */
  measuredZipBytes?: Partial<Record<TseSourceKind, number>>;
}

const PRESTACAO_FILE: Record<number, string> = {
  2008: "prestacao_contas_2008",
  2010: "prestacao_contas_2010",
  2012: "prestacao_contas_final_2012",
  2014: "prestacao_final_2014",
  2016: "prestacao_contas_final_2016",
};

// HEAD cdn.tse.jus.br em 2026-12-12 (ver docs/BACKFILL_HISTORICO.md).
const MEASURED: Record<number, Partial<Record<TseSourceKind, number>>> = {
  2008: { consulta: 86_953_836, bens: 39_556_999, prestacao: 154_761_414 },
  2010: { consulta: 4_939_410, bens: 5_051_219, prestacao: 110_243_477 },
  2012: { consulta: 116_046_656, bens: 49_986_124, prestacao: 671_229_467 },
  2014: { consulta: 4_530_527, bens: 6_280_980, prestacao: 202_146_097 },
  2016: { consulta: 140_136_131, bens: 72_862_941, prestacao: 1_095_335_631 },
  2018: { consulta: 4_722_704, bens: 5_098_559, prestacao: 304_985_206 },
  2020: { consulta: 85_384_126, bens: 81_675_261, prestacao: 1_380_436_509 },
  2022: { consulta: 4_998_351, bens: 5_546_657, prestacao: 471_354_956 },
};

export function assertElectionYear(year: number): number {
  if (!Number.isInteger(year) || year < 2002 || year > new Date().getFullYear() || year % 2 !== 0) {
    throw new Error(`Ano eleitoral inválido: ${year} (esperado ano par entre 2002 e ${new Date().getFullYear()})`);
  }
  return year;
}

export function tseYearSources(year: number): TseYearSources {
  assertElectionYear(year);
  const prestacaoFile =
    PRESTACAO_FILE[year] ?? `prestacao_de_contas_eleitorais_candidatos_${year}`;
  return {
    year,
    electionType: year % 4 === 0 ? "municipal" : "geral",
    consultaUrl: `${TSE_CDN}/consulta_cand/consulta_cand_${year}.zip`,
    bensUrl: `${TSE_CDN}/bem_candidato/bem_candidato_${year}.zip`,
    prestacaoUrl: `${TSE_CDN}/prestacao_contas/${prestacaoFile}.zip`,
    prestacaoLayout: year >= 2018 ? "moderno" : "legado",
    measuredZipBytes: MEASURED[year],
  };
}

/** Arquivos anuais em massa da Câmara (backfill sem 1 requisição por votação). */
export function camaraBulkUrls(year: number) {
  if (!Number.isInteger(year) || year < 2001 || year > new Date().getFullYear()) {
    throw new Error(`Ano inválido para arquivo anual da Câmara: ${year}`);
  }
  const base = "https://dadosabertos.camara.leg.br/arquivos";
  return {
    votacoes: `${base}/votacoes/csv/votacoes-${year}.csv`,
    votacoesVotos: `${base}/votacoesVotos/csv/votacoesVotos-${year}.csv`,
    votacoesProposicoes: `${base}/votacoesProposicoes/csv/votacoesProposicoes-${year}.csv`,
  };
}

// ---------------------------------------------------------------- CLI

export interface BackfillCliOptions {
  dryRun: boolean;
  /** Só imprime o plano (sem rede, sem banco). */
  planOnly: boolean;
  reportPath?: string;
  statePath?: string;
  /** Refazer mesmo janelas/anos marcados como concluídos no estado. */
  force: boolean;
  continueOnError: boolean;
  /** Teto de linhas lidas em amostra (dry-run); resultado sai truncado. */
  maxRows?: number;
  delayMs?: number;
  positional: string[];
  flags: Record<string, string | true>;
}

const BOOLEAN_FLAGS = new Set(["dry-run", "plano", "force", "continuar-em-erro", "casar-com-banco"]);

/**
 * Parser de CLI consistente dos importadores de backfill:
 * `--chave=valor`, `--chave valor` e booleanas (`--dry-run`).
 * Flag desconhecida não é ignorada em silêncio por quem chama: cada
 * importador valida as suas com assertKnownFlags.
 */
export function parseBackfillCliArgs(argv: string[]): BackfillCliOptions {
  const flags: Record<string, string | true> = {};
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const body = arg.slice(2);
    const eq = body.indexOf("=");
    if (eq >= 0) {
      flags[body.slice(0, eq)] = body.slice(eq + 1);
    } else if (BOOLEAN_FLAGS.has(body)) {
      flags[body] = true;
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      flags[body] = argv[++i];
    } else {
      flags[body] = true;
    }
  }
  const numberFlag = (name: string) => {
    const value = flags[name];
    if (value === undefined) return undefined;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`--${name} inválido: ${value}`);
    return parsed;
  };
  return {
    dryRun: flags["dry-run"] === true,
    planOnly: flags["plano"] === true,
    reportPath: typeof flags.report === "string" ? flags.report : undefined,
    statePath: typeof flags.state === "string" ? flags.state : undefined,
    force: flags.force === true,
    continueOnError: flags["continuar-em-erro"] === true,
    maxRows: numberFlag("max-rows"),
    delayMs: numberFlag("delay-ms"),
    positional,
    flags,
  };
}

export function assertKnownFlags(options: BackfillCliOptions, known: string[], usage: string) {
  const allowed = new Set([...known, "dry-run", "plano", "report", "state", "force", "continuar-em-erro", "max-rows", "delay-ms", "casar-com-banco"]);
  const unknown = Object.keys(options.flags).filter((flag) => !allowed.has(flag));
  if (unknown.length) {
    throw new Error(`Flag(s) desconhecida(s): ${unknown.map((f) => `--${f}`).join(", ")}\nUso: ${usage}`);
  }
}

export function flagString(options: BackfillCliOptions, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = options.flags[name];
    if (typeof value === "string" && value) return value;
  }
  return undefined;
}

export function flagNumber(options: BackfillCliOptions, ...names: string[]): number | undefined {
  const value = flagString(options, ...names);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Valor numérico inválido: ${value}`);
  return parsed;
}

/** "--anos=2022,2020" | "--anos=2008-2022" (passo eleitoral) | posicional. */
export function parseYearList(value: string | undefined, fallback: number[] = [], rangeStep = 2): number[] {
  if (!value) return fallback;
  const years: number[] = [];
  for (const part of value.split(",").map((p) => p.trim()).filter(Boolean)) {
    const range = part.match(/^(\d{4})-(\d{4})$/);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      const step = from <= to ? rangeStep : -rangeStep;
      for (let year = from; step > 0 ? year <= to : year >= to; year += step) years.push(year);
    } else if (/^\d{4}$/.test(part)) {
      years.push(Number(part));
    } else {
      throw new Error(`Ano inválido em --anos: ${part}`);
    }
  }
  return [...new Set(years)];
}

// ------------------------------------------------------------- janelas

export function assertIsoDate(value: string, label: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${label} deve ser AAAA-MM-DD: ${value}`);
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} não é uma data válida: ${value}`);
  }
  return value;
}

export interface DateWindow {
  start: string;
  end: string;
  /** Chave estável para estado/retomada, ex.: "votos:camara:2019-01-01..2019-01-30". */
  key: string;
}

/** Divide [inicio, fim] em janelas de até `chunkDays` dias, sem buraco. */
export function planDateWindows(
  start: string,
  end: string,
  chunkDays = 30,
  keyPrefix = "janela",
): DateWindow[] {
  assertIsoDate(start, "--inicio");
  assertIsoDate(end, "--fim");
  if (end < start) throw new Error(`--fim (${end}) anterior a --inicio (${start})`);
  if (!Number.isInteger(chunkDays) || chunkDays < 1 || chunkDays > 366) {
    throw new Error(`--janela-dias inválido: ${chunkDays}`);
  }
  const windows: DateWindow[] = [];
  const startMs = Date.parse(`${start}T12:00:00Z`);
  const endMs = Date.parse(`${end}T12:00:00Z`);
  const step = chunkDays * 86_400_000;
  for (let cursor = startMs; cursor <= endMs; cursor += step) {
    const chunkEnd = Math.min(cursor + step - 86_400_000, endMs);
    const w = {
      start: new Date(cursor).toISOString().slice(0, 10),
      end: new Date(chunkEnd).toISOString().slice(0, 10),
    };
    windows.push({ ...w, key: `${keyPrefix}:${w.start}..${w.end}` });
  }
  return windows;
}

// --------------------------------------------------------------- estado

export interface BackfillStepRecord {
  key: string;
  status: "ok" | "erro" | "truncado" | "parcial";
  finishedAt: string;
  dryRun: boolean;
  detail?: Record<string, unknown>;
}

export interface BackfillState {
  version: 1;
  updatedAt: string;
  steps: Record<string, BackfillStepRecord>;
}

export function emptyBackfillState(): BackfillState {
  return { version: 1, updatedAt: new Date().toISOString(), steps: {} };
}

export async function loadBackfillState(path: string): Promise<BackfillState> {
  try {
    const parsed = JSON.parse(await readFile(path, "utf8")) as BackfillState;
    if (parsed?.version !== 1 || typeof parsed.steps !== "object" || !parsed.steps) {
      throw new Error(`Arquivo de estado inválido: ${path}`);
    }
    return parsed;
  } catch (error: any) {
    if (error?.code === "ENOENT") return emptyBackfillState();
    throw error;
  }
}

/** Escrita atômica (tmp + rename): interrupção não corrompe a retomada. */
export async function saveBackfillState(path: string, state: BackfillState): Promise<void> {
  state.updatedAt = new Date().toISOString();
  await mkdir(dirname(path) || ".", { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  await writeFile(tmp, JSON.stringify(state, null, 2));
  await rename(tmp, path);
}

/** Concluído de verdade: ok, sem dry-run. Truncado/parcial/erro refaz. */
export function isStepDone(state: BackfillState, key: string): boolean {
  const record = state.steps[key];
  return Boolean(record && record.status === "ok" && !record.dryRun);
}

export async function writeJsonReport(path: string, report: unknown): Promise<string> {
  await mkdir(dirname(path) || ".", { recursive: true });
  await writeFile(path, JSON.stringify(report, null, 2));
  return path;
}

export function formatBytes(bytes: number | undefined): string {
  if (!bytes) return "não medido";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
  return `${bytes} B`;
}
