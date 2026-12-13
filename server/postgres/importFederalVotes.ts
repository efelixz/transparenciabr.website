import "dotenv/config";
import { pathToFileURL } from "node:url";
import { parse } from "csv-parse";
import { closePgPool, getPgPool } from "./client";
import { officialRequest } from "./officialRequest";
import {
  chunkVoteWindow,
  nextPageUrl,
  parseCamaraBulkVoting,
  parseCamaraVoting,
  parseSenadoVotings,
  persistNominalVotingDetailed,
  resolveVoteWindow,
  type NormalizedVoting,
  type VoteHouse,
} from "./nominalVotes";
import { ajusteFiscal2026CliWindow, AJUSTE_FISCAL_2026_MATTERS } from "./ajusteFiscal2026";
import {
  assertIsoDate,
  camaraBulkUrls,
  parseBackfillCliArgs,
  writeJsonReport,
} from "./backfillPlan";

/**
 * Coleta de votações nominais da Câmara e do Senado (diária e backfill).
 *
 * - Janela padrão: últimos 7 dias (sobreposição proposital para registros
 *   tardios); a gravação é idempotente, rodar de novo não duplica.
 * - Câmara via API: GET /votacoes paginado por período + GET
 *   /votacoes/{id}/votos. Votação simbólica (sem votos nominais) é contada
 *   à parte, nunca preenchida.
 * - Câmara via arquivo anual em massa (--ano-camara=AAAA): votacoes-<ano>.csv
 *   + votacoesVotos-<ano>.csv dos Dados Abertos — caminho do backfill
 *   histórico, sem uma requisição por votação.
 * - Senado: GET /votacao por período, em blocos de até 30 dias.
 * - --dry-run: busca e parseia, conta votações/votos/casáveis por ID
 *   oficial, e NÃO toca no banco (nem sync_state). Relatório JSON com
 *   --report=<path> (ou sempre no resumo de console).
 * - Falha de uma casa não apaga a outra: o resumo sai como "parcial".
 *
 * CLI: pnpm db:pg:import:votes [-- --days=90] [-- --inicio=AAAA-MM-DD --fim=AAAA-MM-DD]
 *      [-- --casa=camara|senado] [-- --max=500] [-- --dry-run] [-- --report=path]
 *      [-- --ano-camara=2019] [-- --delay-ms=250]
 * Backfill longo: use o orquestrador (db:pg:backfill:historico), que divide
 * em janelas com estado de retomada. Ver docs/BACKFILL_HISTORICO.md.
 */

export interface NominalVotesImportOptions {
  days?: number;
  start?: string;
  end?: string;
  houses?: VoteHouse[];
  /** Teto de votações processadas por casa nesta rodada (proteção operacional). */
  maxVotingsPerHouse?: number;
  /** Pausa entre chamadas à mesma fonte. */
  delayMs?: number;
  /** Busca/parseia/conta sem gravar nada (sem banco, sem sync_state). */
  dryRun?: boolean;
  /** Ano do arquivo anual em massa da Câmara (substitui a janela da Câmara). */
  camaraBulkYear?: number;
  reportPath?: string;
}

export interface HouseChunkSummary {
  start: string;
  end: string;
  votingsSeen: number;
  votesSeen: number;
  votesPersisted: number;
  error: string | null;
  truncated: boolean;
}

export interface HouseImportSummary {
  house: VoteHouse;
  votingsSeen: number;
  votingsWithNominalVotes: number;
  votingsWithoutNominalVotes: number;
  votingsSkippedNoMatter: number;
  /** Votos nominais lidos da fonte (antes de gravar). */
  votesSeen: number;
  /** Votos com ID oficial do parlamentar (casáveis com a base por ID). */
  votesWithExternalId: number;
  votesWithoutExternalId: number;
  votesPersisted: number;
  /** Gravados e ligados a político da base; null em dry-run (sem banco). */
  votesMatchedPolitician: number | null;
  votesUnmatchedPolitician: number | null;
  truncated: boolean;
  error: string | null;
  chunks: HouseChunkSummary[];
}

export interface NominalVotesImportSummary {
  window: { start: string; end: string };
  dryRun: boolean;
  status: "ok" | "parcial" | "erro";
  houses: HouseImportSummary[];
  durationMs: number;
  finishedAt: string;
}

