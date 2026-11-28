import type { RequestHandler } from "express";
import { getPgPool } from "../postgres/client";

export const getHealth: RequestHandler = async (_req, res) => {
  let database: "ok" | "unavailable" = "unavailable";
  try { await getPgPool().query("SELECT 1"); database = "ok"; } catch { /* não expor detalhes */ }
  const healthy = database === "ok";
  res.status(healthy ? 200 : 503).json({ status: healthy ? "ok" : "degraded", application: "ok", database, checkedAt: new Date().toISOString() });
};
