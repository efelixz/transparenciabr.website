import "dotenv/config";
import { closePgPool } from "./postgres/client";
import { assertRedisReadyForProduction, closeRedisClient } from "./cache/redis";
import { scheduleEconomicWorker } from "./economy/worker";
import { processQueuedEnrichmentJobs } from "./postgres/enrichment";
import { startAutoSyncScheduler } from "./postgres/autoSync";
import { agendarImportacaoCombustivelAnp } from "./local/combustivelImportador";
import { scheduleBlogCollection } from "./blog/collect";

try {
  await assertRedisReadyForProduction();
} catch (error) {
  console.error(`[worker] startup recusado: ${error instanceof Error ? error.message : "Redis obrigatório indisponível."}`);
  process.exit(1);
}

const economyEnabled = process.env.ECONOMY_WORKER_ENABLED !== "false";
const enrichmentEnabled = (process.env.ENRICHMENT_WORKER_ENABLED || "false") === "true";
const enrichmentIntervalMs = Math.max(Number(process.env.ENRICHMENT_WORKER_INTERVAL_MS || 30_000), 5_000);
const enrichmentBatchSize = Math.max(1, Math.min(Number(process.env.ENRICHMENT_WORKER_BATCH_SIZE || 100), 1000));

let enrichmentTimer: NodeJS.Timeout | null = null;
let enrichmentRunning = false;

if (economyEnabled) {
  scheduleEconomicWorker();
  console.log("[worker] economic refresh worker agendado");
}

const autoSyncHandle = startAutoSyncScheduler();
const anpHandle = agendarImportacaoCombustivelAnp();
const blogHandle = scheduleBlogCollection();

if (enrichmentEnabled) {
  enrichmentTimer = setInterval(() => {
    if (enrichmentRunning) return;
    enrichmentRunning = true;
    void processQueuedEnrichmentJobs(enrichmentBatchSize)
      .then((summary) => {
        if (summary.picked > 0) {
          console.log("[worker] enrichment ciclo concluído", summary);
        }
      })
      .catch((error) => {
        console.error("[worker] falha no ciclo de enriquecimento:", error instanceof Error ? error.message : error);
      })
      .finally(() => {
        enrichmentRunning = false;
      });
  }, enrichmentIntervalMs);
  console.log("[worker] enrichment worker agendado", {
    intervalMs: enrichmentIntervalMs,
    batchSize: enrichmentBatchSize,
  });
}

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] recebendo ${signal}, encerrando...`);
  autoSyncHandle.stop();
  anpHandle.stop();
  blogHandle.stop();
  if (enrichmentTimer) {
    clearInterval(enrichmentTimer);
    enrichmentTimer = null;
  }
  await Promise.allSettled([closePgPool(), closeRedisClient()]);
  process.exit(0);
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
