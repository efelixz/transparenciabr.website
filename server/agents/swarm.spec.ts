import { describe, expect, it } from "vitest";
import { CEILING_CENTS } from "../supersalary/ceiling";
import { runSwarm, type RemunerationInput } from "./swarm";

const base: RemunerationInput = {
  period: "2026-03",
  sphere: "executivo",
  organization: "Órgão A",
  personName: "Servidor Exemplo",
  roleTitle: "Cargo",
  grossCents: CEILING_CENTS,
  indemnityCents: 0,
  sourceUrl: "https://example.org/fonte",
};

describe("runSwarm", () => {
  it("lists only records above the ceiling, largest excess first", () => {
    const output = runSwarm([
      { ...base, personName: "Dentro", grossCents: CEILING_CENTS - 100 },
      { ...base, personName: "Pequeno", grossCents: CEILING_CENTS + 100 },
      { ...base, personName: "Grande", grossCents: CEILING_CENTS, indemnityCents: 500_000 },
    ], []);
    expect(output.auditor.recordsReviewed).toBe(3);
    expect(output.auditor.findings.map((finding) => finding.personName)).toEqual(["Grande", "Pequeno"]);
    expect(output.auditor.findings[0].excessCents).toBe(500_000);
  });

  it("keeps the source URL in every finding text", () => {
    const output = runSwarm([{ ...base, grossCents: CEILING_CENTS + 1 }], []);
    expect(output.auditor.findings[0].text).toContain("https://example.org/fonte");
  });

  it("drafts a legal minute that does not state an accusation and requires review", () => {
    const output = runSwarm([{ ...base, grossCents: CEILING_CENTS + 1 }], []);
    const text = JSON.stringify(output.juridico);
    expect(text).toContain("não afirma irregularidade");
    expect(output.juridico.reviewNotice).toContain("Revisão por profissional habilitado");
  });

  it("states when no international reference is registered", () => {
    expect(runSwarm([], []).internacional.references).toEqual([]);
    expect(runSwarm([], []).internacional.notice).toContain("Nenhuma referência estrangeira verificada");
  });
});
