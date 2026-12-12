import "dotenv/config";
import { pathToFileURL } from "node:url";
import { closePgPool } from "./client";
import { closeRedisClient } from "../cache/redis";
import { importNominalVotes } from "./importFederalVotes";
import { importTseElected } from "./importTseMunicipalElected2024";
import { importAssets } from "./importTseAssets";
import { importDonations } from "./importTseDonations";
import { backfillTseBio } from "./backfillTse2024BiographicalFields";
import {
  assertKnownFlags,
  camaraBulkUrls,
  flagNumber,
  flagString,
  formatBytes,
  isStepDone,
  loadBackfillState,
  parseBackfillCliArgs,
  parseYearList,
  planDateWindows,
  saveBackfillState,
  tseYearSources,
  TSE_BACKFILL_YEARS,
  writeJsonReport,
  type BackfillState,
  type BackfillStepRecord,
} from "./backfillPlan";
import type { VoteHouse } from "./nominalVotes";

/**
 * Orquestrador do backfill histórico: votos nominais (Câmara/Senado) e
 * ficha TSE pré-2024, em janelas/anos idempotentes com dry-run, relatório
 * de cobertura e retomada segura por arquivo de estado.
 *
 * Exemplos (ver docs/BACKFILL_HISTORICO.md para a ordem pós-deploy):
 *   # só o plano, sem rede/banco:
 *   pnpm db:pg:backfill:historico -- --fonte=tse --anos=2022-2008 --plano
 *   # dry-run de um ano TSE (não grava; bens/doações sem banco):
 *   pnpm db:pg:backfill:historico -- --fonte=tse --anos=2022 --dry-run
 *   # votos Senado 2019–2022 em janelas de 30 dias, retomável:
 *   pnpm db:pg:backfill:historico -- --fonte=votos --casa=senado \
 *     --inicio=2019-01-01 --fim=2022-12-31
 *   # Câmara pelo arquivo anual em massa:
 *   pnpm db:pg:backfill:historico -- --fonte=votos --casa=camara \
 *     --anos-camara=2022-2019
 *
 * Estado padrão: reports/backfill-historico-state.json. Janela/ano "ok"
 * (sem dry-run, sem truncamento) é pulado na retomada; --force refaz.
 * Dry-run nunca marca concluído. Erro para a fila salvo
 * --continuar-em-erro. Relatório agregado em --report ou
 * reports/backfill-historico-<timestamp>.json.
 */

type TseStep = "eleitos" | "bens" | "doacoes" | "bio";
const TSE_STEPS: TseStep[] = ["eleitos", "bens", "doacoes", "bio"];

interface StepOutcome {
  key: string;
  status: BackfillStepRecord["status"] | "pulado";
  detail?: Record<string, unknown>;
  error?: string;
}

function summarizeDetail(report: any): Record<string, unknown> {
  if (!report || typeof report !== "object") return {};
  const keys = [
    "kind", "year", "window", "status", "dryRun", "truncated", "partial",
    "rowsRead", "elected", "byOffice", "coverage", "candidatesInDatabase",
    "candidatesWithAssets", "candidatesWithoutMatchedAssets",
    "candidatesWithReceipts", "candidatesWithoutMatchedReceipts",
    "targets", "matched", "unmatchedTargets", "updated", "durationMs",
  ];
  const detail: Record<string, unknown> = {};
  for (const key of keys) if (report[key] !== undefined) detail[key] = report[key];
  if (Array.isArray(report.houses)) {
    detail.houses = report.houses.map((house: any) => ({
      house: house.house,
      votingsSeen: house.votingsSeen,
      votingsWithNominalVotes: house.votingsWithNominalVotes,
      votingsWithoutNominalVotes: house.votingsWithoutNominalVotes,
      votingsSkippedNoMatter: house.votingsSkippedNoMatter,
      votesSeen: house.votesSeen,
      votesWithExternalId: house.votesWithExternalId,
      votesPersisted: house.votesPersisted,
      votesMatchedPolitician: house.votesMatchedPolitician,
      votesUnmatchedPolitician: house.votesUnmatchedPolitician,
      truncated: house.truncated,
      error: house.error,
    }));
  }
  return detail;
}

