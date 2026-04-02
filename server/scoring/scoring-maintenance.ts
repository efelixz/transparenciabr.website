import { openDb } from "../db";
import {
  finalizeRequiredFieldsAsNotFound,
  getRequiredFieldsMaterializationStatus,
  materializeRequiredFields,
} from "./required-fields-materializer";

const DEFAULT_SCORING_MAINTENANCE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_STARTUP_DELAY_MS = 20 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __transBrasilScoringMaintenancePromise: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __transBrasilScoringMaintenanceInterval: NodeJS.Timeout | undefined;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

function runScoringMaintenanceCycle() {
  const db = openDb();

  const materializeResult = materializeRequiredFields(db);
  const finalizeResult = finalizeRequiredFieldsAsNotFound(db);
  const status = getRequiredFieldsMaterializationStatus(db);

  const summary = {
    updated_by_materialize: materializeResult.updatedRows,
    updated_by_finalize: finalizeResult.updatedRows,
    total_politicians: status.totalPoliticians,
    required_fields: status.requiredFields,
    fully_covered_fields: status.fullyCoveredFields,
  };

  console.info("[scoring-maintenance] ciclo concluido", summary);
}

async function runScoringMaintenanceOnce() {
  if (globalThis.__transBrasilScoringMaintenancePromise) {
    await globalThis.__transBrasilScoringMaintenancePromise;
    return;
  }

  const promise = Promise.resolve().then(() => {
    try {
      runScoringMaintenanceCycle();
    } catch (error) {
      console.error("[scoring-maintenance] falha no ciclo", error);
    }
  });

  globalThis.__transBrasilScoringMaintenancePromise = promise;
  await promise;
  globalThis.__transBrasilScoringMaintenancePromise = undefined;
}

export function scheduleScoringMaintenance() {
  if (globalThis.__transBrasilScoringMaintenanceInterval) {
    return;
  }

  const intervalMs = parsePositiveInt(
    process.env.SCORING_MAINTENANCE_INTERVAL_MS,
    DEFAULT_SCORING_MAINTENANCE_INTERVAL_MS
  );
  const runOnStartup = process.env.SCORING_MAINTENANCE_RUN_ON_STARTUP === "true";
  const startupDelayMs = parsePositiveInt(
    process.env.SCORING_MAINTENANCE_STARTUP_DELAY_MS,
    DEFAULT_STARTUP_DELAY_MS
  );

  if (runOnStartup) {
    setTimeout(() => {
      void runScoringMaintenanceOnce();
    }, startupDelayMs);
  }

  globalThis.__transBrasilScoringMaintenanceInterval = setInterval(() => {
    void runScoringMaintenanceOnce();
  }, intervalMs);

  console.info("[scoring-maintenance] agendado", {
    interval_ms: intervalMs,
    startup_delay_ms: runOnStartup ? startupDelayMs : null,
    run_on_startup: runOnStartup,
  });
}
