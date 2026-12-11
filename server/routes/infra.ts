import { RequestHandler } from "express";
import { z } from "zod";
import { pingPostgres } from "../postgres/client";
import {
  bumpCacheNamespaceVersion,
  getCacheNamespaceVersion,
  isRedisEnabled,
  pingRedis,
} from "../cache/redis";
import { getCacheMetricsSnapshot, resetCacheMetrics } from "../cache/cacheMetrics";
import {
  listMissingRequiredFields,
  enqueueMissingRequiredFields,
  processQueuedEnrichmentJobs,
  refreshProfileCache,
} from "../postgres/enrichment";
import { launchTrackedWorker } from "../postgres/trackedWorker";
import { assertDataJudReady, DataJudNotReadyError, importDataJudEvents } from "../postgres/importDataJud";
import { importPncpContracts } from "../postgres/importPncpData";
import { enqueuePhotoSearchJobs, processQueuedPhotoSearchJobs } from "../postgres/photoSearchPipeline";
import { getPgPool } from "../postgres/client";
import { safeErrorMessage } from "../security/errors";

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
        error: safeErrorMessage(error, "Falha ao conectar no PostgreSQL."),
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
      error: safeErrorMessage(error, "Falha ao conectar no Redis."),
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
      error: safeErrorMessage(error, "Falha ao listar campos obrigatórios faltantes."),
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
      error: safeErrorMessage(error, "Falha ao enfileirar campos obrigatórios faltantes."),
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
      error: safeErrorMessage(error, "Falha ao atualizar cache de perfil."),
    });
  }
};

