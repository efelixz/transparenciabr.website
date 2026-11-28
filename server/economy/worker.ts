import { refreshEconomy, readEconomySeries } from "./data";
import { ensureDailyReport } from "./report";
declare global {
  var __economyWorkerTimer: NodeJS.Timeout | undefined;
  var __economyWorkerRun: Promise<void> | undefined;
}
export function runEconomicWorker(force = false, forceAI = false) {
  if (!globalThis.__economyWorkerRun)
    globalThis.__economyWorkerRun = (async () => {
      await refreshEconomy(force);
      await ensureDailyReport(await readEconomySeries(), forceAI);
    })().finally(() => {
      globalThis.__economyWorkerRun = undefined;
    });
  return globalThis.__economyWorkerRun;
}
export function scheduleEconomicWorker() {
  if (globalThis.__economyWorkerTimer) return;
  globalThis.__economyWorkerTimer = setInterval(
    () => {
      void runEconomicWorker().catch((error) =>
        console.error("[economia] atualização indisponível:", error.message),
      );
    },
    15 * 60 * 1000,
  );
  globalThis.__economyWorkerTimer.unref();
  void runEconomicWorker().catch((error) =>
    console.error("[economia] atualização indisponível:", error.message),
  );
}
