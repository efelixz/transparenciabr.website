/**
 * Cliente do monitoramento jornalístico (/api/escandalos/monitoramento).
 *
 * A leitura no servidor é separada da coleta: a resposta traz o estado
 * (`status`) e a última coleta. Aqui, toda requisição tem timeout
 * explícito — "carregando" só existe enquanto há requisição viva — e a
 * reconsulta enquanto o servidor coleta é limitada (nunca polling eterno).
 */

import type { CoberturaBase } from "@shared/estado-base";

export type MonitoramentoStatus = "ok" | "vazio" | "coletando" | "desatualizado" | "indisponivel";

export interface MonitoramentoResposta<TItem> {
  items: TItem[];
  collectedAt: string | null;
  status: MonitoramentoStatus;
  collecting: boolean;
  stale: boolean;
  retryAfterSeconds: number | null;
  /** Cobertura explícita da API (base vazia × coletando × indisponível). */
  cobertura: CoberturaBase | null;
}

export const MONITORAMENTO_TIMEOUT_MS = 10_000;
export const MONITORAMENTO_MAX_RECONSULTAS = 6;
export const MONITORAMENTO_INTERVALO_RECONSULTA_MS = 3_000;

const STATUS_CONHECIDOS: MonitoramentoStatus[] = ["ok", "vazio", "coletando", "desatualizado", "indisponivel"];

export function normalizarRespostaMonitoramento<TItem>(data: unknown): MonitoramentoResposta<TItem> {
  const raw = (data ?? {}) as Record<string, unknown>;
  const items = Array.isArray(raw.items) ? (raw.items as TItem[]) : [];
  const status = STATUS_CONHECIDOS.includes(raw.status as MonitoramentoStatus)
    ? (raw.status as MonitoramentoStatus)
    : items.length > 0
      ? "ok"
      : "vazio";
  return {
    items,
    collectedAt: typeof raw.collectedAt === "string" ? raw.collectedAt : null,
    status,
    collecting: raw.collecting === true,
    stale: raw.stale === true,
    retryAfterSeconds: typeof raw.retryAfterSeconds === "number" ? raw.retryAfterSeconds : null,
    cobertura: raw.cobertura && typeof raw.cobertura === "object" ? (raw.cobertura as CoberturaBase) : null,
  };
}

/** Reconsultar só enquanto o servidor declara coleta em andamento, com teto. */
export function deveReconsultarMonitoramento(
  resposta: Pick<MonitoramentoResposta<unknown>, "status" | "collecting">,
  reconsultasFeitas: number,
): boolean {
  if (reconsultasFeitas >= MONITORAMENTO_MAX_RECONSULTAS) return false;
  return resposta.collecting || resposta.status === "coletando";
}

export async function fetchMonitoramento<TItem>(
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<MonitoramentoResposta<TItem>> {
  const timeoutSignal = AbortSignal.timeout(MONITORAMENTO_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
  const response = await fetchImpl("/api/escandalos/monitoramento", { signal: combined });
  if (!response.ok) throw new Error(`monitoramento indisponível (HTTP ${response.status})`);
  return normalizarRespostaMonitoramento<TItem>(await response.json());
}
