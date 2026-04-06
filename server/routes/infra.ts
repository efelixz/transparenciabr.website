import { RequestHandler } from "express";
import { pingPostgres } from "../postgres/client";
import {
  bumpCacheNamespaceVersion,
  getCacheNamespaceVersion,
  isRedisEnabled,
  pingRedis,
} from "../cache/redis";
import { getCacheMetricsSnapshot, resetCacheMetrics } from "../cache/cacheMetrics";
import {
  enqueueMissingRequiredFields,
  listMissingRequiredFields,
  processQueuedEnrichmentJobs,
  refreshProfileCache,
} from "../postgres/enrichment";
import { enqueuePhotoSearchJobs, processQueuedPhotoSearchJobs } from "../postgres/photoSearchPipeline";

function getDatabaseProvider() {
  return process.env.DB_PROVIDER || "postgres";
}

export const getInfraStatus: RequestHandler = async (_req, res) => {
  const provider = getDatabaseProvider();
  const redisEnabled = isRedisEnabled();

  let postgres: { ok: boolean; now: string | null; error: string | null } | null = null;
  let redis: { enabled: boolean; ok: boolean; pong: string | null; error: string | null };

  if (provider === "postgres") {
    try {
      const now = await pingPostgres();
      postgres = {
        ok: true,
        now: now ? new Date(now).toISOString() : null,
        error: null,
      };
    } catch (error) {
      postgres = {
        ok: false,
        now: null,
        error: error instanceof Error ? error.message : "Erro desconhecido ao conectar no PostgreSQL",
      };
    }
  }

  try {
    const pongResult = await pingRedis();
    const pong = pongResult === null ? null : String(pongResult);
    redis = {
      enabled: redisEnabled,
      ok: redisEnabled ? pong === "PONG" : true,
      pong,
      error: null,
    };
  } catch (error) {
    redis = {
      enabled: redisEnabled,
      ok: false,
      pong: null,
      error: error instanceof Error ? error.message : "Erro desconhecido ao conectar no Redis",
    };
  }

  res.json({
    app: "transbrasil",
    databaseProvider: provider,
    postgres,
    redis,
    now: new Date().toISOString(),
  });
};

function requirePostgresProvider(res: Parameters<RequestHandler>[1]) {
  const provider = getDatabaseProvider();
  if (provider !== "postgres") {
    res.status(400).json({
      error: "Operacao disponivel apenas quando DB_PROVIDER=postgres",
      databaseProvider: provider,
    });
    return false;
  }

  return true;
}

export const getMissingRequiredFields: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const limit = Number(req.query.limit || 200);

  try {
    const rows = await listMissingRequiredFields(limit);
    res.json({
      total: rows.length,
      items: rows,
      limit,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Falha ao listar campos obrigatorios faltantes",
    });
  }
};

export const postEnqueueMissingRequiredFields: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const limit = Number(req.body?.limit || req.query.limit || 2000);

  try {
    const inserted = await enqueueMissingRequiredFields(limit);
    res.json({
      queued: inserted,
      limit,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Falha ao enfileirar campos obrigatorios faltantes",
    });
  }
};

export const postRefreshProfileCache: RequestHandler = async (_req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  try {
    const mode = await refreshProfileCache();
    res.json({
      refreshed: true,
      mode,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Falha ao atualizar cache de perfil",
    });
  }
};

export const postRunEnrichmentWorker: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const batchSize = Number(req.body?.batchSize || req.query.batchSize || 100);

  try {
    const summary = await processQueuedEnrichmentJobs(batchSize);
    res.json({
      batchSize,
      summary,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Falha ao executar enrichment worker",
    });
  }
};

export const postEnqueuePhotoSearchJobs: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const limit = Number(req.body?.limit || req.query.limit || 2000);

  try {
    const queued = await enqueuePhotoSearchJobs(limit);
    res.json({ queued, limit });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Falha ao enfileirar jobs de foto",
    });
  }
};

export const postRunPhotoSearchWorker: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const batchSize = Number(req.body?.batchSize || req.query.batchSize || 100);

  try {
    const summary = await processQueuedPhotoSearchJobs(batchSize);
    res.json({ batchSize, summary });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Falha ao executar worker de foto",
    });
  }
};

export const getCacheMetrics: RequestHandler = async (_req, res) => {
  const metrics = getCacheMetricsSnapshot();
  res.json(metrics);
};

export const postResetCacheMetrics: RequestHandler = async (_req, res) => {
  resetCacheMetrics();
  res.json({
    reset: true,
    now: new Date().toISOString(),
  });
};

function parseNamespace(raw: unknown) {
  const value = String(raw || "").trim().toLowerCase();
  if (!value) {
    return null;
  }

  if (!/^[a-z0-9:_-]{2,64}$/.test(value)) {
    return null;
  }

  return value;
}

export const getCacheNamespaceVersionRoute: RequestHandler = async (req, res) => {
  const namespace = parseNamespace(req.query.namespace);
  if (!namespace) {
    res.status(400).json({
      error: "namespace invalido. Use 2-64 caracteres [a-z0-9:_-]",
    });
    return;
  }

  const version = await getCacheNamespaceVersion(namespace);
  res.json({
    namespace,
    version,
  });
};

export const postBumpCacheNamespaceVersionRoute: RequestHandler = async (req, res) => {
  const rawNamespaces = req.body?.namespaces ?? req.query.namespaces;
  const namespacesFromList = Array.isArray(rawNamespaces)
    ? rawNamespaces.map((item) => parseNamespace(item)).filter(Boolean)
    : typeof rawNamespaces === "string"
      ? rawNamespaces
          .split(",")
          .map((item) => parseNamespace(item))
          .filter(Boolean)
      : [];

  const namespaceSingle = parseNamespace(req.body?.namespace ?? req.query.namespace);
  const namespaces = namespacesFromList.length > 0
    ? [...new Set(namespacesFromList)]
    : namespaceSingle
      ? [namespaceSingle]
      : [];

  if (namespaces.length === 0) {
    res.status(400).json({
      error:
        "namespace invalido. Use namespace=... ou namespaces=a,b com 2-64 caracteres [a-z0-9:_-]",
    });
    return;
  }

  const bumped = await Promise.all(
    namespaces.map(async (namespace) => ({
      namespace,
      version: await bumpCacheNamespaceVersion(namespace),
    })),
  );

  res.json({
    bumped: bumped.length,
    items: bumped,
  });
};
