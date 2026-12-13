/**
 * Lista 5, item 16 — health check profundo.
 *
 * Estende o contrato atual de GET /api/health (status/application/database/
 * redis/redisRequired/checkedAt) sem quebrá-lo: os campos antigos seguem
 * com o mesmo significado e ganham um bloco `checks` com banco (latência),
 * Redis, worker (heartbeat) e idade dos dados (última coleta registrada).
 *
 * Degradado ≠ fora do ar:
 *  - HTTP 503 só quando algo crítico caiu (banco indisponível ou Redis
 *    obrigatório indisponível) — é o sinal para o Coolify reiniciar/retirar
 *    do balanceador.
 *  - Worker parado ou dado velho => status "degraded" com HTTP 200: o site
 *    continua servindo o último dado conhecido, mas quem monitora enxerga
 *    o problema em `degradedReasons`.
 *  - "unknown"/"not_configured" são estados honestos (heartbeat nunca
 *    registrado, tabela ainda não migrada), não chute. Ausência só degrada
 *    quando o operador declara que espera o componente
 *    (WORKER_HEARTBEAT_EXPECTED=true), para não alarmar antes do primeiro
 *    deploy do worker com heartbeat.
 *
 * Nenhum segredo/URL de conexão sai daqui: só estados, idades e latência.
 */

export type ComponentStatus =
  | "ok"
  | "stale"
  | "unavailable"
  | "disabled"
  | "unknown"
  | "not_configured";

export type DeepHealthChecks = {
  database: { status: "ok" | "unavailable"; latencyMs: number | null };
  redis: { status: "ok" | "unavailable" | "disabled"; required: boolean; enabled: boolean };
  worker: {
    status: ComponentStatus;
    lastHeartbeatAt: string | null;
    ageSeconds: number | null;
  };
  data: {
    status: ComponentStatus;
    lastCollectionAt: string | null;
    ageSeconds: number | null;
    staleAfterHours: number;
    /**
     * Idade por fonte (última execução de cada importador em
     * import_reports). Vazio = nenhum relatório ainda / tabela ausente;
     * nunca preenchido com estimativa.
     */
    byImporter: Array<{
      importer: string;
      lastStatus: string;
      lastFinishedAt: string;
      ageSeconds: number;
    }>;
  };
};

export type DeepHealth = {
  status: "ok" | "degraded";
  application: "ok";
  database: "ok" | "unavailable";
  redis: "ok" | "unavailable" | "disabled";
  redisRequired: boolean;
  checkedAt: string;
  checks: DeepHealthChecks;
  degradedReasons: string[];
  /** true quando o HTTP deve ser 503 (componente crítico fora do ar). */
  critical: boolean;
};

export type HealthThresholds = {
  workerStaleSeconds: number;
  dataStaleHours: number;
  workerExpected: boolean;
};

export function resolveHealthThresholds(
  env: NodeJS.ProcessEnv = process.env,
): HealthThresholds {
  const workerStale = Number(env.HEALTH_WORKER_STALE_SECONDS || 180);
  const dataStale = Number(env.HEALTH_DATA_STALE_HOURS || 36);
  return {
    workerStaleSeconds: Number.isFinite(workerStale) && workerStale > 0 ? workerStale : 180,
    dataStaleHours: Number.isFinite(dataStale) && dataStale > 0 ? dataStale : 36,
    workerExpected: (env.WORKER_HEARTBEAT_EXPECTED || "false") === "true",
  };
}

function ageSeconds(at: Date | null, now: Date): number | null {
  if (!at || Number.isNaN(at.getTime())) return null;
  return Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000));
}

export type HealthProbeResult = {
  databaseOk: boolean;
  databaseLatencyMs: number | null;
  redis: DeepHealthChecks["redis"];
  /** null = heartbeat nunca registrado; undefined = não foi possível ler. */
  workerHeartbeatAt: Date | null | undefined;
  /** null = nenhuma coleta registrada; undefined = não foi possível ler. */
  lastCollectionAt: Date | null | undefined;
  /** false quando sync_state/import_reports ainda não existem (sem migração). */
  collectionTrackingConfigured: boolean;
  /** Última execução por importador (import_reports); omitido = sem leitura. */
  lastRunByImporter?: Array<{ importer: string; lastStatus: string; lastFinishedAt: Date }>;
};

