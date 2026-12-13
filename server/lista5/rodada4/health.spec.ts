// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { assessHealth, collectDeepHealth, startWorkerHeartbeat, type HealthProbeResult } from "./health";

const NOW = new Date("2026-12-13T12:00:00Z");
const THRESHOLDS = { workerStaleSeconds: 180, dataStaleHours: 36, workerExpected: false };

function probe(overrides: Partial<HealthProbeResult> = {}): HealthProbeResult {
  return {
    databaseOk: true,
    databaseLatencyMs: 3.2,
    redis: { status: "ok", required: true, enabled: true },
    workerHeartbeatAt: new Date(NOW.getTime() - 30_000),
    lastCollectionAt: new Date(NOW.getTime() - 3_600_000),
    collectionTrackingConfigured: true,
    ...overrides,
  };
}

describe("health profundo (item 16)", () => {
  it("tudo fresco: ok, sem razões, não crítico", () => {
    const health = assessHealth(probe(), THRESHOLDS, NOW);
    expect(health.status).toBe("ok");
    expect(health.critical).toBe(false);
    expect(health.degradedReasons).toEqual([]);
    expect(health.checks.worker).toMatchObject({ status: "ok", ageSeconds: 30 });
    expect(health.checks.data).toMatchObject({ status: "ok", ageSeconds: 3600 });
    // Contrato antigo preservado:
    expect(health).toMatchObject({ application: "ok", database: "ok", redis: "ok", redisRequired: true });
  });

  it("worker parado e dado velho degradam sem ser crítico (HTTP 200)", () => {
    const health = assessHealth(
      probe({
        workerHeartbeatAt: new Date(NOW.getTime() - 3_600_000),
        lastCollectionAt: new Date(NOW.getTime() - 72 * 3_600_000),
      }),
      THRESHOLDS,
      NOW,
    );
    expect(health.status).toBe("degraded");
    expect(health.critical).toBe(false);
    expect(health.checks.worker.status).toBe("stale");
    expect(health.checks.data.status).toBe("stale");
    expect(health.degradedReasons).toHaveLength(2);
  });

  it("banco fora é crítico e worker/dado viram unknown (não chute)", () => {
    const health = assessHealth(
      probe({ databaseOk: false, databaseLatencyMs: null, workerHeartbeatAt: undefined, lastCollectionAt: undefined }),
      THRESHOLDS,
      NOW,
    );
    expect(health.status).toBe("degraded");
    expect(health.critical).toBe(true);
    expect(health.database).toBe("unavailable");
    expect(health.checks.worker.status).toBe("unknown");
    expect(health.checks.data.status).toBe("unknown");
  });

  it("redis obrigatório fora é crítico; opcional fora só degrada", () => {
    const required = assessHealth(
      probe({ redis: { status: "unavailable", required: true, enabled: true } }),
      THRESHOLDS, NOW,
    );
    expect(required.critical).toBe(true);
    const optional = assessHealth(
      probe({ redis: { status: "unavailable", required: false, enabled: true } }),
      THRESHOLDS, NOW,
    );
    expect(optional.critical).toBe(false);
    expect(optional.status).toBe("degraded");
    const disabled = assessHealth(
      probe({ redis: { status: "disabled", required: false, enabled: false } }),
      THRESHOLDS, NOW,
    );
    expect(disabled.status).toBe("ok");
  });

  it("idade por fonte: byImporter ordenado do mais velho p/ o mais novo, com status", () => {
    const health = assessHealth(
      probe({
        lastRunByImporter: [
          { importer: "pncp:contratos", lastStatus: "ok", lastFinishedAt: new Date(NOW.getTime() - 3_600_000) },
          { importer: "anp:combustivel", lastStatus: "partial", lastFinishedAt: new Date(NOW.getTime() - 6 * 86_400_000) },
          { importer: "economia:indicadores", lastStatus: "error", lastFinishedAt: new Date(NOW.getTime() - 900_000) },
        ],
      }),
      THRESHOLDS,
      NOW,
    );
    expect(health.checks.data.byImporter).toEqual([
      { importer: "anp:combustivel", lastStatus: "partial", lastFinishedAt: "2026-12-07T12:00:00.000Z", ageSeconds: 6 * 86_400 },
      { importer: "pncp:contratos", lastStatus: "ok", lastFinishedAt: "2026-12-13T11:00:00.000Z", ageSeconds: 3600 },
      { importer: "economia:indicadores", lastStatus: "error", lastFinishedAt: "2026-12-13T11:45:00.000Z", ageSeconds: 900 },
    ]);
  });

  it("sem relatórios por fonte: byImporter vazio (não estimativa)", () => {
    expect(assessHealth(probe(), THRESHOLDS, NOW).checks.data.byImporter).toEqual([]);
  });

  it("heartbeat nunca registrado: unknown; só degrada se o operador espera o worker", () => {
    const relaxed = assessHealth(probe({ workerHeartbeatAt: null }), THRESHOLDS, NOW);
    expect(relaxed.checks.worker.status).toBe("unknown");
    expect(relaxed.status).toBe("ok");
    const expected = assessHealth(
      probe({ workerHeartbeatAt: null }),
      { ...THRESHOLDS, workerExpected: true },
      NOW,
    );
    expect(expected.status).toBe("degraded");
    expect(expected.critical).toBe(false);
  });

  it("sem migração: not_configured honesto, sem degradar", () => {
    const health = assessHealth(
      probe({ collectionTrackingConfigured: false, workerHeartbeatAt: undefined, lastCollectionAt: undefined }),
      THRESHOLDS, NOW,
    );
    expect(health.checks.worker.status).toBe("not_configured");
    expect(health.checks.data.status).toBe("not_configured");
    expect(health.status).toBe("ok");
  });

  it("collectDeepHealth lê heartbeat + última coleta numa sonda só", async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.includes("import_reports") && sql.includes("MAX(finished_at)")) {
        return [{ last_import_at: new Date(NOW.getTime() - 600_000) }];
      }
      return [{
        has_sync_state: true,
        has_import_reports: true,
        worker_heartbeat_at: new Date(NOW.getTime() - 45_000),
        last_sync_at: new Date(NOW.getTime() - 7_200_000),
      }];
    });
    const health = await collectDeepHealth({
      query,
      redisHealth: async () => ({ status: "ok", required: true, enabled: true }),
      thresholds: THRESHOLDS,
      now: () => NOW,
    });
    expect(health.status).toBe("ok");
    // Última coleta é a mais recente entre sync_state e import_reports.
    expect(health.checks.data.ageSeconds).toBe(600);
    expect(health.checks.database.latencyMs).not.toBeNull();
  });

  it("collectDeepHealth sem sync_state cai para SELECT 1 e marca not_configured", async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql === "SELECT 1") return [{ "?column?": 1 }];
      throw Object.assign(new Error("relation sync_state does not exist"), { code: "42P01" });
    });
    const health = await collectDeepHealth({
      query,
      redisHealth: async () => ({ status: "disabled", required: false, enabled: false }),
      thresholds: THRESHOLDS,
      now: () => NOW,
    });
    expect(health.database).toBe("ok");
    expect(health.checks.data.status).toBe("not_configured");
    expect(JSON.stringify(health)).not.toContain("sync_state does not exist");
  });

  it("collectDeepHealth com banco fora não vaza erro nem URL", async () => {
    const query = vi.fn(async () => {
      throw new Error("connect postgres://usuario:senha@db.interno:5432/app recusado");
    });
    const health = await collectDeepHealth({
      query,
      redisHealth: async () => ({ status: "unavailable", required: true, enabled: true }),
      thresholds: THRESHOLDS,
      now: () => NOW,
    });
    expect(health.critical).toBe(true);
    expect(JSON.stringify(health)).not.toContain("senha");
    expect(JSON.stringify(health)).not.toContain("db.interno");
  });

  it("heartbeat grava upsert em sync_state e para no stop()", async () => {
    vi.useFakeTimers();
    const query = vi.fn(async (_sql: string, _params: unknown[]) => ({}));
    const handle = startWorkerHeartbeat({ query, intervalMs: 60_000, details: { autoSync: true } });
    await vi.advanceTimersByTimeAsync(0);
    expect(query).toHaveBeenCalledTimes(1);
    expect((query.mock.calls[0][1] as unknown[])[0]).toBe("worker:heartbeat");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(query).toHaveBeenCalledTimes(2);
    handle.stop();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(query).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("heartbeat com banco fora não lança (só perde o sinal)", async () => {
    const onError = vi.fn();
    const handle = startWorkerHeartbeat({
      query: async () => { throw new Error("banco fora"); },
      onError,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(onError).toHaveBeenCalledTimes(1);
    handle.stop();
  });
});
