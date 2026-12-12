import { expect, it } from "vitest";
import { DEFINITIONS, parseOfficialPoints } from "./sources";
import { baselinePolicies, brazilDate, economicInputHash } from "./policies";
import { aiConfiguration, validatePolicyDraft } from "./report";
import { economyChange } from "../../shared/economy";
import type { EconomySeries } from "../../shared/economy";
const series = (id: string, values: number[] = [4.5, 4.6]): EconomySeries => {
  const def = DEFINITIONS.find((item) => item.id === id)!;
  return {
    ...def,
    points: values.map((value, index) => ({
      value,
      period: `20260${index + 8}`,
      label: `Período ${index}`,
    })),
    collectedAt: "2026-11-19T12:00:00Z",
    checkedAt: "2026-11-19T12:00:00Z",
    lastError: null,
    isStale: false,
    publicationDate: null,
  };
};
it("keeps monthly inflation separate from the twelve-month accumulation and filters future dates", () => {
  const now = new Date("2026-11-19T12:00:00Z");
  const ipca = DEFINITIONS.find((item) => item.id === "ipca12")!;
  expect(
    parseOfficialPoints(
      ipca,
      [
        {
          id: "2265",
          resultados: [
            {
              series: [
                {
                  localidade: { id: "1" },
                  serie: { 202609: "4.58", 202610: "4.63", 202612: "9.00" },
                },
              ],
            },
          ],
        },
      ],
      now,
    ).map((point) => point.value),
  ).toEqual([4.58, 4.63]);
  expect(() =>
    parseOfficialPoints(ipca, [{ id: "63", resultados: [] }], now),
  ).toThrow(/Variável/);
  const selic = DEFINITIONS.find((item) => item.id === "selic")!;
  expect(
    parseOfficialPoints(
      selic,
      [
        { data: "19/11/2026", valor: "13.75" },
        { data: "09/12/2026", valor: "12.00" },
      ],
      now,
    ),
  ).toHaveLength(1);
  expect(() =>
    parseOfficialPoints(selic, [{ data: "31/02/2026", valor: "1" }], now),
  ).toThrow(/calendário/);
});
it("rejects missing values instead of turning them into zero and preserves quarter units", () => {
  const gdp = DEFINITIONS.find((item) => item.id === "gdpGrowth")!;
  expect(() =>
    parseOfficialPoints(
      gdp,
      [{}, { D1C: "1", D2C: "6562", D3C: "202602", D4C: "90707", V: ".." }],
      new Date("2026-11-19"),
    ),
  ).toThrow();
  const points = parseOfficialPoints(
    gdp,
    [
      {},
      {
        D1C: "1",
        D2C: "6562",
        D3C: "202602",
        D3N: "2º trimestre 2026",
        D4C: "90707",
        V: "1.9",
      },
    ],
    new Date("2026-11-19"),
  );
  expect(points[0].value).toBe(1.9);
  expect(economyChange(series("ipca12", [4.5, 4.6]))?.unit).toBe("p.p.");
});
it("creates reproducible proposals only with usable observations and leaves budgets unestimated", () => {
  expect(baselinePolicies([]).proposals).toEqual([]);
  const input = [series("unemployment"), series("gdpGrowth")];
  const base = baselinePolicies(input);
  expect(
    base.proposals.every(
      (proposal) =>
        proposal.evidenceIds.length > 0 &&
        proposal.cost.includes("Não estimado"),
    ),
  ).toBe(true);
  expect(economicInputHash(input)).toBe(economicInputHash(input));
  expect(economicInputHash(input)).not.toBe(
    economicInputHash([series("unemployment", [9, 8])]),
  );
  expect(brazilDate(new Date("2026-11-20T01:00:00Z"))).toBe("2026-11-19");
});
it("rejects AI proposals with invented numeric results or unknown policy identifiers", () => {
  const base = baselinePolicies([series("unemployment")]).proposals;
  const text = "Texto qualitativo que exige avaliação.";
  const proposal = {
    id: "skills",
    title: text,
    action: text,
    why: text,
    risks: [text],
    alternative: text,
    metrics: [text],
    distribution: text,
    missingEvidence: [text],
  };
  expect(() =>
    validatePolicyDraft(
      {
        proposals: [
          { ...proposal, why: "O PIB aumentará em 20% com este programa." },
        ],
      },
      base,
    ),
  ).toThrow();
  expect(() =>
    validatePolicyDraft({ proposals: [{ ...proposal, id: "invented" }] }, base),
  ).toThrow();
  expect(
    validatePolicyDraft({ proposals: [proposal] }, base)[0].cost,
  ).toContain("Não estimado");
});

it("reports AI configuration by variable name only, never by secret value", () => {
  const none = aiConfiguration({} as NodeJS.ProcessEnv);
  expect(none.configured).toBe(false);
  expect(none.missingVariables).toEqual(["OPENROUTER_API_KEY", "GOOGLE_GEMINI_API_KEY"]);
  const one = aiConfiguration({ OPENROUTER_API_KEY: "segredo-de-teste" } as NodeJS.ProcessEnv);
  expect(one.configured).toBe(true);
  expect(JSON.stringify(one)).not.toContain("segredo-de-teste");
});