function statusOf(report: any): BackfillStepRecord["status"] {
  if (report?.status === "erro") return "erro";
  if (report?.status === "parcial" || report?.partial) return "parcial";
  if (report?.truncated || report?.houses?.some((h: any) => h.truncated)) return "truncado";
  return "ok";
}

async function runStep(
  state: BackfillState,
  statePath: string,
  key: string,
  dryRun: boolean,
  force: boolean,
  execute: () => Promise<any>,
): Promise<StepOutcome> {
  if (!force && !dryRun && isStepDone(state, key)) {
    console.log(`[backfill] pulando ${key} (já concluído; --force refaz)`);
    return { key, status: "pulado", detail: state.steps[key].detail };
  }
  console.log(`[backfill] ${dryRun ? "(dry-run) " : ""}executando ${key}`);
  try {
    const report = await execute();
    const status = statusOf(report);
    const detail = summarizeDetail(report);
    state.steps[key] = { key, status, finishedAt: new Date().toISOString(), dryRun, detail };
    await saveBackfillState(statePath, state);
    console.log(`[backfill] ${key}: ${status}`);
    return { key, status, detail };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    state.steps[key] = {
      key, status: "erro", finishedAt: new Date().toISOString(), dryRun,
      detail: { error: message },
    };
    await saveBackfillState(statePath, state);
    console.error(`[backfill] ${key}: ERRO ${message}`);
    return { key, status: "erro", error: message };
  }
}

export function buildPlan(argv: string[]) {
  const cli = parseBackfillCliArgs(argv);
  assertKnownFlags(
    cli,
    ["fonte", "anos", "anos-camara", "passos", "casa", "inicio", "fim", "janela-dias", "max", "uf"],
    "backfillHistorico.ts --fonte=votos|tse [opções] (ver docs/BACKFILL_HISTORICO.md)",
  );
  const fonte = flagString(cli, "fonte");
  if (fonte !== "votos" && fonte !== "tse") {
    throw new Error("--fonte=votos ou --fonte=tse é obrigatório");
  }
  const steps: Array<{ key: string; description: string }> = [];
  if (fonte === "tse") {
    const years = parseYearList(flagString(cli, "anos"), [...TSE_BACKFILL_YEARS].reverse());
    const passos = (flagString(cli, "passos")?.split(",").map((p) => p.trim()) ?? TSE_STEPS) as TseStep[];
    for (const passo of passos) {
      if (!TSE_STEPS.includes(passo)) throw new Error(`--passos inválido: ${passo} (use ${TSE_STEPS.join(",")})`);
    }
    for (const year of years) {
      const sources = tseYearSources(year);
      for (const passo of passos) {
        const url = passo === "eleitos" || passo === "bio" ? sources.consultaUrl
          : passo === "bens" ? sources.bensUrl : sources.prestacaoUrl;
        const kind = passo === "eleitos" || passo === "bio" ? "consulta" : passo === "bens" ? "bens" : "prestacao";
        steps.push({
          key: `tse:${passo}:${year}`,
          description: `${passo} ${year} (${sources.electionType}) ${url} ZIP ${formatBytes(sources.measuredZipBytes?.[kind])} medido 2026-12-12`,
        });
      }
    }
    return { cli, fonte, years, passos, steps };
  }
  const casa = flagString(cli, "casa") as VoteHouse | undefined;
  if (casa && casa !== "camara" && casa !== "senado") throw new Error("--casa=camara|senado");
  const anosCamara = parseYearList(flagString(cli, "anos-camara"), [], 1);
  if (anosCamara.length) {
    for (const year of anosCamara) {
      steps.push({
        key: `votos:camara-bulk:${year}`,
        description: `Câmara arquivo anual ${year}: ${camaraBulkUrls(year).votacoesVotos}`,
      });
    }
    return { cli, fonte, casa: "camara" as VoteHouse, anosCamara, steps };
  }
  const inicio = flagString(cli, "inicio");
  const fim = flagString(cli, "fim");
  if (!inicio || !fim) throw new Error("Votos: informe --inicio/--fim ou --anos-camara=AAAA[-AAAA]");
  const houses: VoteHouse[] = casa ? [casa] : ["camara", "senado"];
  const janelaDias = flagNumber(cli, "janela-dias") ?? 30;
  for (const house of houses) {
    for (const window of planDateWindows(inicio, fim, janelaDias, `votos:${house}`)) {
      steps.push({ key: window.key, description: `${house} ${window.start}..${window.end} via API` });
    }
  }
  return { cli, fonte, casa, inicio, fim, janelaDias, houses, steps };
}

