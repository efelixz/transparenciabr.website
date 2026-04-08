import { describe, expect, it } from "vitest";
import {
  buildFallbackConnectionsReport,
  buildFallbackPoliticianSummary,
  estimateCostUsd,
  estimateTokenCount,
  extractJsonObject,
  type PoliticianNarrativeContext,
  validateConnectionsReport,
  validateNarrativeSummary,
} from "./narrative-summary";

function makeContext(overrides: Partial<PoliticianNarrativeContext> = {}): PoliticianNarrativeContext {
  return {
    fullName: "Maria da Silva",
    officeTitle: "Deputada Federal",
    partySigla: "ABC",
    stateSigla: "SP",
    biography: "Atua em pautas de transparencia e controle externo.",
    processCount: 2,
    contractCount: 1,
    events: [
      {
        eventType: "PROCESSO",
        summary: "Acao civil publica com andamento em 2024.",
        courtName: "TJSP",
        status: "Em andamento",
      },
    ],
    ...overrides,
  };
}

describe("Narrative summary acceptance", () => {
  it("accepts a neutral summary that cites available records", () => {
    const ctx = makeContext();
    const summary =
      "Maria da Silva atua como Deputada Federal por ABC-SP e possui biografia publica voltada a transparencia. Nas bases oficiais consultadas, constam 2 processos com andamento registrado e 1 contrato relacionado para contexto de integridade. O texto apresenta os dados de forma descritiva, sem conclusao de culpa, e recomenda leitura dos documentos primarios para interpretacao completa.";

    const result = validateNarrativeSummary(summary, ctx);
    expect(result.isValid).toBe(true);
    expect(result.qualityScore).toBeGreaterThanOrEqual(80);
  });

  it("rejects sensationalist language", () => {
    const ctx = makeContext();
    const summary =
      "Maria da Silva e culpada e lidera uma quadrilha segundo os dados. Existem processos e contratos suspeitos, logo o caso ja esta resolvido e nao precisa de verificacao adicional.";

    const result = validateNarrativeSummary(summary, ctx);
    expect(result.isValid).toBe(false);
    expect(result.reasons.join(" ").toLowerCase()).toContain("neutralidade");
  });

  it("fallback summary satisfies baseline acceptance", () => {
    const ctx = makeContext();
    const fallback = buildFallbackPoliticianSummary(ctx);
    const result = validateNarrativeSummary(fallback, ctx);

    expect(result.isValid).toBe(true);
  });
});

describe("Structured output and metrics", () => {
  it("extracts json object from mixed model response", () => {
    const payload = extractJsonObject('Texto\n{"summary":"ok"}\nrodape');
    expect(payload?.summary).toBe("ok");
  });

  it("estimates token and cost with positive values", () => {
    const tokens = estimateTokenCount("Resumo curto para estimativa de custo.");
    const cost = estimateCostUsd(tokens, tokens);

    expect(tokens).toBeGreaterThan(0);
    expect(cost).toBeGreaterThan(0);
  });
});

describe("Connections report acceptance", () => {
  it("fallback connection report remains valid", () => {
    const report = buildFallbackConnectionsReport("Maria da Silva", [
      { eventType: "PROCESSO", summary: "Processo A" },
      { eventType: "PROCESSO", summary: "Processo B" },
    ]);
    const result = validateConnectionsReport(report);
    expect(result.isValid).toBe(true);
  });

  it("rejects non-neutral connection report", () => {
    const result = validateConnectionsReport("Existe quadrilha comprovada e esquema mafioso consolidado.");
    expect(result.isValid).toBe(false);
  });
});