// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  decideCorrection,
  InMemoryCorrectionStore,
  SlidingWindowRateLimiter,
  submitCorrection,
  validateCorrection,
} from "./correction";

const valid = {
  pageUrl: "/politicos/exemplo",
  fieldDescription: "Cargo exibido está desatualizado.",
  proposedValue: "Cargo atual conforme fonte oficial.",
  evidenceUrl: "https://www.tse.jus.br",
  relationship: "cidadao" as const,
};
const NOW = 1_700_000_000_000;

describe("correção cidadã com prova", () => {
  it("entra pendente na fila e nunca publica direto", async () => {
    const store = new InMemoryCorrectionStore();
    const result = await submitCorrection(store, new SlidingWindowRateLimiter(), "chave", valid, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.request.status).toBe("pendente");
    expect(result.request.trail[0].detail).toContain("Nada foi publicado");
    expect(await store.listByStatus("pendente", 10)).toHaveLength(1);
  });

  it("exige prova com link http(s)", () => {
    expect(validateCorrection({ ...valid, evidenceUrl: "" }, NOW).ok).toBe(false);
    expect(validateCorrection({ ...valid, evidenceUrl: "javascript:alert(1)" }, NOW).ok).toBe(false);
  });

  it("honeypot e envio rápido demais são tratados como spam", () => {
    expect(validateCorrection({ ...valid, website: "http://spam" }, NOW)).toMatchObject({ ok: false, spam: true });
    expect(validateCorrection({ ...valid, formRenderedAt: NOW - 100 }, NOW)).toMatchObject({ ok: false, spam: true });
    expect(validateCorrection({ ...valid, formRenderedAt: NOW - 10_000 }, NOW).ok).toBe(true);
  });

  it("rate-limit barra excesso por chave", async () => {
    const store = new InMemoryCorrectionStore();
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    expect((await submitCorrection(store, limiter, "k", valid, NOW)).ok).toBe(true);
    expect((await submitCorrection(store, limiter, "k", valid, NOW + 1)).ok).toBe(true);
    const third = await submitCorrection(store, limiter, "k", valid, NOW + 2);
    expect(third).toMatchObject({ ok: false, rateLimited: true });
  });

  it("decisão exige justificativa, respeita transições e grava trilha", async () => {
    const store = new InMemoryCorrectionStore();
    const submitted = await submitCorrection(store, new SlidingWindowRateLimiter(), "k", valid, NOW);
    if (!submitted.ok) throw new Error("setup");
    const id = submitted.request.id;
    expect((await decideCorrection(store, id, "aceita", "ok", NOW)).ok).toBe(false); // pendente→aceita direto não pode
    expect((await decideCorrection(store, id, "em_revisao", "", NOW)).ok).toBe(false);
    expect((await decideCorrection(store, id, "em_revisao", "Conferindo fonte.", NOW)).ok).toBe(true);
    const accepted = await decideCorrection(store, id, "aceita", "Fonte oficial confirma.", NOW + 1);
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    expect(accepted.request.trail.map((t) => t.action)).toEqual(["recebida", "em_revisao", "aceita"]);
    expect(accepted.request.trail[accepted.request.trail.length - 1]?.detail).toContain("não publica sozinho");
    expect((await decideCorrection(store, id, "rejeitada", "tarde", NOW + 2)).ok).toBe(false);
  });

  it("JSON com tipo errado não derruba a validação (sem TypeError/500)", () => {
    const malicioso = { pageUrl: 123, fieldDescription: { x: 1 }, proposedValue: ["y"], evidenceUrl: null, relationship: "cidadao" } as never;
    expect(validateCorrection(malicioso, NOW).ok).toBe(false);
    expect(validateCorrection(null as never, NOW).ok).toBe(false);
  });

  it("recusa página //host disfarçada e prova com credenciais embutidas", () => {
    expect(validateCorrection({ ...valid, pageUrl: "//evil.example/x" }, NOW).ok).toBe(false);
    expect(validateCorrection({ ...valid, pageUrl: "/\\evil.example" }, NOW).ok).toBe(false);
    expect(validateCorrection({ ...valid, evidenceUrl: "https://user:pass@tse.jus.br/" }, NOW).ok).toBe(false);
  });

  it("campo extra do JSON não entra no registro (mass assignment/prototype)", async () => {
    const store = new InMemoryCorrectionStore();
    const payload = JSON.parse(JSON.stringify({ ...valid, status: "aceita", trail: [], admin: true }));
    payload["__proto__"] = { poluido: true };
    const result = await submitCorrection(store, new SlidingWindowRateLimiter(), "k", payload, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.request.status).toBe("pendente");
    expect(result.request.trail).toHaveLength(1);
    expect((result.request as unknown as Record<string, unknown>).admin).toBeUndefined();
    expect(({} as Record<string, unknown>).poluido).toBeUndefined();
  });
});
