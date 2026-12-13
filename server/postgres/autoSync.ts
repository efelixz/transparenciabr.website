import cron from "node-cron";
import { getPgPool } from "./client";
import { bumpCacheNamespaceVersion } from "../cache/redis";
import { importFederalPoliticians } from "./importFederalPoliticians";
import { syncFederalElectedOffices } from "./syncFederalElectedOffices";
import { importExecutiveOffices } from "./importExecutiveOffices";
import { importFederalLegislative } from "./importFederalLegislative";
import { importFederalVotes } from "./importFederalVotes";
import { importPncpContracts } from "./importPncpData";
import { runEconomicWorker } from "../economy/worker";
import {
  createPgImportReportRepository,
  withImportReport,
  type ImportCounts,
} from "../lista5/rodada4/importReports";

const AUTO_SYNC_LOCK_KEY = "transparenciabr:auto-sync";
export const DEFAULT_AUTO_SYNC_CRON = "0 9,20 * * *";
export const DEFAULT_AUTO_SYNC_TIMEZONE = "America/Sao_Paulo";

/** Passos do ciclo, na ordem de execução. Desligável um a um via AUTO_SYNC_DISABLED_STEPS. */
export const AUTO_SYNC_STEPS = [
  "federal_politicians",
  "executive_offices_planalto",
  "elected_offices",
  "federal_legislative",
  "federal_votes",
  "pncp_contracts",
  "economy_indicators",
] as const;
export type AutoSyncStep = (typeof AUTO_SYNC_STEPS)[number];

export interface AutoSyncConfig {
  enabled: boolean;
  bootstrapOnEmpty: boolean;
  cronExpression: string;
  timezone: string;
  votesLimit: number;
  /** Janela de votações nominais em dias (sobreposição p/ registro tardio). */
  votesDays: number;
  /** Janela PNCP: dias para trás a partir de hoje (1 = ontem+hoje). */
  pncpDaysBack: number;
  /** Passos desligados pelo operador (nome inválido é ignorado, não quebra o ciclo). */
  disabledSteps: AutoSyncStep[];
}

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const value = Number(raw ?? fallback);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.floor(value))) : fallback;
}

export function resolveAutoSyncConfig(env: NodeJS.ProcessEnv = process.env): AutoSyncConfig {
  const cronCandidate = (env.AUTO_SYNC_CRON || DEFAULT_AUTO_SYNC_CRON).trim();
  const cronExpression = cron.validate(cronCandidate) ? cronCandidate : DEFAULT_AUTO_SYNC_CRON;
  const votesRaw = Number(env.AUTO_SYNC_VOTES_LIMIT || 50);
  return {
    enabled: (env.AUTO_SYNC_ENABLED ?? "true") !== "false",
    bootstrapOnEmpty: (env.AUTO_SYNC_BOOTSTRAP_ON_EMPTY ?? "true") !== "false",
    cronExpression,
    timezone: (env.AUTO_SYNC_TIMEZONE || DEFAULT_AUTO_SYNC_TIMEZONE).trim() || DEFAULT_AUTO_SYNC_TIMEZONE,
    votesLimit: Number.isFinite(votesRaw) ? Math.max(1, Math.min(200, Math.floor(votesRaw))) : 50,
    votesDays: clampInt(env.AUTO_SYNC_VOTES_DAYS, 7, 1, 31),
    pncpDaysBack: clampInt(env.AUTO_SYNC_PNCP_DAYS, 1, 0, 31),
    disabledSteps: (env.AUTO_SYNC_DISABLED_STEPS || "")
      .split(",")
      .map((step) => step.trim())
      .filter((step): step is AutoSyncStep =>
        (AUTO_SYNC_STEPS as readonly string[]).includes(step),
      ),
  };
}

