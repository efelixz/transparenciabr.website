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
import { hasSessionCookie, requireAdmin, requireUser, sessionUser } from "./security/auth";
import { PERMISSIONS_POLICY, resolveHttpsRedirectTarget } from "./security/httpHardening";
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
import { registerLista50Rodada2Routes } from "./lista50/rodada2";
import { registerLista50Rodada3Routes } from "./lista50/rodada3/rotas";
import { registerLista50Rodada4Routes } from "./lista50/rodada4/routes";
import { createLista50Rodada5Router } from "./lista50/rodada5";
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
import { createFilasRouter } from "./routes/filas";
import {
  createPgAlertasStore,
  createPgPromessasStore,
  createPgZeladoriaStore,
} from "./postgres/queueStores";
import { resumirZeladoriaPublico } from "./lista3/rodada4/zeladoria";
import { createPublicDatasets } from "./postgres/publicDatasets";
import { SlidingWindowRateLimiter } from "./rodada4/correction";
import { chaveRateLimit } from "./routes/filas";

function usePostgresOnlyMode() {
  return (process.env.DB_PROVIDER || "postgres") === "postgres" && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

export function validateProductionSecurityConfig() {
  if (process.env.NODE_ENV !== "production") return;
  const problems: string[] = [];
  const cpfSecret = process.env.CPF_HASH_SECRET || "";
  if (cpfSecret.length < 32 || /change-this|change-me|development-|placeholder/i.test(cpfSecret)) {
    problems.push("CPF_HASH_SECRET (mínimo 32 caracteres, sem placeholder)");
  }
  const defaultPasswordInUrl = [process.env.DATABASE_URL, process.env.POSTGRES_URL].some((value) => {
    if (!value) return false;
    try { return decodeURIComponent(new URL(value).password) === "transbrasil"; } catch { return false; }
  });
  if (defaultPasswordInUrl || (!process.env.DATABASE_URL && !process.env.POSTGRES_URL && (!process.env.POSTGRES_PASSWORD || process.env.POSTGRES_PASSWORD === "transbrasil"))) problems.push("DATABASE_URL/POSTGRES_PASSWORD");
  if (process.env.NEO4J_ENABLED === "true" && (!process.env.NEO4J_PASSWORD || process.env.NEO4J_PASSWORD === "neo4j")) problems.push("NEO4J_PASSWORD");
  // Sem origem https configurada, links de recuperação e CSRF/CORS
  // dependeriam do Host da requisição: falhar fechado na subida.
  const corsOrigins = (process.env.CORS_ORIGINS || "").split(",").map((v) => v.trim()).filter(Boolean);
  if (corsOrigins.length === 0 || corsOrigins.some((origin) => !/^https:\/\/[^/]+\/?$/i.test(origin))) {
    problems.push("CORS_ORIGINS (origens https:// do site, sem curinga)");
  }
  if (process.env.ENABLE_DEMO_DATA === "true") problems.push("ENABLE_DEMO_DATA (dados de demonstração em produção)");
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

  // Trava de sobreposição (igual ao worker dedicado): ciclo que passa do
  // intervalo não pode empilhar outro processando a mesma fila.
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    void processQueuedEnrichmentJobs(batchSize)
      .then((summary) => {
        if (summary.picked > 0) {
          console.log("[enrichment-worker] ciclo concluido", summary);
        }
      })
      .catch((error) => {
        // Só nome/código: mensagem de provedor pode trazer URL/credencial.
        console.error("[enrichment-worker] falha no ciclo:", {
          name: error instanceof Error ? error.name : "Error",
          code: (error as { code?: unknown })?.code ?? null,
        });
      })
      .finally(() => {
        running = false;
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

  // Quantos proxies reversos confiáveis há na frente (Coolify/Heroku: 1).
  // Se o app for exposto direto, defina TRUST_PROXY_HOPS=0, senão
  // X-Forwarded-For forjado contorna rate limit e bloqueio de login.
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
  app.set("trust proxy", Number.isInteger(trustProxyHops) && trustProxyHops >= 0 && trustProxyHops <= 5 ? trustProxyHops : 1);
  // Rotas diferenciam maiúsculas: sem isso, /api/INFRA/... casava com o
  // handler administrativo mas escapava do gate (regex case-sensitive).
  app.enable("case sensitive routing");
  // Lista 5 item 19: log JSON em stdout com request-id, sem dado pessoal.
  app.use(requestLogger());
  app.disable("x-powered-by");
  // Headers de segurança antes de qualquer resposta (inclusive redirect):
  // CSP (produção), anti-frame, HSTS, nosniff e referrer-policy do helmet,
  // mais Permissions-Policy, que o helmet não emite.
  app.use(helmet({ contentSecurityPolicy: process.env.NODE_ENV === "production" ? {
    directives: {
      "img-src": ["'self'", "data:", "https:"],
      "connect-src": ["'self'", "https://servicodados.ibge.gov.br", "https://dadosabertos.camara.leg.br", "https://legis.senado.leg.br", "https://api.bcb.gov.br"],
      "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      "font-src": ["'self'", "https://fonts.gstatic.com"],
      "upgrade-insecure-requests": [],
    },
  } : false }));
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", PERMISSIONS_POLICY);
    next();
  });
  if (process.env.NODE_ENV === "production") {
    app.use((req, res, next) => {
      const proto = req.headers["x-forwarded-proto"];
      if (proto === "http" && req.path !== "/api/health" && req.path !== "/api/ready" && req.path !== "/api/ping") {
        // Host fora da allowlist não vira Location (open redirect).
        const target = resolveHttpsRedirectTarget(req.headers.host, req.originalUrl);
        if (target) {
          res.redirect(301, target);
          return;
        }
      }
      next();
    });
  }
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
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: false,
    maxAge: 600,
  }));
  app.use("/api", (req, res, next) => {
    const stateChanging = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
    if (!stateChanging) { next(); return; }
    const origin = req.headers.origin;
    const originAllowed = origin !== undefined && (allowedOrigins.includes(origin) || isSameOrigin(req, origin));
    // Cross-origin nunca escreve (inclui login CSRF, antes de haver cookie);
    // com cookie de sessão, escrita sem Origin também é recusada —
    // navegador legítimo sempre manda Origin em escrita same-origin.
    // Cliente servidor-a-servidor sem cookie (Bearer) segue sem Origin.
    if (
      req.headers["sec-fetch-site"] === "cross-site"
      || (origin !== undefined && !originAllowed)
      || (origin === undefined && hasSessionCookie(req))
    ) {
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
    // /i em tudo: o gate não pode depender da caixa do caminho.
    const administrative = /^\/(infra|dossier|backfill)(\/|$)/i.test(req.path)
      || /^\/admin(\/|$)/i.test(req.path)
      || /^\/notificacoes(\/|$)/i.test(req.path)
      || /^\/platform\/(reindex|metrics)(\/|$)/i.test(req.path)
      || /^\/scoring\//i.test(req.path) && req.method !== "GET"
      || /\/score\/recalculate$/i.test(req.path)
      || /\/geography\/refresh$/i.test(req.path);
    if (administrative) { void requireAdmin(req, res, next); return; }
    if (/\/learning-progress$/i.test(req.path)) { void requireUser(req, res, next); return; }
    next();
  });

  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });
  app.get("/api/health", getHealth);
  // Readiness para o Coolify/balanceador: mesmo veredito do health
  // (503 só em falha crítica: banco ou Redis obrigatório fora).
  // /api/ping segue sendo liveness puro do processo.
  app.get("/api/ready", getHealth);
  app.get("/api/busca", globalSearch);
  app.get("/api/notificacoes", requireAdmin, listNotifications);
  app.get("/api/infra/status", requireAdmin, getInfraStatus);
  app.get("/api/infra/cache/metrics", requireAdmin, getCacheMetrics);
  app.post("/api/infra/cache/metrics/reset", requireAdmin, postResetCacheMetrics);
  app.get("/api/infra/cache/namespace", requireAdmin, getCacheNamespaceVersionRoute);
  app.post("/api/infra/cache/namespace/bump", requireAdmin, postBumpCacheNamespaceVersionRoute);
  app.get("/api/infra/enrichment/missing-required", requireAdmin, getMissingRequiredFields);
  app.post("/api/infra/enrichment/enqueue-missing", requireAdmin, postEnqueueMissingRequiredFields);
  app.post("/api/infra/enrichment/run-worker", requireAdmin, postRunEnrichmentWorker);
  app.post("/api/infra/profile-cache/refresh", requireAdmin, postRefreshProfileCache);
  app.get("/api/infra/automation/jobs", requireAdmin, getAutomationJobs);
  app.get("/api/infra/health/metrics", requireAdmin, getHealthMetrics);
  app.get("/api/infra/ai/summary-metrics", requireAdmin, getAiSummaryMetrics);
  app.get("/api/infra/ai/summaries", requireAdmin, getAiSummariesModerationQueue);
  app.patch("/api/infra/ai/summaries/:slug", requireAdmin, patchAiSummaryModeration);
  app.get("/api/infra/logs", requireAdmin, getSystemLogs);
  app.get("/api/backfill/status", requireAdmin, getBackfillStatus);
  app.get("/api/backfill/field-coverage", requireAdmin, getBackfillFieldCoverage);
  app.post("/api/backfill/run-all", requireAdmin, postRunBackfillAll);
  app.post("/api/backfill/run-single/:slug", requireAdmin, postRunBackfillSingle);
  app.post("/api/backfill/stop", requireAdmin, postStopBackfill);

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
  app.get("/api/admin/escandalos/revisao", requireAdmin, listScandalReviewQueue);
  app.patch("/api/admin/escandalos/revisao/:id", requireAdmin, updateScandalReview);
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
  app.post("/api/scandals/:slug/geography/refresh", requireAdmin, postRefreshScandalGeography);
  app.get("/api/scandals/:slug/learning-progress", requireUser, getScandalLearningProgress);
  app.post("/api/scandals/:slug/learning-progress", requireUser, postScandalLearningProgress);
  app.post("/api/scandals/:slug/feature-events", postScandalFeatureEvent);
  app.get("/api/scandals/:slug/feature-metrics", getScandalFeatureMetricsRoute);
  app.get("/api/platform/health", getPlatformHealth);
  app.post("/api/platform/reindex/scandals", requireAdmin, postReindexScandals);
  app.get("/api/platform/search/scandals", getScandalSearch);
  app.get("/api/platform/metrics/scandal-features", requireAdmin, getScandalFeatureMetricsSnapshotRoute);

  // Rotas de enriquecimento de dossiês
  app.post("/api/dossier/enrich/:slug", requireAdmin, enrichSinglePolitician);
  app.post("/api/dossier/enrich-batch", requireAdmin, enrichBatchPoliticians);
  app.post("/api/dossier/enrich-all", requireAdmin, enrichAllPoliticians);
  app.get("/api/dossier/field-status", requireAdmin, getFieldFillingStatus);
  app.get("/api/dossier/attempts/:slug", requireAdmin, getEnrichmentAttempts);

  // 20 melhorias (rodadas 1-4): sem loaders/importadores ligados, as rotas
  // de leitura respondem lacuna explícita em vez de dado inventado. API
  // pública aguarda datasets reais ligados.
  registerRodada1Routes(app);
  // Backend completo pré-Coolify: promessas e alertas internos leem/gravam
  // no Postgres (queueStores); escrita pública de correção/zeladoria/
  // newsletter fica atrás de flag (ver routes/filas.ts), revisão só admin.
  app.use("/api", createRodada2Router({
    promessasPorSlug: (slug) => createPgPromessasStore().listarPorSlug(slug),
  }));
  app.use("/api/rodada3", createRodada3Router({
    alertas: {
      store: createPgAlertasStore(),
      resolverUsuario: async (req) => (await sessionUser(req))?.id ?? null,
    },
  }));
  app.use("/api", createFilasRouter());
  app.use("/api/publico/v1", createPublicApiRouter({
    datasets: createPublicDatasets(),
    limiter: new SlidingWindowRateLimiter(120, 60 * 1000),
    rateLimitKey: chaveRateLimit,
  }));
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
  app.use("/api/lista3/rodada4", createLista3Rodada4Router({
    // Resumo público é só agregado da fila persistida (sem dado pessoal).
    carregarResumoZeladoria: async () =>
      resumirZeladoriaPublico(await createPgZeladoriaStore().listAll(1000)),
  }));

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

  // Lista 50 (rodadas 2-5): leituras com lacuna honesta sem loaders;
  // fila de revisão gated; nenhum envio externo; gate editorial intacto.
  registerLista50Rodada2Routes(app);
  registerLista50Rodada3Routes(app);
  registerLista50Rodada4Routes(app, { requireAdmin });
  app.use("/api/lista50/rodada5", createLista50Rodada5Router());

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
