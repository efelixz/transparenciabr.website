import { refreshEconomy, readEconomySeries, type EconomyRefreshSummary } from "./data";
import { ensureDailyReport } from "./report";
import { withAdvisoryLock } from "../postgres/advisoryLock";
import { getPgPool } from "../postgres/client";
import {
  createPgImportReportRepository,
  sanitizeErrorCode,
  type ImportCounts,
} from "../lista5/rodada4/importReports";

declare global {
  var __economyWorkerTimer: NodeJS.Timeout | undefined;
  var __economyWorkerRun: Promise<EconomyWorkerSummary> | undefined;
}

export type EconomyWorkerSummary = EconomyRefreshSummary & {
  /** true quando outro processo (web/worker) já estava coletando. */
  skippedLocked: boolean;
};

export const ECONOMY_LOCK_KEY = "transparenciabr:economy-refresh";
export const DEFAULT_ECONOMY_INTERVAL_MS = 15 * 60 * 1000;

/** Intervalo do agendador de economia; mínimo de 1 min p/ não martelar as fontes. */
export function resolveEconomyIntervalMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.ECONOMY_INTERVAL_MS || DEFAULT_ECONOMY_INTERVAL_MS);
  return Number.isFinite(raw) && raw > 0
    ? Math.max(60_000, Math.min(24 * 60 * 60 * 1000, Math.floor(raw)))
    : DEFAULT_ECONOMY_INTERVAL_MS;
}

/** Contagens do relatório: série consultada = lida; falha de fonte = rejeitada. */
export function countsFromEconomySummary(summary: EconomyRefreshSummary): ImportCounts {
  return {
    rowsRead: summary.seriesChecked,
    rowsInserted: 0,
    rowsUpdated: summary.seriesUpdated,
    rowsRejected: summary.seriesFailed,
  };
}

async function recordEconomyReport(
  startedAt: Date,
  summary: EconomyRefreshSummary | null,
  error: unknown,
  force: boolean,
): Promise<void> {
  const finishedAt = new Date();
  const counts = summary
    ? countsFromEconomySummary(summary)
    : { rowsRead: 0, rowsInserted: 0, rowsUpdated: 0, rowsRejected: 0 };
  await createPgImportReportRepository((sql, params) =>
    getPgPool().query(sql, params as never[]),
  ).record({
    importer: "economia:indicadores",
    status: error ? "error" : counts.rowsRejected > 0 ? "partial" : "ok",
    ...counts,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
    errorCode: error ? sanitizeErrorCode(error) : null,
    details: { origem: force ? "forcada" : "agendada" },
  });
}

/**
 * Rodada de economia com trava entre processos: web (gatilho da rota),
 * worker (intervalo) e auto-sync (cron) chamam a mesma função; quem não
 * pega a trava pula \u2014 a coleta é idempotente (upsert por série) e a
 * janela de frescor (REFRESH_MS) cobre a rodada pulada.
 * Relatório em import_reports só quando a fonte foi de fato consultada
 * (rodada "tudo fresco" a cada 15 min não vira ruído no admin); falha
 * da rodada também registra (status error) e é relançada.
 */
export function runEconomicWorker(force = false, forceAI = false): Promise<EconomyWorkerSummary> {
  if (!globalThis.__economyWorkerRun)
    globalThis.__economyWorkerRun = (async (): Promise<EconomyWorkerSummary> => {
      const result = await withAdvisoryLock(ECONOMY_LOCK_KEY, async () => {
        const startedAt = new Date();
        let refreshSummary: EconomyRefreshSummary;
        try {
          refreshSummary = await refreshEconomy(force);
        } catch (error) {
          await recordEconomyReport(startedAt, null, error, force).catch(() => undefined);
          throw error;
        }
        if (!refreshSummary.skippedFresh) {
          // Recibo não derruba a coleta já feita.
          await recordEconomyReport(startedAt, refreshSummary, null, force).catch(() => undefined);
        }
        await ensureDailyReport(await readEconomySeries(), forceAI);
        return refreshSummary;
      });
      if (!result.ran) {
        return {
          seriesChecked: 0,
          seriesUpdated: 0,
          seriesFailed: 0,
          skippedFresh: false,
          skippedLocked: true,
        };
      }
      return { ...result.value, skippedLocked: false };
    })().finally(() => {
      globalThis.__economyWorkerRun = undefined;
    });
  return globalThis.__economyWorkerRun;
}

export function scheduleEconomicWorker() {
  if (globalThis.__economyWorkerTimer) return;
  const intervalMs = resolveEconomyIntervalMs();
  globalThis.__economyWorkerTimer = setInterval(
    () => {
      void runEconomicWorker().catch((error) =>
        console.error("[economia] atualiza\u00e7\u00e3o indispon\u00edvel:", error.message),
      );
    },
    intervalMs,
  );
  globalThis.__economyWorkerTimer.unref();
  console.log("[economia] agendado", { intervalMs });
  void runEconomicWorker().catch((error) =>
    console.error("[economia] atualiza\u00e7\u00e3o indispon\u00edvel:", error.message),
  );
}