export const postRunEnrichmentWorker: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const batchSize = Number(req.body?.batchSize || req.query.batchSize || 100);

  try {
    const worker = req.body?.worker;
    if (worker !== undefined && !["pncp", "datajud"].includes(worker)) {
      res.status(422).json({ error: "Este coletor ainda não possui execução monitorada no painel. Nenhum trabalho diferente foi iniciado." });
      return;
    }
    if (worker === "pncp" || worker === "datajud") {
      try {
        if (worker === "datajud") await assertDataJudReady();
      } catch (error) {
        if (error instanceof DataJudNotReadyError) {
          await getPgPool().query("UPDATE automation_jobs SET status='error',last_error_message=$2 WHERE id=$1", [worker,error.message]);
          res.status(422).json({ error: error.message });
          return;
        }
        throw error;
      }
      const launched = await launchTrackedWorker(worker, worker === "pncp" ? () => importPncpContracts() : importDataJudEvents);
      if (!launched) { res.status(409).json({ error: "Este coletor já está em execução." }); return; }
      res.status(202).json({ accepted: true, worker, message: "Coleta iniciada. O resultado será atualizado na lista de trabalhos." });
      return;
    }
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1000) {
      res.status(400).json({ error: "batchSize deve ser um inteiro de 1 a 1000." }); return;
    }

    const summary = await processQueuedEnrichmentJobs(batchSize);
    res.json({
      batchSize,
      summary,
    });
  } catch (error) {
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao executar enrichment worker."),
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
      error: safeErrorMessage(error, "Falha ao enfileirar jobs de foto."),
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
      error: safeErrorMessage(error, "Falha ao executar worker de foto."),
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

function toNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export const getAiSummaryMetrics: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const limitRaw = Number(req.query.limit || 500);
  const limit = Math.max(10, Math.min(5000, Number.isFinite(limitRaw) ? limitRaw : 500));

  try {
    const pool = getPgPool();
    const result = await pool.query(
      `
        SELECT
          slug,
          updated_at,
          detail_json -> 'ai_summary_meta' AS summary_meta,
          detail_json -> 'ai_connections_report_meta' AS connections_meta
        FROM politicians
        WHERE detail_json ? 'ai_summary_meta' OR detail_json ? 'ai_connections_report_meta'
        ORDER BY updated_at DESC NULLS LAST
        LIMIT $1
      `,
      [limit],
    );

    const summaryLatencies: number[] = [];
    const summaryQualityScores: number[] = [];
    let summaryFallbackCount = 0;
    let summaryCostTotal = 0;
    let summarySamples = 0;

    const connectionsLatencies: number[] = [];
    let connectionsFallbackCount = 0;
    let connectionsCostTotal = 0;
    let connectionsSamples = 0;

    for (const row of result.rows) {
      const summaryMeta = row.summary_meta as Record<string, unknown> | null;
      if (summaryMeta && typeof summaryMeta === "object") {
        summarySamples += 1;
        const latency = toNumber(summaryMeta.latencyMs);
        const quality = toNumber(summaryMeta.qualityScore);
        const cost = toNumber(summaryMeta.costUsdEstimate);
        const fallbackUsed = Boolean(summaryMeta.fallbackUsed);

        if (latency !== null) summaryLatencies.push(latency);
        if (quality !== null) summaryQualityScores.push(quality);
        if (cost !== null) summaryCostTotal += cost;
        if (fallbackUsed) summaryFallbackCount += 1;
      }

      const connectionsMeta = row.connections_meta as Record<string, unknown> | null;
      if (connectionsMeta && typeof connectionsMeta === "object") {
        connectionsSamples += 1;
        const latency = toNumber(connectionsMeta.latencyMs);
        const cost = toNumber(connectionsMeta.costUsdEstimate);
        const fallbackUsed = Boolean(connectionsMeta.fallbackUsed);

        if (latency !== null) connectionsLatencies.push(latency);
        if (cost !== null) connectionsCostTotal += cost;
        if (fallbackUsed) connectionsFallbackCount += 1;
      }
    }

    const avgQuality =
      summaryQualityScores.length > 0
        ? Number((summaryQualityScores.reduce((acc, cur) => acc + cur, 0) / summaryQualityScores.length).toFixed(2))
        : null;

    res.json({
      window: {
        rowsAnalyzed: result.rows.length,
        limit,
        generatedAt: new Date().toISOString(),
      },
      summaryNarrative: {
        samples: summarySamples,
        fallbackRatePercent:
          summarySamples > 0 ? Number(((summaryFallbackCount / summarySamples) * 100).toFixed(2)) : null,
        quality: {
          avgScore: avgQuality,
          samples: summaryQualityScores.length,
        },
        latencyMs: {
          p50: percentile(summaryLatencies, 50),
          p95: percentile(summaryLatencies, 95),
          p99: percentile(summaryLatencies, 99),
          samples: summaryLatencies.length,
        },
        estimatedCostUsd: {
          total: Number(summaryCostTotal.toFixed(6)),
          avgPerGeneration:
            summarySamples > 0 ? Number((summaryCostTotal / summarySamples).toFixed(6)) : null,
        },
      },
      connectionsReport: {
        samples: connectionsSamples,
        fallbackRatePercent:
          connectionsSamples > 0
            ? Number(((connectionsFallbackCount / connectionsSamples) * 100).toFixed(2))
            : null,
        latencyMs: {
          p50: percentile(connectionsLatencies, 50),
          p95: percentile(connectionsLatencies, 95),
          p99: percentile(connectionsLatencies, 99),
          samples: connectionsLatencies.length,
        },
        estimatedCostUsd: {
          total: Number(connectionsCostTotal.toFixed(6)),
          avgPerGeneration:
            connectionsSamples > 0 ? Number((connectionsCostTotal / connectionsSamples).toFixed(6)) : null,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao carregar métricas de IA."),
    });
  }
};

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
    ? rawNamespaces.map((item) => parseNamespace(item)).filter((value): value is string => Boolean(value))
    : typeof rawNamespaces === "string"
      ? rawNamespaces
          .split(",")
          .map((item) => parseNamespace(item))
          .filter((value): value is string => Boolean(value))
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

export const getAutomationJobs: RequestHandler = async (_req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  try {
    const pool = getPgPool();
    const result = await pool.query(`
      SELECT 
        id, name, job_type as type, status, description,
        last_run_at as "lastRun", success_rate as "successRate", progress_percent as "progress", last_error_message as "lastError"
      FROM automation_jobs
      ORDER BY id ASC
    `);
    
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao carregar automações."),
    });
  }
};