/** Avaliação pura: sondas entram, veredito sai. Testável sem banco. */
export function assessHealth(
  probe: HealthProbeResult,
  thresholds: HealthThresholds,
  now: Date = new Date(),
): DeepHealth {
  const reasons: string[] = [];

  const databaseStatus = probe.databaseOk ? "ok" : "unavailable";
  if (!probe.databaseOk) reasons.push("banco indisponível");
  if (probe.redis.status === "unavailable" && probe.redis.required) {
    reasons.push("redis obrigatório indisponível");
  } else if (probe.redis.status === "unavailable") {
    reasons.push("redis indisponível (opcional neste ambiente)");
  }
  const critical =
    !probe.databaseOk || (probe.redis.required && probe.redis.status === "unavailable");

  // Worker: sem banco não dá para ler o heartbeat — "unknown", não "parado".
  let workerStatus: ComponentStatus;
  const heartbeatAge = ageSeconds(probe.workerHeartbeatAt ?? null, now);
  if (!probe.databaseOk) {
    workerStatus = "unknown";
  } else if (!probe.collectionTrackingConfigured) {
    workerStatus = "not_configured";
  } else if (probe.workerHeartbeatAt === undefined) {
    workerStatus = "unknown";
  } else if (probe.workerHeartbeatAt === null) {
    workerStatus = "unknown";
    if (thresholds.workerExpected) reasons.push("worker sem heartbeat registrado");
  } else if (heartbeatAge !== null && heartbeatAge > thresholds.workerStaleSeconds) {
    workerStatus = "stale";
    reasons.push(`worker sem heartbeat há ${heartbeatAge}s`);
  } else {
    workerStatus = "ok";
  }

  // Idade dos dados: última coleta conhecida (sync_state/import_reports).
  let dataStatus: ComponentStatus;
  const collectionAge = ageSeconds(probe.lastCollectionAt ?? null, now);
  if (!probe.databaseOk) {
    dataStatus = "unknown";
  } else if (!probe.collectionTrackingConfigured) {
    dataStatus = "not_configured";
  } else if (probe.lastCollectionAt === undefined) {
    dataStatus = "unknown";
  } else if (probe.lastCollectionAt === null) {
    dataStatus = "unknown";
  } else if (collectionAge !== null && collectionAge > thresholds.dataStaleHours * 3600) {
    dataStatus = "stale";
    reasons.push(
      `última coleta há ${Math.round(collectionAge / 3600)}h (limite ${thresholds.dataStaleHours}h)`,
    );
  } else {
    dataStatus = "ok";
  }

  return {
    status: reasons.length > 0 ? "degraded" : "ok",
    application: "ok",
    database: databaseStatus,
    redis: probe.redis.status,
    redisRequired: probe.redis.required,
    checkedAt: now.toISOString(),
    checks: {
      database: { status: databaseStatus, latencyMs: probe.databaseLatencyMs },
      redis: probe.redis,
      worker: {
        status: workerStatus,
        lastHeartbeatAt: probe.workerHeartbeatAt?.toISOString() ?? null,
        ageSeconds: heartbeatAge,
      },
      data: {
        status: dataStatus,
        lastCollectionAt: probe.lastCollectionAt?.toISOString() ?? null,
        ageSeconds: collectionAge,
        staleAfterHours: thresholds.dataStaleHours,
        byImporter: (probe.lastRunByImporter ?? [])
          .map((run) => ({
            importer: run.importer,
            lastStatus: run.lastStatus,
            lastFinishedAt: run.lastFinishedAt.toISOString(),
            ageSeconds: ageSeconds(run.lastFinishedAt, now) ?? 0,
          }))
          .sort((a, b) => b.ageSeconds - a.ageSeconds),
      },
    },
    degradedReasons: reasons,
    critical,
  };
}

export type HealthDeps = {
  /** Executa uma query e devolve as linhas; lança quando o banco cai. */
  query: (sql: string) => Promise<Array<Record<string, unknown>>>;
  redisHealth: () => Promise<DeepHealthChecks["redis"]>;
  thresholds?: HealthThresholds;
  now?: () => Date;
};

const PROBE_SQL = `
  SELECT
    to_regclass('public.sync_state') IS NOT NULL AS has_sync_state,
    to_regclass('public.import_reports') IS NOT NULL AS has_import_reports,
    (SELECT updated_at FROM sync_state WHERE key = 'worker:heartbeat') AS worker_heartbeat_at,
    (SELECT MAX(updated_at) FROM sync_state WHERE key <> 'worker:heartbeat') AS last_sync_at
`;

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "string" && value) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Sonda real contra o banco. Uma query só: SELECT 1 implícito (a própria
 * query prova o banco) + heartbeat + última coleta. Se sync_state ainda
 * não existe, a query falha — distinguimos "sem migração" de "banco fora"
 * com um SELECT 1 de reserva, sem expor a mensagem de erro.
 */
