import type { RequestHandler } from "express";
import { getPgPool } from "../postgres/client";
import { getRedisHealth } from "../cache/redis";
import { collectDeepHealth } from "../lista5/rodada4/health";

/**
 * GET /api/health — contrato original (status/application/database/redis/
 * redisRequired/checkedAt) + bloco `checks` profundo (Lista 5, item 16):
 * latência do banco, Redis, heartbeat do worker e idade dos dados.
 * HTTP 503 só em falha crítica; degradado (worker/dado velho) responde
 * 200 com status "degraded" e `degradedReasons`. Sem segredo/URL aqui.
 */
export const getHealth: RequestHandler = async (_req, res) => {
  const health = await collectDeepHealth({
    query: async (sql) => (await getPgPool().query(sql)).rows as Array<Record<string, unknown>>,
    redisHealth: getRedisHealth,
  });
  const { critical, ...body } = health;
  res.status(critical ? 503 : 200).json(body);
};
