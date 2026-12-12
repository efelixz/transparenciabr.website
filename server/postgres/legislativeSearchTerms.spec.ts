// @vitest-environment node
import { describe, expect, it } from "vitest";
import { expandLegislativeSearch } from "./legislativeSearchTerms";

describe("expandLegislativeSearch", () => {
  it("maps 'financiamento empresarial' to the official wording of PEC 26/2026 (EC 143/2026)", () => {
    const terms = expandLegislativeSearch("financiamento empresarial");
    expect(terms).toContain("financiamento empresarial");
    expect(terms).toContain("financiamento de campanha");
    expect(terms).toContain("pessoas juridicas");
    expect(terms).toContain("pec 26/2026");
    expect(terms).toContain("emenda constitucional 143");
  });

  it("maps EC 143 and PEC 26 to each other and to the fiscal package", () => {
    expect(expandLegislativeSearch("EC 143/2026")).toContain("pec 26/2026");
    expect(expandLegislativeSearch("PEC 26/2026")).toContain("emenda constitucional 143");
    expect(expandLegislativeSearch("Cide Digital")).toContain("pl 6155/2026");
  });

  it("keeps unrelated searches untouched and ignores empty input", () => {
    expect(expandLegislativeSearch("saúde pública")).toEqual(["saúde pública"]);
    expect(expandLegislativeSearch("   ")).toEqual([]);
  });
});