export interface NominalVotesDeps {
  fetchJson?: (url: string) => Promise<any>;
  fetchText?: (url: string) => Promise<string>;
  /** Persiste uma votação; injetável para teste sem banco. */
  persist?: (voting: NormalizedVoting) => Promise<{ persisted: number; matchedPolitician: number; unmatchedPolitician: number }>;
  recordCoverage?: (summary: NominalVotesImportSummary) => Promise<void>;
}

const CAMARA_BASE = "https://dadosabertos.camara.leg.br/api/v2";
const SENADO_BASE = "https://legis.senado.leg.br/dadosabertos";
const HEADERS = { "User-Agent": "TransparenciaBR/1.0 (+dados abertos oficiais)", Accept: "application/json" };

const sleep = (ms: number) => (ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

async function fetchJsonDefault(url: string): Promise<any> {
  const response = await officialRequest(url, { headers: HEADERS });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${new URL(url).hostname}`);
  return response.json();
}

async function fetchTextDefault(url: string): Promise<string> {
  // Arquivo anual pode ter dezenas de MB: timeout próprio, sem retry cego.
  const response = await officialRequest(url, {
    headers: { ...HEADERS, Accept: "text/csv" },
    signal: AbortSignal.timeout(10 * 60 * 1000),
  }, { attempts: 1, maxBytes: 256 * 1024 * 1024 });
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${new URL(url).hostname}`);
  return response.text();
}

function emptySummary(house: VoteHouse, dryRun: boolean): HouseImportSummary {
  return {
    house,
    votingsSeen: 0,
    votingsWithNominalVotes: 0,
    votingsWithoutNominalVotes: 0,
    votingsSkippedNoMatter: 0,
    votesSeen: 0,
    votesWithExternalId: 0,
    votesWithoutExternalId: 0,
    votesPersisted: 0,
    votesMatchedPolitician: dryRun ? null : 0,
    votesUnmatchedPolitician: dryRun ? null : 0,
    truncated: false,
    error: null,
    chunks: [],
  };
}

