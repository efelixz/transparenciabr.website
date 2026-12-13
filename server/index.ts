import { getEconomy, getEconomyNews, getEconomyMarket } from "./routes/economy";
import { listScandalMonitoring } from "./routes/scandalMonitoring";
import { listScandalReviewQueue, updateScandalReview } from "./routes/scandalReview";
import { getHealth } from "./routes/health";
import { globalSearch } from "./routes/search";
import { listNotifications } from "./routes/notifications";
import { getOfficialProfileSnapshot } from "./routes/officialProfile";
import { getPoliticianPublicSpending } from "./routes/publicSpending";
import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { validateRedisConfig } from "./cache/redis";
import { createRateLimitStore } from "./cache/redisRateLimitStore";
import { requireAdmin, requireUser } from "./security/auth";
import { handleDemo } from "./routes/demo";
import { getExploreResults, getExploreSuggestions } from "./routes/explore";
import { getIndicadores } from "./routes/indicadores";
import { getPublicContracts } from "./routes/contracts";
import { getLegislativeAgenda, getLegislativeItems, getLegislativeMatter } from "./routes/legislative";
import {
  getPoliticianDetail,
  getPoliticianPhoto,
  getPoliticianResolver,
  getPoliticians,
  getPoliticianVotes,
  getPoliticianLegalEvents,
  getPoliticianInitial,
  getPoliticianSections,
} from "./routes/politicians";
import { handleCombustivelCidade } from "./local/combustivelRota";
import { handleTransporteCidade } from "./local/transporte";
import { getCurrentElectedOffices, getElectedOfficeCoverage } from "./routes/electedOffices";
import {
  enrichSinglePolitician,
  enrichBatchPoliticians,
  enrichAllPoliticians,
  getFieldFillingStatus,
  getEnrichmentAttempts,
} from "./routes/dossier";
import { getSupersalaries, postSimulator, postAgentAnalysis, postDossier, listDossiers, getDossierPdf, postDossierDispatch, getRevenueBaseline } from "./routes/transparencyTools";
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
import { registerRodada1Routes } from "./rodada1/routes";
import { createRodada2Router } from "./rodada2/routes";
import { createRodada3Router } from "./rodada3";
import { createPublicApiRouter, createVoteCardHandler } from "./rodada4";
import { registerLista2Rodada1Routes } from "./lista2/rodada1/routes";
import { registerBlogRoutes } from "./blog/routes";
import { registerLista2Rodada2Routes } from "./lista2/rodada2/routes";
import { registerLista2Rodada3Routes } from "./lista2/rodada3";
import { createLista2Rodada4Router } from "./lista2/rodada4";
import { registerLista3Rodada1Routes } from "./lista3/rodada1/routes";
import { registerLista3Rodada2Routes } from "./lista3/rodada2";
import { registerLista3Rodada3Routes } from "./lista3/rodada3/routes";
import { createLista3Rodada4Router } from "./lista3/rodada4";
import { registerLista4Rodada1Routes } from "./lista4/rodada1";
import { registerLista4Rodada2Routes } from "./lista4/rodada2";
import { registerLista4Rodada3Routes } from "./lista4/rodada3/routes";
import { createLista4Rodada4Router } from "./lista4/rodada4";
import { requestLogger } from "./lista5/rodada4/logger";
import { createLista5Rodada4Router } from "./lista5/rodada4/routes";
import { cacheApiPadrao } from "./lista5/rodada1/cacheHttp";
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
  getAiSummariesModerationQueue,
  patchAiSummaryModeration,
  getSystemLogs,
} from "./routes/infra";
import {
  getBackfillStatus,
  getBackfillFieldCoverage,
  postRunBackfillAll,
  postRunBackfillSingle,
  postStopBackfill,
} from "./routes/backfill";
import { registerScoringRoutes } from "./scoring/scoring-routes";
import { scheduleScoringMaintenance } from "./scoring/scoring-maintenance";
import { scheduleIndicatorRefresh } from "./updateIndicadores";
import { processQueuedEnrichmentJobs } from "./postgres/enrichment";

function usePostgresOnlyMode() {
  return (process.env.DB_PROVIDER || "postgres") === "postgres" && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

export function validateProductionSecurityConfig() {
  if (process.env.NODE_ENV !== "production") return;
  const problems: string[] = [];
  if (!process.env.CPF_HASH_SECRET || process.env.CPF_HASH_SECRET.includes("change-this")) problems.push("CPF_HASH_SECRET");
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL && (!process.env.POSTGRES_PASSWORD || process.env.POSTGRES_PASSWORD === "transbrasil")) problems.push("DATABASE_URL/POSTGRES_PASSWORD");
  if (process.env.NEO4J_ENABLED === "true" && (!process.env.NEO4J_PASSWORD || process.env.NEO4J_PASSWORD === "neo4j")) problems.push("NEO4J_PASSWORD");
  for (const problem of validateRedisConfig()) problems.push(problem);
  if (problems.length > 0) throw new Error(`Configuração insegura de produção: ${problems.join(", ")}`);
}

