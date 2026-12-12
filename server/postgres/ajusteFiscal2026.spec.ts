// @vitest-environment node
import { describe, expect, it } from "vitest";
import { AJUSTE_FISCAL_2026_MATTERS, AJUSTE_FISCAL_2026_WINDOW } from "./ajusteFiscal2026";
import { parseVotesCliArgs } from "./importFederalVotes";

describe("ajuste fiscal 2026 vote import preparation", () => {
  it("targets PEC 26/2026 in both houses and PL 6155/2026 in both houses", () => {
    const labels = AJUSTE_FISCAL_2026_MATTERS.map((m) => `${m.house} ${m.type} ${m.number}/${m.year}`);
    expect(labels).toContain("senado PEC 26/2026");
    expect(labels).toContain("camara PEC 26/2026");
    expect(labels).toContain("camara PL 6155/2026");
    expect(labels).toContain("senado PL 6155/2026");
  });

  it("records the official scores without inventing the final Chamber PL score", () => {
    const pecCamara = AJUSTE_FISCAL_2026_MATTERS.find((m) => m.house === "camara" && m.type === "PEC")!;
    expect(pecCamara.expectedVotes).toEqual([
      { date: "2026-12-10", turn: "1º turno", favor: 356, against: 116, abstentions: 3 },
      { date: "2026-12-11", turn: "2º turno", favor: 362, against: 121, abstentions: 2 },
    ]);
    const plSenado = AJUSTE_FISCAL_2026_MATTERS.find((m) => m.house === "senado" && m.type === "PL")!;
    expect(plSenado.expectedVotes[0]).toMatchObject({ favor: 47, against: 25 });
  });

  it("--ajuste-fiscal-2026 sets the 09–12/12/2026 window with a safe ceiling", () => {
    const options = parseVotesCliArgs(["--ajuste-fiscal-2026"]);
    expect(options.start).toBe(AJUSTE_FISCAL_2026_WINDOW.start);
    expect(options.end).toBe(AJUSTE_FISCAL_2026_WINDOW.end);
    expect(options.maxVotingsPerHouse).toBeGreaterThanOrEqual(2000);
  });
});