async function persistVotingDb(voting: NormalizedVoting) {
  const client = await getPgPool().connect();
  try {
    await client.query("BEGIN");
    const result = await persistNominalVotingDetailed(
      (sql, params) => client.query(sql, params as any[]),
      voting,
    );
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

interface RunContext {
  dryRun: boolean;
  maxVotings: number;
  delayMs: number;
  fetchJson: (url: string) => Promise<any>;
  fetchText: (url: string) => Promise<string>;
  persist: NonNullable<NominalVotesDeps["persist"]>;
}

async function handleVoting(
  voting: NormalizedVoting,
  summary: HouseImportSummary,
  chunk: HouseChunkSummary,
  ctx: RunContext,
): Promise<void> {
  summary.votingsSeen += 1;
  chunk.votingsSeen += 1;
  summary.votesSeen += voting.votes.length;
  chunk.votesSeen += voting.votes.length;
  for (const vote of voting.votes) {
    if (vote.voterExternalId) summary.votesWithExternalId += 1;
    else summary.votesWithoutExternalId += 1;
  }
  if (voting.votes.length === 0) {
    summary.votingsWithoutNominalVotes += 1;
    return;
  }
  if (!voting.matterExternalId) {
    summary.votingsSkippedNoMatter += 1;
    return;
  }
  summary.votingsWithNominalVotes += 1;
  if (ctx.dryRun) return;
  const result = await ctx.persist(voting);
  summary.votesPersisted += result.persisted;
  chunk.votesPersisted += result.persisted;
  summary.votesMatchedPolitician = (summary.votesMatchedPolitician ?? 0) + result.matchedPolitician;
  summary.votesUnmatchedPolitician = (summary.votesUnmatchedPolitician ?? 0) + result.unmatchedPolitician;
}

function newChunk(window: { start: string; end: string }): HouseChunkSummary {
  return { start: window.start, end: window.end, votingsSeen: 0, votesSeen: 0, votesPersisted: 0, error: null, truncated: false };
}

async function importCamaraWindow(
  window: { start: string; end: string },
  ctx: RunContext,
): Promise<HouseImportSummary> {
  const summary = emptySummary("camara", ctx.dryRun);
  try {
    for (const chunkWindow of chunkVoteWindow(window.start, window.end, 30)) {
      const chunk = newChunk(chunkWindow);
      summary.chunks.push(chunk);
      let url: string | null =
        `${CAMARA_BASE}/votacoes?dataInicio=${chunkWindow.start}&dataFim=${chunkWindow.end}` +
        `&itens=100&ordem=DESC&ordenarPor=dataHoraRegistro`;
      let pages = 0;
      while (url && pages < 50) {
        const payload = await ctx.fetchJson(url);
        const votacoes: any[] = Array.isArray(payload?.dados) ? payload.dados : [];
        for (const votacao of votacoes) {
          if (summary.votingsSeen >= ctx.maxVotings) {
            summary.truncated = true;
            chunk.truncated = true;
            return summary;
          }
          if (!votacao?.id) continue;
          const votosPayload = await ctx.fetchJson(`${CAMARA_BASE}/votacoes/${votacao.id}/votos`);
          const voting = parseCamaraVoting(votacao, votosPayload);
          if (voting) await handleVoting(voting, summary, chunk, ctx);
          await sleep(ctx.delayMs);
        }
        url = nextPageUrl(payload, url);
        pages += 1;
        await sleep(ctx.delayMs);
      }
      if (url && pages >= 50) {
        // Paginação não esgotada: truncamento explícito, nunca "completo".
        summary.truncated = true;
        chunk.truncated = true;
      }
    }
  } catch (error) {
    summary.error = error instanceof Error ? error.message : String(error);
    const last = summary.chunks[summary.chunks.length - 1];
    if (last) last.error = summary.error;
  }
  return summary;
}

async function importSenadoWindow(
  window: { start: string; end: string },
  ctx: RunContext,
): Promise<HouseImportSummary> {
  const summary = emptySummary("senado", ctx.dryRun);
  try {
    for (const chunkWindow of chunkVoteWindow(window.start, window.end, 30)) {
      const chunk = newChunk(chunkWindow);
      summary.chunks.push(chunk);
      const payload = await ctx.fetchJson(
        `${SENADO_BASE}/votacao?dataInicio=${chunkWindow.start}&dataFim=${chunkWindow.end}`,
      );
      if (payload !== null && !Array.isArray(payload)) {
        throw new Error("Formato inesperado na API de votações do Senado");
      }
      for (const voting of parseSenadoVotings(payload ?? [])) {
        if (summary.votingsSeen >= ctx.maxVotings) {
          summary.truncated = true;
          chunk.truncated = true;
          return summary;
        }
        await handleVoting(voting, summary, chunk, ctx);
      }
      await sleep(ctx.delayMs);
    }
  } catch (error) {
    summary.error = error instanceof Error ? error.message : String(error);
    const last = summary.chunks[summary.chunks.length - 1];
    if (last) last.error = summary.error;
  }
  return summary;
}

async function parseCsvText(text: string): Promise<Array<Record<string, string>>> {
  const rows: Array<Record<string, string>> = [];
  const parser = parse({ delimiter: ";", bom: true, skip_empty_lines: true, columns: true, relax_column_count: true });
  parser.on("data", (row) => rows.push(row));
  await new Promise<void>((resolve, reject) => {
    parser.on("error", reject);
    parser.on("end", resolve);
    parser.end(text);
  });
  return rows;
}

/**
 * Backfill da Câmara pelo arquivo anual em massa. Baixa votacoes-<ano>.csv e
 * votacoesVotos-<ano>.csv (CSV público, poucos MB a dezenas de MB conforme o
 * ano), agrupa votos por votação e grava com a mesma idempotência da API.
 * Votação sem linha em votacoesVotos é simbólica/sem nominal: contada à parte.
 */
export async function importCamaraBulkYear(
  year: number,
  options: NominalVotesImportOptions = {},
  deps: NominalVotesDeps = {},
): Promise<NominalVotesImportSummary> {
  const started = Date.now();
  const urls = camaraBulkUrls(year);
  const ctx: RunContext = {
    dryRun: Boolean(options.dryRun),
    maxVotings: Math.max(1, Math.floor(options.maxVotingsPerHouse ?? 100_000)),
    delayMs: options.delayMs ?? 0,
    fetchJson: deps.fetchJson ?? fetchJsonDefault,
    fetchText: deps.fetchText ?? fetchTextDefault,
    persist: deps.persist ?? persistVotingDb,
  };
  const summary = emptySummary("camara", ctx.dryRun);
  const chunk = newChunk({ start: `${year}-01-01`, end: `${year}-12-31` });
  summary.chunks.push(chunk);
  try {
    const [votacoesText, votosText] = await Promise.all([ctx.fetchText(urls.votacoes), ctx.fetchText(urls.votacoesVotos)]);
    const votacaoRows = await parseCsvText(votacoesText);
    const votoRows = await parseCsvText(votosText);
    if (!votacaoRows.length) throw new Error(`votacoes-${year}.csv sem linhas; nada gravado`);
    const votesByVoting = new Map<string, Array<Record<string, string>>>();
    for (const row of votoRows) {
      const id = row.idVotacao?.trim();
      if (!id) continue;
      const bucket = votesByVoting.get(id) ?? [];
      bucket.push(row);
      votesByVoting.set(id, bucket);
    }
    for (const row of votacaoRows) {
      if (summary.votingsSeen >= ctx.maxVotings) {
        summary.truncated = true;
        chunk.truncated = true;
        break;
      }
      const voting = parseCamaraBulkVoting(row, votesByVoting.get(row.id?.trim()) ?? []);
      if (voting) await handleVoting(voting, summary, chunk, ctx);
    }
  } catch (error) {
    summary.error = error instanceof Error ? error.message : String(error);
    chunk.error = summary.error;
  }
  const result: NominalVotesImportSummary = {
    window: { start: `${year}-01-01`, end: `${year}-12-31` },
    dryRun: ctx.dryRun,
    status: summary.error ? "erro" : "ok",
    houses: [summary],
    durationMs: Date.now() - started,
    finishedAt: new Date().toISOString(),
  };
  if (!ctx.dryRun && !summary.error) {
    await (deps.recordCoverage ?? recordCoverageDb)(result).catch((error) =>
      console.error("[votos] falha ao registrar cobertura:", error?.message),
    );
  }
  if (options.reportPath) await writeJsonReport(options.reportPath, result);
  return result;
}

async function recordCoverageDb(summary: NominalVotesImportSummary): Promise<void> {
  await getPgPool().query(
    `INSERT INTO sync_state (key, value, updated_at) VALUES ('nominal_votes:last_run', $1, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(summary)],
  );
}

export async function importNominalVotes(
  options: NominalVotesImportOptions = {},
  deps: NominalVotesDeps = {},
): Promise<NominalVotesImportSummary> {
  if (options.camaraBulkYear) return importCamaraBulkYear(options.camaraBulkYear, options, deps);
  const started = Date.now();
  if (Boolean(options.start) !== Boolean(options.end)) {
    throw new Error("Informe --inicio e --fim juntos (ou --days)");
  }
  if (options.days !== undefined && (!Number.isInteger(options.days) || options.days < 1)) {
    throw new Error(`--days inválido: ${options.days}`);
  }
  const window =
    options.start && options.end
      ? { start: assertIsoDate(options.start, "--inicio"), end: assertIsoDate(options.end, "--fim") }
      : resolveVoteWindow(options.days ?? 7);
  if (window.end < window.start) throw new Error(`--fim (${window.end}) anterior a --inicio (${window.start})`);
  const houses = options.houses?.length ? options.houses : (["camara", "senado"] as VoteHouse[]);
  const ctx: RunContext = {
    dryRun: Boolean(options.dryRun),
    maxVotings: Math.max(1, Math.min(20_000, Math.floor(options.maxVotingsPerHouse ?? 1000))),
    delayMs: options.delayMs ?? 250,
    fetchJson: deps.fetchJson ?? fetchJsonDefault,
    fetchText: deps.fetchText ?? fetchTextDefault,
    persist: deps.persist ?? persistVotingDb,
  };

  const summaries: HouseImportSummary[] = [];
  for (const house of houses) {
    const summary =
      house === "camara" ? await importCamaraWindow(window, ctx) : await importSenadoWindow(window, ctx);
    summaries.push(summary);
    console.log(
      `[votos:${house}]${ctx.dryRun ? " (dry-run)" : ""} janela ${window.start}..${window.end}: ${summary.votingsSeen} votações, ` +
        `${summary.votesSeen} votos nominais lidos (${summary.votesWithExternalId} com ID oficial), ` +
        `${summary.votesPersisted} gravados` +
        `${summary.votesMatchedPolitician !== null ? ` (${summary.votesMatchedPolitician} casados, ${summary.votesUnmatchedPolitician} sem vínculo)` : ""}, ` +
        `${summary.votingsWithoutNominalVotes} sem votos nominais (ex.: simbólicas)` +
        `${summary.truncated ? ", teto da rodada atingido (truncado)" : ""}` +
        `${summary.error ? `, ERRO: ${summary.error}` : ""}`,
    );
  }

  const errors = summaries.filter((s) => s.error).length;
  const result: NominalVotesImportSummary = {
    window,
    dryRun: ctx.dryRun,
    status: errors === 0 ? "ok" : errors === summaries.length ? "erro" : "parcial",
    houses: summaries,
    durationMs: Date.now() - started,
    finishedAt: new Date().toISOString(),
  };

  if (!ctx.dryRun) {
    // Cobertura da última coleta, para a UI/documentação não fingirem completude.
    await (deps.recordCoverage ?? recordCoverageDb)(result).catch((error) =>
      console.error("[votos] falha ao registrar cobertura:", error?.message),
    );
  }
  if (options.reportPath) await writeJsonReport(options.reportPath, result);
  return result;
}

/**
 * Compatibilidade: o auto-sync chamava importFederalVotes(limite).
 * O número agora é o teto de votações por casa na janela diária padrão.
 */
export async function importFederalVotes(
  limitOrOptions: number | NominalVotesImportOptions = {},
): Promise<NominalVotesImportSummary> {
  return typeof limitOrOptions === "number"
    ? importNominalVotes({ maxVotingsPerHouse: Math.max(limitOrOptions, 200) })
    : importNominalVotes(limitOrOptions);
}

export function parseVotesCliArgs(argv: string[]): NominalVotesImportOptions {
  const options: NominalVotesImportOptions = {};
  for (const arg of argv) {
    // Janela do pacote de ajuste fiscal (PEC 26/2026 → EC 143/2026 e
    // PL 6155/2026): 09–12/12/2026 cobre os dois turnos e a madrugada
    // da conclusão. Ver ajusteFiscal2026.ts e docs/EC143_2026_AJUSTE_FISCAL.md.
    if (arg === "--ajuste-fiscal-2026") {
      const win = ajusteFiscal2026CliWindow();
      options.start = win.start;
      options.end = win.end;
      options.maxVotingsPerHouse = Math.max(options.maxVotingsPerHouse ?? 0, 2000);
      continue;
    }
    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }
    const [key, value] = arg.replace(/^--/, "").split("=", 2);
    if (!value) continue;
    if (key === "days" || key === "dias") options.days = Number(value);
    else if (key === "inicio" || key === "start") options.start = value;
    else if (key === "fim" || key === "end") options.end = value;
    else if (key === "max") options.maxVotingsPerHouse = Number(value);
    else if (key === "delay-ms") options.delayMs = Number(value);
    else if (key === "report") options.reportPath = value;
    else if (key === "ano-camara") options.camaraBulkYear = Number(value);
    else if ((key === "casa" || key === "house") && (value === "camara" || value === "senado")) {
      options.houses = [value];
    }
  }
  return options;
}

async function run() {
  try {
    const options = parseVotesCliArgs(process.argv.slice(2));
    if (options.start === ajusteFiscal2026CliWindow().start && options.end === ajusteFiscal2026CliWindow().end) {
      console.log("[votos] janela do ajuste fiscal 2026 — alvos:", AJUSTE_FISCAL_2026_MATTERS.map((m) => m.label).join(" | "));
    }
    const summary = await importNominalVotes(options);
    console.log(JSON.stringify(summary, null, 2));
    if (summary.status === "erro") process.exitCode = 1;
    else if (summary.status === "parcial") {
      console.warn("[votos] coleta parcial: uma das casas falhou; ver resumo acima.");
    }
    if (summary.houses.some((house) => house.truncated)) {
      console.warn("[votos] rodada truncada pelo teto --max; rode de novo com janela menor ou teto maior.");
      process.exitCode = process.exitCode ?? 2;
    }
  } catch (error) {
    console.error("[votos] erro importando votações nominais:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

if (process.argv[1]?.endsWith("importFederalVotes.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void run();
}