function setupPostgresEnrichmentWorker() {
  const provider = process.env.DB_PROVIDER || "postgres";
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
  validateProductionSecurityConfig();
  const app = express();

  app.set("trust proxy", 1);
  // Lista 5 item 19: log JSON em stdout com request-id, sem dado pessoal.
  app.use(requestLogger());
  app.disable("x-powered-by");
  if (process.env.NODE_ENV === "production") {
    app.use((req, res, next) => {
      const proto = req.headers["x-forwarded-proto"];
      const host = req.headers.host;
      if (proto === "http" && host && req.path !== "/api/health" && req.path !== "/api/ping") {
        res.redirect(301, `https://${host}${req.originalUrl}`);
        return;
      }
      next();
    });
  }
  app.use(helmet({ contentSecurityPolicy: process.env.NODE_ENV === "production" ? {
    directives: {
      "img-src": ["'self'", "data:", "https:"],
      "connect-src": ["'self'", "https://servicodados.ibge.gov.br", "https://dadosabertos.camara.leg.br", "https://legis.senado.leg.br", "https://api.bcb.gov.br"],
      "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      "font-src": ["'self'", "https://fonts.gstatic.com"],
      "upgrade-insecure-requests": [],
    },
  } : false }));
  const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:8080")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const isSameOrigin = (req: express.Request, origin: string) => {
    const host = req.headers.host;
    if (!host) return false;
    const expectedProto = process.env.NODE_ENV === "production" ? "https" : (req.protocol || "http");
    return origin === `${expectedProto}://${host}` || (process.env.NODE_ENV !== "production" && origin === `http://${host}`);
  };
  app.use(cors({
    origin(origin, callback) {
      // Permite chamadas sem Origin (health checks, curl e SSR) e bloqueia
      // navegadores que não estejam explicitamente configurados.
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-User-Id"],
    credentials: false,
    maxAge: 600,
  }));
  app.use("/api", (req, res, next) => {
    const stateChanging = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
    const hasSessionCookie = /(?:^|;\s*)transparencia_session=[a-f0-9]{64}(?:;|$)/.test(req.headers.cookie || "");
    const origin = req.headers.origin;
    if (stateChanging && hasSessionCookie && origin && !allowedOrigins.includes(origin) && !isSameOrigin(req, origin)) {
      res.status(403).json({ error: "Origem não autorizada para esta operação." });
      return;
    }
    next();
  });
  // Lista 5 Rodada 1 (item 5): API nunca cacheada por engano — padrão
  // no-store; handler público declara o próprio Cache-Control e sobrescreve.
  app.use("/api", cacheApiPadrao);
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));
  const authMutationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false, store: createRateLimitStore("auth") });
  app.use("/api/auth", (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD") {
      next();
      return;
    }
    authMutationLimiter(req, res, next);
  });
  app.use("/api", rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false, store: createRateLimitStore("api") }));
  app.use("/api", (req, res, next) => {
    const administrative = /^\/(infra|dossier|backfill)(\/|$)/.test(req.path)
      || /^\/admin\/escandalos(\/|$)/.test(req.path)
      || /^\/notificacoes(\/|$)/.test(req.path)
      || /^\/platform\/(reindex|metrics)(\/|$)/.test(req.path)
      || /^\/scoring\//.test(req.path) && req.method !== "GET"
      || /\/score\/recalculate$/.test(req.path)
      || /\/geography\/refresh$/.test(req.path);
    if (administrative) { void requireAdmin(req, res, next); return; }
    if (/\/learning-progress$/.test(req.path)) { void requireUser(req, res, next); return; }
    next();
  });

  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });
  app.get("/api/health", getHealth);
  app.get("/api/busca", globalSearch);
  app.get("/api/notificacoes", listNotifications);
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
  app.get("/api/infra/ai/summaries", getAiSummariesModerationQueue);
  app.patch("/api/infra/ai/summaries/:slug", patchAiSummaryModeration);
  app.get("/api/infra/logs", getSystemLogs);
  app.get("/api/backfill/status", getBackfillStatus);
  app.get("/api/backfill/field-coverage", getBackfillFieldCoverage);
  app.post("/api/backfill/run-all", postRunBackfillAll);
  app.post("/api/backfill/run-single/:slug", postRunBackfillSingle);
  app.post("/api/backfill/stop", postStopBackfill);

  if (process.env.NODE_ENV !== "production") {
    app.get("/api/demo", handleDemo);
  }
  app.get("/api/explore", getExploreResults);
  app.get("/api/explore/suggestions", getExploreSuggestions);
  app.get("/api/indicadores", getIndicadores);
  app.get("/api/economia", getEconomy);
  app.get("/api/economia/noticias", getEconomyNews);
  app.get("/api/economia/mercado", getEconomyMarket);
  app.get("/api/escandalos/monitoramento", listScandalMonitoring);
  app.get("/api/admin/escandalos/revisao", listScandalReviewQueue);
  app.patch("/api/admin/escandalos/revisao/:id", updateScandalReview);
  app.get("/api/contratos", getPublicContracts);
  app.get("/api/local/combustivel", handleCombustivelCidade);
  app.get("/api/local/transporte", handleTransporteCidade);
  app.get("/api/supersalarios", getSupersalaries);
  app.post("/api/simulador", postSimulator);
  app.get("/api/fiscal/receita-base", getRevenueBaseline);
  app.post("/api/agentes/analise", requireAdmin, postAgentAnalysis);
  app.get("/api/dossies", requireAdmin, listDossiers);
  app.post("/api/dossies", requireAdmin, postDossier);
  app.get("/api/dossies/:id/pdf", requireAdmin, getDossierPdf);
  app.post("/api/dossies/:id/envios", requireAdmin, postDossierDispatch);
  app.get("/api/legislativo/materias", getLegislativeItems);
  app.get("/api/legislativo/agenda", getLegislativeAgenda);
  app.get("/api/legislativo/materias/:id", getLegislativeMatter);
  app.get("/api/politicos", getPoliticians);
  app.get("/api/politicos/resolver", getPoliticianResolver);
  app.get("/api/politicos/cargos-em-exercicio", getCurrentElectedOffices);
  app.get("/api/politicos/cobertura-exercicio", getElectedOfficeCoverage);
  app.get("/api/politicos/:slug/evidencias", getOfficialProfileSnapshot);
  app.get("/api/politicos/:slug/foto", getPoliticianPhoto);
  app.get("/api/politicos/:slug/votos", getPoliticianVotes);
  app.get("/api/politicos/:slug/alertas", getPoliticianLegalEvents);
  app.get("/api/politicos/:slug/initial", getPoliticianInitial);
  app.get("/api/politicos/:slug/sections", getPoliticianSections);
  app.get("/api/politicos/:slug/gastos-publicos", getPoliticianPublicSpending);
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

  // 20 melhorias (rodadas 1-4): sem loaders/importadores ligados, as rotas
  // respondem lacuna explícita em vez de dado inventado. Correção cidadã
  // aguarda store Postgres + revisor; API pública aguarda datasets reais.
  registerRodada1Routes(app);
  app.use("/api", createRodada2Router());
  app.use("/api/rodada3", createRodada3Router());
  app.use("/api/publico/v1", createPublicApiRouter({ datasets: [] }));
  app.get("/api/como-votou.svg", createVoteCardHandler(async () => null));

  // Segunda lista de 20 melhorias (rodadas 1-4): sem loaders ligados, as
  // leituras respondem lacuna explícita; simulação/cálculo puro funciona.
  // Nenhum número chega ao cidadão antes de importação oficial + verificação.
  registerBlogRoutes(app);
  registerLista2Rodada1Routes(app);
  registerLista2Rodada2Routes(app);
  registerLista2Rodada3Routes(app);
  app.use("/api/lista2/rodada4", createLista2Rodada4Router());

  // Terceira lista de 20 melhorias (rodadas 1-4): sem loaders ligados, as
  // leituras respondem lacuna explícita; cálculo/simulação puros funcionam;
  // nenhum envio externo e nenhuma escrita pública de zeladoria/newsletter.
  registerLista3Rodada1Routes(app);
  registerLista3Rodada2Routes(app);
  registerLista3Rodada3Routes(app);
  app.use("/api/lista3/rodada4", createLista3Rodada4Router());

  // Quarta lista de 20 melhorias (rodadas 1-4): sem loaders ligados, as
  // leituras respondem lacuna explícita; cálculo puro funciona; nenhum
  // envio externo e nenhuma escrita pública sem moderação/gate.
  registerLista4Rodada1Routes(app);
  registerLista4Rodada2Routes(app);
  registerLista4Rodada3Routes(app);
  app.use("/api/lista4/rodada4", createLista4Rodada4Router());

  // Lista 5 rodada 4 (operação): relatórios de importação no admin
  // (item 17); health profundo estende /api/health (item 16).
  app.use("/api", createLista5Rodada4Router());

  // Rotas de scoring de confiabilidade
  registerScoringRoutes(app);

  // Rotas de autenticação e engajamento
  app.use("/api/auth", authRoutes);
  app.use("/api/engagement", engagementRoutes);

  if (
    process.env.ECONOMY_WORKER_ENABLED !== "false" &&
    process.env.NODE_ENV !== "test" &&
    process.env.VITEST !== "true"
  ) {
    scheduleIndicatorRefresh();
  }
  scheduleScoringMaintenance();
  setupPostgresEnrichmentWorker();

  app.use((error: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    // Não registrar mensagens de provedores externos, URLs assinadas ou credenciais.
    const fields = { name: error?.name, code: error?.code, type: error?.type };
    if (req.log) req.log.error("request_failed", fields);
    else console.error("[api] request failed", fields);
    const status = error?.type === "entity.too.large" ? 413 : error instanceof SyntaxError ? 400 : 500;
    res.status(status).json({ error: status === 500 ? "Erro interno do servidor." : "Requisição inválida." });
  });

  return app;
}
