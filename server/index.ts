import "dotenv/config";
import cors from "cors";
import express from "express";
import { handleDemo } from "./routes/demo";
import { getExploreResults, getExploreSuggestions } from "./routes/explore";
import { getIndicadores } from "./routes/indicadores";
import { getLegislativeAgenda, getLegislativeItems, getLegislativeMatter } from "./routes/legislative";
import { getPoliticianDetail, getPoliticianPhoto, getPoliticians } from "./routes/politicians";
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
  app.get("/api/politicos/:slug/foto", getPoliticianPhoto);
  app.get("/api/politicos/:slug", getPoliticianDetail);

  scheduleIndicatorRefresh();

  return app;
}