export const getHealthMetrics: RequestHandler = async (_req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  try {
    const pool = getPgPool();
    
    // 1. Contagem de Notícias (Real)
    const newsResult = await pool.query("SELECT COUNT(*) FROM politician_news");
    const newsToday = await pool.query("SELECT COUNT(*) FROM politician_news WHERE created_at >= now() - interval '24 hours'");
    
    // 2. Integridade do Banco (IDs validos vs Políticos)
    const orphansResult = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM politicians) as total_politicians,
        (SELECT COUNT(*) FROM politician_required_fields) as total_fields,
        (SELECT COUNT(*) FROM politician_field_values) as total_values
    `);

    // 3. Latência (Mockada via SQL random para simular target, ou calculada se houver logs)
    // Em um sistema real, leríamos uma tabela de logs de performance.
    
    res.json({
      news: {
         total: parseInt(newsResult.rows[0].count),
         today: parseInt(newsToday.rows[0].count)
      },
      dbIntegrity: {
         overall: null, // Não há auditoria de integridade medida nesta consulta.
         politicians: parseInt(orphansResult.rows[0].total_politicians),
         values: parseInt(orphansResult.rows[0].total_values)
      },
      iaLatency: {
         avg: null,
         unit: 's'
      }
    });
  } catch (error) {
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao carregar métricas de saúde."),
    });
  }
};

export const getSystemLogs: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const limit = Number(req.query.limit || 50);

  try {
    const pool = getPgPool();
    const result = await pool.query(`
      SELECT level, category, message, created_at as timestamp
      FROM system_logs
      ORDER BY created_at DESC
      LIMIT $1
    `, [limit]);
    
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao carregar logs do sistema."),
    });
  }
};

const aiModerationSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]),
  summaryText: z.string().trim().min(10).max(8000).optional(),
  note: z.string().trim().max(500).optional(),
}).strict();

export const getAiSummariesModerationQueue: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const statusFilter = typeof req.query.status === "string" ? req.query.status : "all";
  const limitRaw = Number(req.query.limit || 40);
  const limit = Math.max(1, Math.min(200, Number.isFinite(limitRaw) ? limitRaw : 40));

  try {
    const pool = getPgPool();
    const result = await pool.query(
      `
        SELECT
          slug,
          COALESCE(display_name, full_name, slug) AS display_name,
          party_acronym,
          state,
          resumo,
          detail_json ->> 'sumarioIA' AS summary_text,
          detail_json -> 'ai_summary_meta' AS summary_meta,
          detail_json -> 'ai_summary_moderation' AS moderation_meta,
          updated_at
        FROM politicians
        WHERE detail_json ? 'sumarioIA'
           OR detail_json ? 'ai_summary_meta'
           OR (resumo IS NOT NULL AND resumo <> '')
        ORDER BY updated_at DESC NULLS LAST
        LIMIT $1
      `,
      [limit],
    );

    const items = result.rows
      .map((row) => {
        const moderation = (row.moderation_meta && typeof row.moderation_meta === "object"
          ? row.moderation_meta
          : {}) as Record<string, unknown>;
        const meta = (row.summary_meta && typeof row.summary_meta === "object"
          ? row.summary_meta
          : {}) as Record<string, unknown>;
        const currentStatus =
          moderation.status === "approved" || moderation.status === "rejected"
            ? moderation.status
            : "pending";
        return {
          slug: String(row.slug),
          displayName: String(row.display_name || row.slug),
          party: row.party_acronym ? String(row.party_acronym) : null,
          state: row.state ? String(row.state) : null,
          summaryText: String(row.summary_text || row.resumo || ""),
          moderationStatus: currentStatus as "pending" | "approved" | "rejected",
          moderationNote: typeof moderation.note === "string" ? moderation.note : "",
          moderatedAt: typeof moderation.moderatedAt === "string" ? moderation.moderatedAt : null,
          qualityScore: toNumber(meta.qualityScore),
          fallbackUsed: Boolean(meta.fallbackUsed),
          updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
        };
      })
      .filter((item) => statusFilter === "all" || item.moderationStatus === statusFilter);

    res.json({ items, total: items.length });
  } catch (error) {
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao carregar fila de moderação de resumos de IA."),
    });
  }
};

export const patchAiSummaryModeration: RequestHandler = async (req, res) => {
  if (!requirePostgresProvider(res)) {
    return;
  }

  const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
    res.status(400).json({ error: "Slug de político inválido." });
    return;
  }

  const parsed = aiModerationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Dados de moderação inválidos." });
    return;
  }

  try {
    const pool = getPgPool();
    const existing = await pool.query(
      "SELECT id, slug, resumo, detail_json FROM politicians WHERE slug = $1 LIMIT 1",
      [slug],
    );
    const row = existing.rows[0];
    if (!row) {
      res.status(404).json({ error: "Político não encontrado." });
      return;
    }

    const detail = (row.detail_json && typeof row.detail_json === "object"
      ? { ...row.detail_json }
      : {}) as Record<string, unknown>;
    const moderatedAt = new Date().toISOString();
    const moderationMeta = {
      status: parsed.data.status,
      note: parsed.data.note ?? "",
      moderatedAt,
      moderatedBy: req.user?.id ? String(req.user.id) : null,
    };

    if (parsed.data.summaryText !== undefined) {
      detail.sumarioIA = parsed.data.summaryText;
    }
    detail.ai_summary_moderation = moderationMeta;

    const nextResumo = parsed.data.summaryText !== undefined ? parsed.data.summaryText : row.resumo;

    await pool.query(
      `UPDATE politicians
          SET detail_json = $2::jsonb,
              resumo = $3,
              updated_at = now()
        WHERE id = $1`,
      [row.id, JSON.stringify(detail), nextResumo],
    );

    await bumpCacheNamespaceVersion("politicians");

    res.json({
      ok: true,
      item: {
        slug,
        summaryText: String(detail.sumarioIA || nextResumo || ""),
        moderationStatus: moderationMeta.status,
        moderationNote: moderationMeta.note,
        moderatedAt: moderationMeta.moderatedAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao salvar moderação do resumo de IA."),
    });
  }
};
