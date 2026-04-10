import "dotenv/config";
import cors from "cors";
import express from "express";
import { handleDemo } from "./routes/demo";
import { getExploreResults, getExploreSuggestions } from "./routes/explore";
import { getIndicadores } from "./routes/indicadores";
import { getLegislativeAgenda, getLegislativeItems, getLegislativeMatter } from "./routes/legislative";
import {
  getPoliticianDetail,
  getPoliticianPhoto,
  getPoliticianResolver,
  getPoliticians,
  getPoliticianVotes,
  getPoliticianLegalEvents,
} from "./routes/politicians";
import { getCurrentElectedOffices, getElectedOfficeCoverage } from "./routes/electedOffices";
import {
  enrichSinglePolitician,
  enrichBatchPoliticians,
  enrichAllPoliticians,
  getFieldFillingStatus,
  getEnrichmentAttempts,
} from "./routes/dossier";
import { authRoutes } from "./routes/auth";
import { engagementRoutes } from "./routes/engagement";
import {
  listScandals,
  getScandalDetails,
  getScandalSections,
  getScandalGeography,
  postRefreshScandalGeography,
  getScandalLearningProgress,
  postScandalLearningProgress,
  postScandalFeatureEvent,
  getScandalFeatureMetricsRoute,
} from "./routes/scandals";
import { getPlatformHealth, postReindexScandals, getScandalSearch, getScandalFeatureMetricsSnapshotRoute } from "./routes/platform";
import {
  getCacheNamespaceVersionRoute,
  getInfraStatus,
  getCacheMetrics,
  getMissingRequiredFields,
  postBumpCacheNamespaceVersionRoute,
  postEnqueueMissingRequiredFields,
  postResetCacheMetrics,
  postRefreshProfileCache,
  postRunEnrichmentWorker,
  getAutomationJobs,
  getHealthMetrics,
  getAiSummaryMetrics,
  getSystemLogs,
} from "./routes/infra";
import { registerScoringRoutes } from "./scoring/scoring-routes";
import { scheduleScoringMaintenance } from "./scoring/scoring-maintenance";
import { scheduleIndicatorRefresh } from "./updateIndicadores";
import { processQueuedEnrichmentJobs } from "./postgres/enrichment";

function usePostgresOnlyMode() {
  return (process.env.DB_PROVIDER || "sqlite") === "postgres" && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

function setupPostgresEnrichmentWorker() {
  const provider = process.env.DB_PROVIDER || "sqlite";
  const enabled = (process.env.ENRICHMENT_WORKER_ENABLED || "false") === "true";

  if (provider !== "postgres" || !enabled) {
    return;
  }

  const intervalMs = Number(process.env.ENRICHMENT_WORKER_INTERVAL_MS || 30000);
  const batchSize = Number(process.env.ENRICHMENT_WORKER_BATCH_SIZE || 100);

  setInterval(() => {
    void processQueuedEnrichmentJobs(batchSize)
      .then((summary) => {
        if (summary.picked > 0) {
          console.log("[enrichment-worker] ciclo concluido", summary);
        }
      })
      .catch((error) => {
        console.error("[enrichment-worker] falha no ciclo:", error);
      });
  }, Math.max(intervalMs, 5000));

  console.log("[enrichment-worker] agendado", {
    interval_ms: Math.max(intervalMs, 5000),
    batch_size: batchSize,
  });
}

export function createServer() {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });
  app.get("/api/infra/status", getInfraStatus);
  app.get("/api/infra/cache/metrics", getCacheMetrics);
  app.post("/api/infra/cache/metrics/reset", postResetCacheMetrics);
  app.get("/api/infra/cache/namespace", getCacheNamespaceVersionRoute);
  app.post("/api/infra/cache/namespace/bump", postBumpCacheNamespaceVersionRoute);
  app.get("/api/infra/enrichment/missing-required", getMissingRequiredFields);
  app.post("/api/infra/enrichment/enqueue-missing", postEnqueueMissingRequiredFields);
  app.post("/api/infra/enrichment/run-worker", postRunEnrichmentWorker);
  app.post("/api/infra/profile-cache/refresh", postRefreshProfileCache);
  app.get("/api/infra/automation/jobs", getAutomationJobs);
  app.get("/api/infra/health/metrics", getHealthMetrics);
  app.get("/api/infra/ai/summary-metrics", getAiSummaryMetrics);
  app.get("/api/infra/logs", getSystemLogs);

  app.get("/api/demo", handleDemo);
  app.get("/api/explore", getExploreResults);
  app.get("/api/explore/suggestions", getExploreSuggestions);
  app.get("/api/indicadores", getIndicadores);
  app.get("/api/legislativo/materias", getLegislativeItems);
  app.get("/api/legislativo/agenda", getLegislativeAgenda);
  app.get("/api/legislativo/materias/:id", getLegislativeMatter);
  app.get("/api/politicos", getPoliticians);
  app.get("/api/politicos/resolver", getPoliticianResolver);
  app.get("/api/politicos/cargos-em-exercicio", getCurrentElectedOffices);
  app.get("/api/politicos/cobertura-exercicio", getElectedOfficeCoverage);
  app.get("/api/politicos/:slug/foto", getPoliticianPhoto);
  app.get("/api/politicos/:slug/votos", getPoliticianVotes);
  app.get("/api/politicos/:slug/alertas", getPoliticianLegalEvents);
  app.get("/api/politicos/:slug", getPoliticianDetail);
  
  // Rotas de escandalos e CPIs
  app.get("/api/scandals", listScandals);
  app.get("/api/scandals/:slug", getScandalDetails);
  app.get("/api/scandals/:slug/sections", getScandalSections);
  app.get("/api/scandals/:slug/geography", getScandalGeography);
  app.post("/api/scandals/:slug/geography/refresh", postRefreshScandalGeography);
  app.get("/api/scandals/:slug/learning-progress", getScandalLearningProgress);
  app.post("/api/scandals/:slug/learning-progress", postScandalLearningProgress);
  app.post("/api/scandals/:slug/feature-events", postScandalFeatureEvent);
  app.get("/api/scandals/:slug/feature-metrics", getScandalFeatureMetricsRoute);
  app.get("/api/platform/health", getPlatformHealth);
  app.post("/api/platform/reindex/scandals", postReindexScandals);
  app.get("/api/platform/search/scandals", getScandalSearch);
  app.get("/api/platform/metrics/scandal-features", getScandalFeatureMetricsSnapshotRoute);

  // Rotas de enriquecimento de dossiês
  app.post("/api/dossier/enrich/:slug", enrichSinglePolitician);
  app.post("/api/dossier/enrich-batch", enrichBatchPoliticians);
  app.post("/api/dossier/enrich-all", enrichAllPoliticians);
  app.get("/api/dossier/field-status", getFieldFillingStatus);
  app.get("/api/dossier/attempts/:slug", getEnrichmentAttempts);

  // Rotas de scoring de confiabilidade
  registerScoringRoutes(app);

  // Rotas de autenticação e engajamento
  app.use("/api/auth", authRoutes);
  app.use("/api/engagement", engagementRoutes);

  scheduleIndicatorRefresh();
  scheduleScoringMaintenance();
  setupPostgresEnrichmentWorker();

  return app;
}
