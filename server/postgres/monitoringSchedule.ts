/**
 * Agendamento da coleta de monitoramento jornalístico (GDELT/Google
 * Notícias -> fila editorial, item_type='news_candidate').
 *
 * Segurança editorial: a coleta NUNCA promove item — tudo nasce
 * "monitoramento / notícia não confirmada" na fila editorial e sair
 * disso exige o gate (documento primário + vínculo + contraditório +
 * revisão dupla). É a mesma coleta que a rota pública já dispara sob
 * demanda; agendar só garante frescor sem depender de visita.
 * Idempotência: upsert por candidateId (collectScandalMonitoring).
 *
 * NÃO confundir com harvestOfficialScandals (scandals:harvest:official),
 * que grava direto na tabela pública `scandals` e no cache servido ao
 * público com status jurídico inferido por palavra-chave — esse continua
 * manual e supervisionado (docs/ATUALIZACAO_DIARIA.md).
 */
import cron from "node-cron";
import { collectScandalMonitoring } from "../routes/scandalMonitoring";
import { withAdvisoryLock } from "./advisoryLock";
import { getPgPool } from "./client";
import {
  createPgImportReportRepository,
  withImportReport,
  type ImportCounts,
} from "../lista5/rodada4/importReports";

export const DEFAULT_MONITORING_CRON = "15 7,19 * * *";
export const DEFAULT_MONITORING_TIMEZONE = "America/Sao_Paulo";
export const MONITORING_LOCK_KEY = "transparenciabr:monitoring-collect";

export interface MonitoringScheduleConfig {
  enabled: boolean;
  cronExpression: string;
  timezone: string;
}

export function resolveMonitoringScheduleConfig(
  env: NodeJS.ProcessEnv = process.env,
): MonitoringScheduleConfig {
  const candidate = (env.MONITORING_CRON || DEFAULT_MONITORING_CRON).trim();
  return {
    enabled: (env.MONITORING_ENABLED ?? "true") !== "false",
    cronExpression: cron.validate(candidate) ? candidate : DEFAULT_MONITORING_CRON,
    timezone:
      (env.MONITORING_TIMEZONE || DEFAULT_MONITORING_TIMEZONE).trim() ||
      DEFAULT_MONITORING_TIMEZONE,
  };
}

/**
 * Contagens do relatório: item coletado = lido e gravado (upsert) na
 * fila editorial. O coletor não separa novo de já conhecido nem expõe
 * falha de persistência (loga e segue), então inserido fica 0 — sem
 * inventar a divisão.
 */
export function countsFromMonitoringSnapshot(items: number): ImportCounts {
  const count = Number.isFinite(items) && items > 0 ? Math.floor(items) : 0;
  return { rowsRead: count, rowsInserted: 0, rowsUpdated: count, rowsRejected: 0 };
}

export async function runMonitoringCollection(
  collect: () => Promise<{ items: unknown[]; collectedAt?: string }> = collectScandalMonitoring,
): Promise<{ ran: boolean; items: number }> {
  const result = await withAdvisoryLock(MONITORING_LOCK_KEY, () =>
    withImportReport(
      createPgImportReportRepository((sql, params) =>
        getPgPool().query(sql, params as never[]),
      ),
      "monitoramento:coleta",
      async () => {
        const snapshot = await collect();
        return { ...countsFromMonitoringSnapshot(snapshot.items.length), snapshot };
      },
      { details: { origem: "agendada", destino: "fila-editorial", gate: "monitoramento" } },
    ).then(({ snapshot }) => snapshot),
  );
  if (!result.ran) {
    console.log("[monitoramento] coleta já em execução em outro processo; rodada pulada");
    return { ran: false, items: 0 };
  }
  console.log("[monitoramento] coleta concluída", {
    itens: result.value.items.length,
    coletadoEm: result.value.collectedAt,
  });
  return { ran: true, items: result.value.items.length };
}

export function startMonitoringScheduler(
  config: MonitoringScheduleConfig = resolveMonitoringScheduleConfig(),
): { stop: () => void } {
  if (!config.enabled) {
    console.log("[monitoramento] agendamento desabilitado por MONITORING_ENABLED=false.");
    return { stop: () => {} };
  }
  let stopped = false;
  let running = false;
  const task = cron.schedule(
    config.cronExpression,
    () => {
      if (stopped || running) return;
      running = true;
      void runMonitoringCollection()
        .catch((error) =>
          console.error(
            "[monitoramento] coleta agendada falhou:",
            error instanceof Error ? error.message : error,
          ),
        )
        .finally(() => {
          running = false;
        });
    },
    { timezone: config.timezone },
  );
  console.log("[monitoramento] coleta agendada", {
    cron: config.cronExpression,
    timezone: config.timezone,
  });
  return {
    stop() {
      stopped = true;
      task.stop();
    },
  };
}
