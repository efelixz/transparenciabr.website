import { describe, expect, it } from "vitest";
import { CEILING_CENTS, evaluateRemuneration } from "./ceiling";
import { parseMoneyToCents, parsePeriod } from "./parse";

describe("evaluateRemuneration", () => {
  it("does not flag a total exactly at the ceiling", () => {
    const result = evaluateRemuneration({ grossCents: CEILING_CENTS });
    expect(result.status).toBe("dentro_do_teto");
    expect(result.excessCents).toBe(0);
  });

  it("reports the excess in cents when the total passes the ceiling", () => {
    const result = evaluateRemuneration({ grossCents: CEILING_CENTS, indemnityCents: 1_000_00 });
    expect(result.status).toBe("acima_do_teto");
    expect(result.totalCents).toBe(CEILING_CENTS + 100_000);
    expect(result.excessCents).toBe(100_000);
  });

  it("counts a single cent above the ceiling", () => {
    expect(evaluateRemuneration({ grossCents: CEILING_CENTS + 1 }).excessCents).toBe(1);
  });

  it("rejects negative or fractional amounts", () => {
    expect(() => evaluateRemuneration({ grossCents: -1 })).toThrow(RangeError);
    expect(() => evaluateRemuneration({ grossCents: 10.5 })).toThrow(RangeError);
  });

  it("always carries the triage caveat", () => {
    expect(evaluateRemuneration({ grossCents: 1 }).caveat).toContain("Alerta de triagem");
  });
});

describe("parseMoneyToCents", () => {
  it("reads Brazilian and plain decimal formats", () => {
    expect(parseMoneyToCents("46.366,19")).toBe(4_636_619);
    expect(parseMoneyToCents("46366.19")).toBe(4_636_619);
    expect(parseMoneyToCents("R$ 1.000")).toBe(100_000);
    expect(parseMoneyToCents("")).toBe(0);
  });

  it("rejects malformed values", () => {
    expect(() => parseMoneyToCents("abc")).toThrow();
    expect(() => parseMoneyToCents("1,2,3")).toThrow();
  });
});

describe("parsePeriod", () => {
  it("accepts AAAA-MM and rejects other shapes", () => {
    expect(parsePeriod("2026-03")).toBe("2026-03");
    expect(() => parsePeriod("2026-13")).toThrow();
    expect(() => parsePeriod("03/2026")).toThrow();
  });
});