async function run() {
  const plan = buildPlan(process.argv.slice(2));
  const { cli } = plan;
  const statePath = cli.statePath ?? "reports/backfill-historico-state.json";
  const reportPath =
    cli.reportPath ?? `reports/backfill-historico-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;

  if (cli.planOnly) {
    const output = {
      plano: true,
      fonte: plan.fonte,
      dryRun: cli.dryRun,
      statePath,
      totalPassos: plan.steps.length,
      passos: plan.steps,
    };
    console.log(JSON.stringify(output, null, 2));
    if (cli.reportPath) await writeJsonReport(cli.reportPath, output);
    return;
  }

  const state = await loadBackfillState(statePath);
  const outcomes: StepOutcome[] = [];
  const started = Date.now();

  const executeStep = async (key: string): Promise<any> => {
    if (plan.fonte === "tse") {
      const [, passo, yearText] = key.split(":");
      const year = Number(yearText);
      const common = { dryRun: cli.dryRun, maxRows: cli.maxRows };
      if (passo === "eleitos") {
        return importTseElected(year, {
          ...common,
          ufs: flagString(cli, "uf")?.split(",").map((uf) => uf.trim()).filter(Boolean),
        });
      }
      if (passo === "bens") return importAssets(year, { ...common, matchWithDb: cli.flags["casar-com-banco"] === true });
      if (passo === "doacoes") return importDonations(year, { ...common, matchWithDb: cli.flags["casar-com-banco"] === true });
      return backfillTseBio(year, { dryRun: cli.dryRun });
    }
    if (key.startsWith("votos:camara-bulk:")) {
      const year = Number(key.split(":")[2]);
      return importNominalVotes({
        camaraBulkYear: year,
        dryRun: cli.dryRun,
        maxVotingsPerHouse: flagNumber(cli, "max"),
        delayMs: cli.delayMs,
      });
    }
    const [, house, range] = key.split(":");
    const [start, end] = range.split("..");
    return importNominalVotes({
      start,
      end,
      houses: [house as VoteHouse],
      dryRun: cli.dryRun,
      maxVotingsPerHouse: flagNumber(cli, "max") ?? 5000,
      delayMs: cli.delayMs,
    });
  };

  for (const step of plan.steps) {
    const outcome = await runStep(state, statePath, step.key, cli.dryRun, cli.force, () => executeStep(step.key));
    outcomes.push(outcome);
    if (outcome.status === "erro" && !cli.continueOnError) {
      console.error("[backfill] parando na primeira falha (use --continuar-em-erro para seguir); estado salvo para retomada.");
      break;
    }
  }

  const report = {
    fonte: plan.fonte,
    dryRun: cli.dryRun,
    statePath,
    startedAt: new Date(started).toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    planned: plan.steps.length,
    executed: outcomes.filter((o) => o.status !== "pulado").length,
    skipped: outcomes.filter((o) => o.status === "pulado").length,
    ok: outcomes.filter((o) => o.status === "ok").length,
    failed: outcomes.filter((o) => o.status === "erro").length,
    partial: outcomes.filter((o) => o.status === "parcial").length,
    truncated: outcomes.filter((o) => o.status === "truncado").length,
    outcomes,
  };
  await writeJsonReport(reportPath, report);
  console.log(JSON.stringify({ ...report, reportPath }, null, 2));
  if (report.failed > 0) process.exitCode = 1;
  else if (report.truncated > 0 || report.partial > 0) process.exitCode = 2;
}

if (process.argv[1]?.endsWith("backfillHistorico.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run()
    .catch((error) => {
      console.error("[backfill] erro fatal:", error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await Promise.allSettled([closePgPool(), closeRedisClient()]);
    });
}
