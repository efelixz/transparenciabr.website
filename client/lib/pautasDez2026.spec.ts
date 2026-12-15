import { describe, expect, it } from "vitest";
import {
  PAUTA_VETOS_17_12_2026,
  PAUTAS_DEZ_2026,
  impactoLdo2027,
  impactoLoa2027,
  impactoMaioridadePenal,
  impactoPautasDez2026,
} from "./pautasDez2026";

describe("impactoPautasDez2026 matcher", () => {
  it("shows the LDO ficha for PLN 2/2026 and LOA ficha for PLN 24/2026", () => {
    expect(impactoPautasDez2026({ codigoExibivel: "PLN 2/2026" })?.status).toContain("PLN 2/2026");
    expect(impactoPautasDez2026({ codigoExibivel: "PLN 24/2026" })?.status).toContain("PLN 24/2026");
    expect(impactoPautasDez2026({ codigoExibivel: "PLN 2/2026" })?.status).toContain("aguardando votação");
  });

  it("shows the maioridade penal ficha for the PECs and by subject", () => {
    expect(impactoPautasDez2026({ codigoExibivel: "PEC 32/2015" })?.status).toContain("maioridade penal");
    expect(impactoPautasDez2026({ ementaOficial: "Altera o art. 228 para reduzir a maioridade penal para 16 anos" })?.status).toContain("maioridade penal");
  });

  it("does not match other years or unrelated matters", () => {
    expect(impactoPautasDez2026({ codigoExibivel: "PLN 2/2025" })).toBeNull();
    expect(impactoPautasDez2026({ codigoExibivel: "PL 1234/2024", ementaOficial: "Dispõe sobre saúde" })).toBeNull();
  });
});

describe("pautas de dezembro/2026 content honesty", () => {
  it("shows no plenary score before the votes happen", () => {
    for (const ficha of [impactoLdo2027(), impactoLoa2027()]) {
      const text = JSON.stringify(ficha);
      expect(text).toContain("Placar nominal só");
      expect(text).not.toMatch(/\d+x\d+ em sessão conjunta/);
    }
    expect(JSON.stringify(impactoLdo2027())).not.toContain("aprovada pelo Congresso");
    expect(JSON.stringify(impactoLoa2027())).not.toContain("aprovada pelo Congresso");
  });

  it("names the pending primary-source checks in every ficha", () => {
    for (const pauta of PAUTAS_DEZ_2026) {
      expect(pauta.confirmacaoPrimaria).toBe("pendente");
      expect(pauta.lacunas.length).toBeGreaterThanOrEqual(2);
      expect(pauta.lacunas.join(" ")).toMatch(/verificar|conferir/);
    }
    expect(JSON.stringify(impactoMaioridadePenal())).toContain("a maioridade penal continua aos 18 anos");
    expect(JSON.stringify(impactoMaioridadePenal())).toContain("308 votos");
  });

  it("keeps veto pauta as structured record with pending primary confirmation", () => {
    expect(PAUTA_VETOS_17_12_2026.confirmacaoPrimaria).toBe("pendente");
    expect(PAUTA_VETOS_17_12_2026.parciais + PAUTA_VETOS_17_12_2026.totais).toBe(PAUTA_VETOS_17_12_2026.totalAnunciado);
    expect(PAUTA_VETOS_17_12_2026.destaquesParciais.length).toBeGreaterThanOrEqual(2);
  });

  it("reflects the postponement to 17/12 at 12h and the updated veto count", () => {
    expect(PAUTA_VETOS_17_12_2026.totalAnunciado).toBe(36);
    expect(PAUTA_VETOS_17_12_2026.parciais).toBe(30);
    expect(PAUTA_VETOS_17_12_2026.totais).toBe(6);
    for (const ficha of [impactoLdo2027(), impactoLoa2027()]) {
      const text = JSON.stringify(ficha);
      expect(text).toContain("17/12/2026");
      expect(text).toContain("12h");
      expect(text).not.toContain("34 vetos");
      expect(text).not.toContain("prevista para terça-feira, 15/12/2026, 10h");
    }
    const ldo = PAUTAS_DEZ_2026.find((p) => p.codigo === "PLN 2/2026");
    const loa = PAUTAS_DEZ_2026.find((p) => p.codigo === "PLN 24/2026");
    expect(ldo?.sessaoPrevista).toContain("17/12/2026");
    expect(ldo?.sessaoPrevista).toContain("12h");
    expect(loa?.sessaoPrevista).toContain("17/12/2026");
    expect(loa?.sessaoPrevista).toContain("12h");
    expect(loa?.relator).toContain("Eduardo Braga");
  });
});
