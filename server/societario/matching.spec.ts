import { describe, expect, it } from "vitest";
import { centralCpfDigits, cpfCentralDigits, matchPartner, normalizeName } from "./matching";

// Dados fictícios apenas para testar a regra. Não são pessoas reais.
const candidates = [
  { id: "c1", name: "Fulano de Tal", cpfDigits: "12345678901" },
  { id: "c2", name: "Beltrana Exemplo", cpfDigits: "98765432100" },
];

describe("normalizeName", () => {
  it("ignores accents, case and punctuation", () => {
    expect(normalizeName("José  da Silva-Júnior")).toBe("JOSE DA SILVA JUNIOR");
  });
});

describe("CPF digits", () => {
  it("extracts the six central digits from a masked CPF", () => {
    expect(centralCpfDigits("***.345.678-**")).toBe("345678");
    expect(centralCpfDigits("12345")).toBeNull();
  });

  it("extracts positions 4 to 9 from a full CPF", () => {
    expect(cpfCentralDigits("12345678901")).toBe("456789");
  });
});

describe("matchPartner", () => {
  it("suggests a link only when name and central digits both match one candidate", () => {
    const outcome = matchPartner({ name: "Fulano de Tal", maskedCpf: "***.456.789-**" }, candidates);
    expect(outcome.status).toBe("vinculo_provavel");
    expect(outcome.status === "vinculo_provavel" && outcome.candidateId).toBe("c1");
  });

  it("does not link when only the name matches", () => {
    expect(matchPartner({ name: "Fulano de Tal", maskedCpf: "***.111.222-**" }, candidates).status).toBe("sem_correspondencia");
  });

  it("does not link when two candidates match, and lists them", () => {
    const twins = [...candidates, { id: "c3", name: "Fulano de Tal", cpfDigits: "00045678900" }];
    const outcome = matchPartner({ name: "Fulano de Tal", maskedCpf: "***.456.789-**" }, twins);
    expect(outcome.status).toBe("ambiguo");
    expect(outcome.status === "ambiguo" && outcome.candidateIds).toEqual(["c1", "c3"]);
  });

  it("refuses a partner whose CPF is not in the masked format", () => {
    expect(matchPartner({ name: "Fulano de Tal", maskedCpf: "" }, candidates).status).toBe("sem_correspondencia");
  });
});
