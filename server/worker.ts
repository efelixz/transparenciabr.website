import "dotenv/config";
import { writeFileSync } from "node:fs";
import { closePgPool, getPgPool } from "./postgres/client";
import { assertRedisReadyForProduction, closeRedisClient } from "./cache/redis";
import { scheduleEconomicWorker } from "./economy/worker";
import { processQueuedEnrichmentJobs } from "./postgres/enrichment";
import { startAutoSyncScheduler } from "./postgres/autoSync";
import {
  agendarImportacaoCombustivelAnp,
  countsFromAnpRodada,
  importarUltimasQuatroSemanasAnp,
  resolveConfigAgendamentoAnp,
} from "./local/combustivelImportador";
import {
  createPgImportReportRepository,
  withImportReport,
} from "./lista5/rodada4/importReports";
import { withAdvisoryLock } from "./postgres/advisoryLock";
import { scheduleBlogCollection } from "./blog/collect";
import { startWorkerHeartbeat } from "./lista5/rodada4/health";
import { startMonitoringScheduler } from "./postgres/monitoringSchedule";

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
const anpHandle = agendarImportacaoCombustivelAnp(resolveConfigAgendamentoAnp(), async () => {
  // Trava entre processos: rodada ANP duplicada é pulada (a janela de
  // 4 semanas se recupera na próxima).
  const result = await withAdvisoryLock("transparenciabr:anp-import", () =>
    withImportReport(
      createPgImportReportRepository((sql, params) =>
        getPgPool().query(sql, params as never[]),
      ),
      "anp:combustivel",
      async () => {
        const rodada = await importarUltimasQuatroSemanasAnp();
        const counts = countsFromAnpRodada(rodada);
        if (rodada.status === "erro") {
          // Todos os arquivos falharam: relatório "error" com as contagens
          // reais anexadas; o erro é relançado e logado pelo agendador.
          throw Object.assign(new Error("ANP: todos os arquivos da rodada falharam"), { counts });
        }
        return { ...counts, rodada };
      },
      { details: { origem: "agendada", janela: "ultimas-4-semanas" } },
    ).then(({ rodada }) => rodada),
  );
  if (!result.ran) console.log("[anp] importação já em execução em outro processo; rodada pulada");
  return result.ran ? result.value : { status: "parcial", arquivos: [] };
});
const blogHandle = scheduleBlogCollection();
const monitoringHandle = startMonitoringScheduler();

// Lista 5 item 16: heartbeat em sync_state para o /api/health da API
// enxergar o worker (ok/stale/unknown) sem acesso ao processo dele.
const heartbeatHandle = startWorkerHeartbeat({
  query: (sql, params) => getPgPool().query(sql, params as never[]),
  details: {
    economy: economyEnabled,
    enrichment: enrichmentEnabled,
    autoSync: process.env.AUTO_SYNC_ENABLED !== "false",
    anp: process.env.ANP_IMPORT_ENABLED !== "false",
    blog: process.env.BLOG_ENABLED === "true",
    monitoring: process.env.MONITORING_ENABLED !== "false",
  },
  onError: () => console.error("[worker] heartbeat não registrado (banco indisponível?)"),
});

// Heartbeat em arquivo para o healthcheck do container worker no
// Coolify (worker não tem HTTP): mtime velho = processo travado.
const heartbeatFile = process.env.WORKER_HEARTBEAT_FILE || "/tmp/worker-heartbeat";
const touchHeartbeatFile = () => {
  try { writeFileSync(heartbeatFile, new Date().toISOString()); } catch { /* healthcheck reporta */ }
};
touchHeartbeatFile();
const heartbeatFileTimer = setInterval(touchHeartbeatFile, 30_000);
heartbeatFileTimer.unref?.();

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
  monitoringHandle.stop();
  heartbeatHandle.stop();
  clearInterval(heartbeatFileTimer);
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
