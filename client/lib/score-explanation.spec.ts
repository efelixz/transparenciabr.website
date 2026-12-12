import { describe, expect, it } from "vitest";
import { SCORE_LIMITATIONS, SCORE_WEIGHTS, isScoreCalculated, scoreBandLabel, scoreContributions } from "./score-explanation";

describe("explicação dos indicadores v2", () => {
  it("pesos do composto legado somam 100% e não incluem integridade", () => {
    expect(SCORE_WEIGHTS.reduce((sum, item) => sum + item.weight, 0)).toBeCloseTo(1);
    expect(SCORE_WEIGHTS.map((item) => item.key)).toEqual(["completeness_score", "confirmation_score"]);
  });

  it("contribuição é indicador × peso; confirmação ausente não vira zero", () => {
    const [completeness, confirmation] = scoreContributions({
      completeness_score: 80,
      confirmation_score: null,
    });
    expect(completeness.points).toBe(40);
    expect(confirmation.points).toBeNull();
  });

  it("score não calculado não é tratado como zero calculado", () => {
    expect(isScoreCalculated(null)).toBe(false);
    expect(isScoreCalculated({ score_label: "nao_calculado", calculated_at: new Date().toISOString() })).toBe(false);
    expect(isScoreCalculated({ last_calculation: "nunca", calculated_at: new Date().toISOString() })).toBe(false);
    expect(isScoreCalculated({ score_label: "leitura_preliminar", calculated_at: "2026-12-01T00:00:00Z" })).toBe(true);
  });

  it("faixa descreve a coleta, não legitimidade; limitações citam integridade fora da nota", () => {
    expect(scoreBandLabel("baixa")).not.toMatch(/legitimidade/i);
    expect(scoreBandLabel("alta")).toContain("70–100");
    expect(SCORE_LIMITATIONS.join(" ")).toMatch(/Integridade não entra/);
    expect(SCORE_LIMITATIONS.join(" ")).toMatch(/não são recomendação de voto/);
  });
});