export async function collectDeepHealth(deps: HealthDeps): Promise<DeepHealth> {
  const now = deps.now?.() ?? new Date();
  const thresholds = deps.thresholds ?? resolveHealthThresholds();
  const redis = await deps.redisHealth().catch(
    (): DeepHealthChecks["redis"] => ({ status: "unavailable", required: false, enabled: false }),
  );

  const startedAt = process.hrtime.bigint();
  try {
    const rows = await deps.query(PROBE_SQL);
    const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 10) / 10;
    const row = rows[0] ?? {};
    const hasSyncState = row.has_sync_state === true;
    const hasImportReports = row.has_import_reports === true;

    let lastCollectionAt = toDate(row.last_sync_at);
    let lastRunByImporter: HealthProbeResult["lastRunByImporter"];
    if (hasImportReports) {
      try {
        const reportRows = await deps.query(
          "SELECT MAX(finished_at) AS last_import_at FROM import_reports WHERE status IN ('ok','partial')",
        );
        const lastImportAt = toDate(reportRows[0]?.last_import_at);
        if (lastImportAt && (!lastCollectionAt || lastImportAt > lastCollectionAt)) {
          lastCollectionAt = lastImportAt;
        }
        // Idade por fonte: última execução de cada importador (qualquer
        // status — erro recente também é sinal, não se esconde).
        const byImporterRows = await deps.query(
          `SELECT DISTINCT ON (importer) importer, status, finished_at
             FROM import_reports
            ORDER BY importer, finished_at DESC
            LIMIT 50`,
        );
        lastRunByImporter = byImporterRows.flatMap((r) => {
          const finishedAt = toDate(r.finished_at);
          return typeof r.importer === "string" && finishedAt
            ? [{ importer: r.importer, lastStatus: String(r.status ?? "unknown"), lastFinishedAt: finishedAt }]
            : [];
        });
      } catch {
        // import_reports ilegível não derruba o health; sync_state já deu o que tinha.
      }
    }

    return assessHealth(
      {
        databaseOk: true,
        databaseLatencyMs: latencyMs,
        redis,
        workerHeartbeatAt: hasSyncState ? toDate(row.worker_heartbeat_at) : undefined,
        lastCollectionAt: hasSyncState || hasImportReports ? lastCollectionAt : undefined,
        collectionTrackingConfigured: hasSyncState || hasImportReports,
        lastRunByImporter,
      },
      thresholds,
      now,
    );
  } catch {
    // Banco fora OU schema sem sync_state. SELECT 1 separa os dois casos.
    try {
      await deps.query("SELECT 1");
      const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 10) / 10;
      return assessHealth(
        {
          databaseOk: true,
          databaseLatencyMs: latencyMs,
          redis,
          workerHeartbeatAt: undefined,
          lastCollectionAt: undefined,
          collectionTrackingConfigured: false,
        },
        thresholds,
        now,
      );
    } catch {
      return assessHealth(
        {
          databaseOk: false,
          databaseLatencyMs: null,
          redis,
          workerHeartbeatAt: undefined,
          lastCollectionAt: undefined,
          collectionTrackingConfigured: false,
        },
        thresholds,
        now,
      );
    }
  }
}

export const WORKER_HEARTBEAT_KEY = "worker:heartbeat";

/**
 * Heartbeat do worker (processo separado): grava em sync_state a cada
 * intervalo para o /api/health da API enxergar que ele vive. Falha de
 * escrita não derruba o worker — só perde o sinal, que é o que o health
 * reporta como stale/unknown.
 */
export function startWorkerHeartbeat(options: {
  query: (sql: string, params: unknown[]) => Promise<unknown>;
  intervalMs?: number;
  details?: Record<string, unknown>;
  onError?: (error: unknown) => void;
}): { stop: () => void } {
  const intervalMs = Math.max(options.intervalMs ?? 60_000, 5_000);
  let stopped = false;
  const beat = async () => {
    if (stopped) return;
    try {
      await options.query(
        `INSERT INTO sync_state (key, value, updated_at)
         VALUES ($1, $2, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [
          WORKER_HEARTBEAT_KEY,
          JSON.stringify({ at: new Date().toISOString(), ...(options.details ?? {}) }),
        ],
      );
    } catch (error) {
      options.onError?.(error);
    }
  };
  void beat();
  const timer = setInterval(() => void beat(), intervalMs);
  timer.unref?.();
  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    },
  };
}