function isoDateSaoPaulo(daysAgo = 0): string {
  const date = new Date(Date.now() - daysAgo * 86_400_000);
  return date.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export async function waitForDatabaseSchema(maxAttempts = 30, delayMs = 3_000): Promise<boolean> {
  const pool = getPgPool();
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await pool.query<{ ready: boolean }>(
        `SELECT (
           to_regclass('public.politicians') IS NOT NULL AND
           to_regclass('public.legislative_matters') IS NOT NULL AND
           to_regclass('public.public_contracts') IS NOT NULL AND
           to_regclass('public.sync_state') IS NOT NULL
         ) AS ready`,
      );
      if (result.rows[0]?.ready) return true;
    } catch {
      // Banco ainda inicializando ou migração em andamento
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return false;
}

export async function getCoreTableCounts(): Promise<{
  politicians: number;
  legislativeMatters: number;
  publicContracts: number;
}> {
  const pool = getPgPool();
  const result = await pool.query<{
    politicians: string;
    legislative_matters: string;
    public_contracts: string;
  }>(
    `SELECT
       (SELECT COUNT(*)::text FROM politicians) AS politicians,
       (SELECT COUNT(*)::text FROM legislative_matters) AS legislative_matters,
       (SELECT COUNT(*)::text FROM public_contracts) AS public_contracts`,
  );
  const row = result.rows[0];
  return {
    politicians: Number(row?.politicians || 0),
    legislativeMatters: Number(row?.legislative_matters || 0),
    publicContracts: Number(row?.public_contracts || 0),
  };
}

type StepResult = {
  step: string;
  status: "ok" | "error";
  durationMs: number;
  detail?: unknown;
  error?: string;
};

const num = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

/**
 * Traduz o resumo de cada importador do ciclo para as contagens do
 * relatório de importação (import_reports). Upsert não separa inserido
 * de atualizado na fonte: vai em rowsUpdated, sem inventar a divisão.
 * Contagem desconhecida fica 0 — nunca estimada.
 */
export function countsFromStepSummary(step: string, summary: unknown): ImportCounts {
  const zero: ImportCounts = { rowsRead: 0, rowsInserted: 0, rowsUpdated: 0, rowsRejected: 0 };
  if (!summary || typeof summary !== "object") return zero;
  const s = summary as Record<string, any>;
  switch (step) {
    case "federal_politicians":
    case "federal_legislative":
      return { ...zero, rowsRead: num(s.camara) + num(s.senado), rowsUpdated: num(s.upserted) };
    case "executive_offices_planalto":
      return {
        ...zero,
        rowsRead: num(s.totalRegistros),
        rowsUpdated: num(s.gravacao?.cargosGravados),
        rowsRejected: Array.isArray(s.fontes) ? s.fontes.filter((f: any) => f?.erro).length : 0,
      };
    case "elected_offices":
      return { ...zero, rowsUpdated: num(s.deputadoFederal) + num(s.senador) };
    case "federal_votes": {
      const houses = Array.isArray(s.houses) ? s.houses : [];
      const seen = houses.reduce((acc: number, h: any) => acc + num(h?.votesSeen), 0);
      const persisted = houses.reduce((acc: number, h: any) => acc + num(h?.votesPersisted), 0);
      return {
        ...zero,
        rowsRead: seen,
        rowsUpdated: persisted,
        // Casa que falhou ou voto lido não gravado = rodada parcial.
        rowsRejected: Math.max(0, seen - persisted) + houses.filter((h: any) => h?.error).length,
      };
    }
    case "economy_indicators":
      return {
        ...zero,
        rowsRead: num(s.seriesChecked),
        rowsUpdated: num(s.seriesUpdated),
        rowsRejected: num(s.seriesFailed),
      };
    case "pncp_contracts":
      return {
        ...zero,
        rowsRead: num(s.sourceRows),
        rowsUpdated: num(s.saved),
        rowsRejected: num(s.rejected),
      };
    default:
      return zero;
  }
}

async function runStep(
  step: string,
  fn: () => Promise<unknown>,
  importer?: string,
): Promise<StepResult> {
  const startedAt = Date.now();
  try {
    // Importadores principais do ciclo registram relatório consultável
    // (admin GET /api/admin/importacoes/relatorios); falha do recibo não derruba a
    // importação, falha da importação fica registrada e é relançada.
    const detail = importer
      ? (
          await withImportReport(
            createPgImportReportRepository((sql, params) =>
              getPgPool().query(sql, params as never[]),
            ),
            importer,
            async () => {
              const summary = await fn();
              return { ...countsFromStepSummary(step, summary), summary };
            },
            { details: { step, origem: "auto-sync" } },
          )
        ).summary
      : await fn();
    const durationMs = Date.now() - startedAt;
    console.log(`[auto-sync] passo "${step}" concluído em ${durationMs}ms`);
    return { step, status: "ok", durationMs, detail };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[auto-sync] passo "${step}" falhou (${durationMs}ms): ${message}`);
    return { step, status: "error", durationMs, error: message };
  }
}

export async function runAutoSyncCycle(
  reason: "bootstrap" | "scheduled" | "manual",
  config: AutoSyncConfig = resolveAutoSyncConfig(),
) {
  const pool = getPgPool();
  const lockClient = await pool.connect();
  let locked = false;

  try {
    const lockRes = await lockClient.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
      [AUTO_SYNC_LOCK_KEY],
    );
    locked = Boolean(lockRes.rows[0]?.locked);
    if (!locked) {
      console.log(`[auto-sync] outro ciclo já está em execução; ignorando gatilho (${reason}).`);
      return { skipped: true as const, reason };
    }

    const startedAt = new Date().toISOString();
    console.log(`[auto-sync] iniciando ciclo (${reason}) às ${startedAt}`);

    const steps: StepResult[] = [];
    const disabled = new Set(config.disabledSteps);
    const pushStep = async (
      step: AutoSyncStep,
      fn: () => Promise<unknown>,
      importer?: string,
    ) => {
      if (disabled.has(step)) {
        console.log(`[auto-sync] passo "${step}" desligado por AUTO_SYNC_DISABLED_STEPS; pulando.`);
        return;
      }
      steps.push(await runStep(step, fn, importer));
    };

    await pushStep("federal_politicians", () => importFederalPoliticians(), "federal:politicos");
    // Executivo em exercício (presidente/vice/ministros do Planalto): leve e
    // diário. TSE eleitos, ex-presidentes e mesas são importação manual/
    // semanal documentada em docs/CARGOS_EXECUTIVO.md (mesas do Senado
    // consultam cargo a cargo; TSE baixa o ZIP completo).
    await pushStep(
      "executive_offices_planalto",
      () => importExecutiveOffices({ tseYears: [], exPresidentes: false, mesas: false }),
      "executivo:cargos",
    );
    await pushStep("elected_offices", () => syncFederalElectedOffices(), "federal:cargos-em-exercicio");
    await pushStep("federal_legislative", () => importFederalLegislative(), "federal:legislativo");
    // Votações nominais: janela diária com sobreposição (AUTO_SYNC_VOTES_DAYS, padrão 7; registros
    // tardios entram na rodada seguinte; a gravação é idempotente).
    // AUTO_SYNC_VOTES_LIMIT é o teto de votações por casa nesta rodada.
    await pushStep(
      "federal_votes",
      () =>
        importFederalVotes({
          days: config.votesDays,
          maxVotingsPerHouse: Math.max(config.votesLimit, 500),
        }),
      "federal:votos-nominais",
    );

    // Bootstrap alarga a janela PNCP (mínimo 3 dias atrás); no diário vale
    // AUTO_SYNC_PNCP_DAYS. Reimportar dia já importado é upsert idempotente.
    const pncpDaysBack =
      reason === "bootstrap" ? Math.max(3, config.pncpDaysBack) : config.pncpDaysBack;
    const pncpStart = isoDateSaoPaulo(pncpDaysBack);
    const pncpEnd = isoDateSaoPaulo(0);
    await pushStep(
      "pncp_contracts",
      () => importPncpContracts({ start: pncpStart, end: pncpEnd }),
      "pncp:contratos",
    );
    // Economia registra o próprio relatório (economia:indicadores) dentro
    // de runEconomicWorker, com trava própria — sem importer aqui p/ não duplicar.
    await pushStep("economy_indicators", () => runEconomicWorker(true));

    await Promise.allSettled([
      bumpCacheNamespaceVersion("politicians"),
      bumpCacheNamespaceVersion("legislative"),
      bumpCacheNamespaceVersion("contracts"),
      bumpCacheNamespaceVersion("economy"),
    ]);

    const finishedAt = new Date().toISOString();
    const okCount = steps.filter((s) => s.status === "ok").length;
    const report = {
      reason,
      startedAt,
      finishedAt,
      status: okCount === steps.length ? "ok" : okCount > 0 ? "partial" : "error",
      steps,
    };

    await pool.query(
      `INSERT INTO sync_state (key, value, updated_at)
       VALUES ('auto_sync:last_run', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [JSON.stringify(report)],
    );

    console.log(`[auto-sync] ciclo (${reason}) finalizado com status="${report.status}" (${okCount}/${steps.length} etapas OK)`);
    return { skipped: false as const, report };
  } finally {
    if (locked) {
      await lockClient
        .query("SELECT pg_advisory_unlock(hashtext($1))", [AUTO_SYNC_LOCK_KEY])
        .catch(() => {});
    }
    lockClient.release();
  }
}

export function startAutoSyncScheduler(config: AutoSyncConfig = resolveAutoSyncConfig()) {
  if (!config.enabled) {
    console.log("[auto-sync] desabilitado por AUTO_SYNC_ENABLED=false.");
    return { stop: () => {} };
  }

  let stopped = false;

  const task = cron.schedule(
    config.cronExpression,
    () => {
      if (stopped) return;
      void runAutoSyncCycle("scheduled", config).catch((error) => {
        console.error("[auto-sync] erro no agendamento:", error instanceof Error ? error.message : error);
      });
    },
    { timezone: config.timezone },
  );

  console.log("[auto-sync] agendado com sucesso", {
    cron: config.cronExpression,
    timezone: config.timezone,
    bootstrapOnEmpty: config.bootstrapOnEmpty,
  });

  if (config.bootstrapOnEmpty) {
    void (async () => {
      const schemaReady = await waitForDatabaseSchema();
      if (stopped || !schemaReady) {
        if (!schemaReady) {
          console.error("[auto-sync] schema PostgreSQL não ficou pronto a tempo para bootstrap.");
        }
        return;
      }

      const counts = await getCoreTableCounts();
      const empty =
        counts.politicians === 0 || counts.legislativeMatters === 0 || counts.publicContracts === 0;

      if (empty) {
        console.log("[auto-sync] banco vazio/parcial detectado na primeira subida — iniciando carga inicial automática...", counts);
        await runAutoSyncCycle("bootstrap", config);
      } else {
        console.log("[auto-sync] dados já presentes no banco; aguardando próxima janela agendada (09:00 / 20:00).", counts);
      }
    })().catch((error) => {
      console.error("[auto-sync] falha ao verificar bootstrap inicial:", error instanceof Error ? error.message : error);
    });
  }

  return {
    stop() {
      stopped = true;
      task.stop();
    },
  };
}
