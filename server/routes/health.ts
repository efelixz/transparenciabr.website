import type { RequestHandler } from "express";
import { getPgPool } from "../postgres/client";
import { getRedisHealth } from "../cache/redis";

export const getHealth: RequestHandler = async (_req, res) => {
  let database: "ok" | "unavailable" = "unavailable";
  try { await getPgPool().query("SELECT 1"); database = "ok"; } catch { /* não expor detalhes */ }
  const redis = await getRedisHealth();
  const healthy = database === "ok" && redis.status !== "unavailable";
  res.status(healthy ? 200 : 503).json({
    status: healthy ? "ok" : "degraded",
    application: "ok",
    database,
    redis: redis.status,
    redisRequired: redis.required,
    checkedAt: new Date().toISOString(),
  });
};
