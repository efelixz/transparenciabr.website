import { describe, expect, it } from "vitest";
import { REVENUE_COLUMN, validateBaselineQuery } from "./revenueBaseline";

describe("validateBaselineQuery", () => {
  it("accepts a state, a loaded year and a bimester", () => {
    expect(() => validateBaselineQuery({ ibgeCode: 35, year: 2025, period: 6 })).not.toThrow();
  });

  it("rejects codes that are not Brazilian states, years not loaded, and invalid bimesters", () => {
    expect(() => validateBaselineQuery({ ibgeCode: 5300108, year: 2025, period: 6 })).toThrow(RangeError);
    expect(() => validateBaselineQuery({ ibgeCode: 35, year: 2023, period: 6 })).toThrow(RangeError);
    expect(() => validateBaselineQuery({ ibgeCode: 35, year: 2025, period: 7 })).toThrow(RangeError);
  });

  it("uses the accumulated-to-bimester column", () => {
    expect(REVENUE_COLUMN).toBe("Até o Bimestre (c)");
  });
});
