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
} from "./routes/politicians";
import { getCurrentElectedOffices, getElectedOfficeCoverage } from "./routes/electedOffices";
import {
  enrichSinglePolitician,
  enrichBatchPoliticians,
  enrichAllPoliticians,
  getFieldFillingStatus,
  getEnrichmentAttempts,
} from "./routes/dossier";
import { registerScoringRoutes } from "./scoring/scoring-routes";
import { scheduleScoringMaintenance } from "./scoring/scoring-maintenance";
import { prewarmPoliticianDetails, scheduleDailyPoliticianDossierRefresh } from "./politicians";
import { scheduleIndicatorRefresh } from "./updateIndicadores";

export function createServer() {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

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
  app.get("/api/politicos/:slug", getPoliticianDetail);

  // Rotas de enriquecimento de dossiês
  app.post("/api/dossier/enrich/:slug", enrichSinglePolitician);
  app.post("/api/dossier/enrich-batch", enrichBatchPoliticians);
  app.post("/api/dossier/enrich-all", enrichAllPoliticians);
  app.get("/api/dossier/field-status", getFieldFillingStatus);
  app.get("/api/dossier/attempts/:slug", getEnrichmentAttempts);

  // Rotas de scoring de confiabilidade
  registerScoringRoutes(app);

  scheduleIndicatorRefresh();
  scheduleScoringMaintenance();
  scheduleDailyPoliticianDossierRefresh();
  setTimeout(() => {
    void prewarmPoliticianDetails();
  }, 2000);

  return app;
}
