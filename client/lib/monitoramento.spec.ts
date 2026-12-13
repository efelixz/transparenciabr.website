import { describe, expect, it, vi } from "vitest";
import {
  deveReconsultarMonitoramento,
  fetchMonitoramento,
  MONITORAMENTO_MAX_RECONSULTAS,
  normalizarRespostaMonitoramento,
} from "./monitoramento";

describe("cliente de monitoramento", () => {
  it("normaliza resposta sem status (servidor antigo) sem inventar estado", () => {
    expect(normalizarRespostaMonitoramento({ items: [{ title: "a" }] }).status).toBe("ok");
    expect(normalizarRespostaMonitoramento({ items: [] }).status).toBe("vazio");
    expect(normalizarRespostaMonitoramento(null)).toMatchObject({
      items: [],
      collectedAt: null,
      status: "vazio",
      collecting: false,
      stale: false,
      retryAfterSeconds: null,
    });
  });

  it("reconsulta só enquanto coleta, com teto (sem polling eterno)", () => {
    expect(deveReconsultarMonitoramento({ status: "coletando", collecting: true }, 0)).toBe(true);
    expect(deveReconsultarMonitoramento({ status: "desatualizado", collecting: true }, 0)).toBe(true);
    expect(deveReconsultarMonitoramento({ status: "ok", collecting: false }, 0)).toBe(false);
    expect(deveReconsultarMonitoramento({ status: "indisponivel", collecting: false }, 0)).toBe(false);
    expect(
      deveReconsultarMonitoramento({ status: "coletando", collecting: true }, MONITORAMENTO_MAX_RECONSULTAS),
    ).toBe(false);
  });

  it("fetch tem timeout explícito e propaga erro HTTP", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return { ok: false, status: 503, json: async () => ({}) } as Response;
    });
    await expect(fetchMonitoramento(undefined, fetchImpl as any)).rejects.toThrow("HTTP 503");
  });

  it("fetch aborta quando o sinal do chamador aborta", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const promise = fetchMonitoramento(controller.signal, fetchImpl as any);
    controller.abort();
    await expect(promise).rejects.toThrow();
  });
});
