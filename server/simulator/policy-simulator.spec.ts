import { describe, expect, it } from "vitest";
import { simulatePolicy } from "./policy-simulator";

describe("simulatePolicy", () => {
  it("computes the base scenario from the stated assumptions", () => {
    const result = simulatePolicy({ annualDeviationBrl: 1_000_000, recoveryRatePct: 10, implementationCostBrl: 150_000, years: 3, annualGrowthPct: 0 });
    const base = result.scenarios.find((scenario) => scenario.label === "Base")!;
    expect(base.years.map((year) => year.recoveredBrl)).toEqual([100_000, 100_000, 100_000]);
    expect(base.paybackYear).toBe(2);
    expect(base.totalNetBrl).toBe(150_000);
  });

  it("reports no payback inside the horizon when recovery is too small", () => {
    const result = simulatePolicy({ annualDeviationBrl: 100_000, recoveryRatePct: 1, implementationCostBrl: 500_000, years: 5, annualGrowthPct: 0 });
    expect(result.scenarios.every((scenario) => scenario.paybackYear === null)).toBe(true);
  });

  it("caps the optimistic recovery rate at 100%", () => {
    const result = simulatePolicy({ annualDeviationBrl: 1_000, recoveryRatePct: 90, implementationCostBrl: 0, years: 1, annualGrowthPct: 0 });
    expect(result.scenarios.find((scenario) => scenario.label === "Otimista")!.recoveryRatePct).toBe(100);
  });

  it("reduces the recovery rate by institutional resistance", () => {
    const base = simulatePolicy({ annualDeviationBrl: 1_000_000, recoveryRatePct: 10, implementationCostBrl: 0, years: 1, annualGrowthPct: 0 });
    const resisted = simulatePolicy({ annualDeviationBrl: 1_000_000, recoveryRatePct: 10, implementationCostBrl: 0, years: 1, annualGrowthPct: 0, institutionalResistancePct: 50 });
    const pick = (r: typeof base) => r.scenarios.find((scenario) => scenario.label === "Base")!.years[0].recoveredBrl;
    expect(pick(base)).toBe(100_000);
    expect(pick(resisted)).toBe(50_000);
  });

  it("subtracts the annual compliance cost from accumulated recovery", () => {
    const result = simulatePolicy({ annualDeviationBrl: 1_000_000, recoveryRatePct: 10, implementationCostBrl: 0, years: 2, annualGrowthPct: 0, annualComplianceCostBrl: 30_000 });
    const base = result.scenarios.find((scenario) => scenario.label === "Base")!;
    expect(base.years[1].cumulativeRecoveredBrl).toBe(140_000);
  });

  it("always states that the output is not a forecast", () => {
    expect(simulatePolicy({ annualDeviationBrl: 1, recoveryRatePct: 1, implementationCostBrl: 0, years: 1, annualGrowthPct: 0 }).disclaimer).toContain("Não é uma previsão");
  });

  it("rejects out-of-range inputs", () => {
    expect(() => simulatePolicy({ annualDeviationBrl: 1, recoveryRatePct: 101, implementationCostBrl: 0, years: 1, annualGrowthPct: 0 })).toThrow(RangeError);
    expect(() => simulatePolicy({ annualDeviationBrl: 1, recoveryRatePct: 1, implementationCostBrl: 0, years: 11, annualGrowthPct: 0 })).toThrow(RangeError);
  });
});
