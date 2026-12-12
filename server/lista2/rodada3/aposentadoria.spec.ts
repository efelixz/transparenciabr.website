import { describe, expect, it } from "vitest";
import { idadeProgressivaExigida, pontosExigidos, simularAposentadoria } from "./aposentadoria";

// Fixtures sintéticas de regra (não são dados de pessoa real).
describe("item 11 · simulador de aposentadoria", () => {
  it("cronograma EC 103 bate com o INSS em 2026 (93/103 pontos; 59,5/64,5 anos)", () => {
    expect(pontosExigidos(2026, "mulher")).toBe(93);
    expect(pontosExigidos(2026, "homem")).toBe(103);
    expect(idadeProgressivaExigida(2026, "mulher")).toBe(59.5);
    expect(idadeProgressivaExigida(2026, "homem")).toBe(64.5);
    expect(pontosExigidos(2040, "mulher")).toBe(100); // teto
    expect(idadeProgressivaExigida(2040, "homem")).toBe(65); // teto
  });
  it("pós-reforma: só regra geral, rotulada simulação sem promessa/valor", () => {
    const r = simularAposentadoria({ sexo: "homem", idadeAnos: 65, anosContribuicao: 19, filiadoAntesDaReforma: false });
    expect(r.cenarios).toHaveLength(1);
    expect(r.cenarios[0]).toMatchObject({ regra: "geral", atendeAgora: false, faltam: { contribuicaoAnos: 1 } });
    expect(r.aviso).toMatch(/sem promessa/);
    expect(JSON.stringify(r)).not.toMatch(/valorBeneficio|R\$/);
  });
  it("pré-reforma: pontos/progressiva calculados; pedágio sem dado de 2019 = não calculado", () => {
    const r = simularAposentadoria({ sexo: "mulher", idadeAnos: 60, anosContribuicao: 33, filiadoAntesDaReforma: true });
    const pontos = r.cenarios.find((c) => c.regra === "pontos")!;
    expect(pontos.atendeAgora).toBe(true); // 93 pontos, 33 ≥ 30
    expect(r.cenarios.find((c) => c.regra === "pedagio-50")!.atendeAgora).toBeNull();
  });
  it("pedágio 50% exige faltar ≤2 anos em 2019; 100% dobra o que faltava + idade", () => {
    const r = simularAposentadoria({ sexo: "mulher", idadeAnos: 57, anosContribuicao: 30.5,
      filiadoAntesDaReforma: true, anosContribuicaoEm2019: 29 }); // faltava 1
    expect(r.cenarios.find((c) => c.regra === "pedagio-50")!.atendeAgora).toBe(true); // 30+0,5
    expect(r.cenarios.find((c) => c.regra === "pedagio-100")!.atendeAgora).toBe(false); // exige 31
    const longe = simularAposentadoria({ sexo: "mulher", idadeAnos: 57, anosContribuicao: 31.5,
      filiadoAntesDaReforma: true, anosContribuicaoEm2019: 20 });
    expect(longe.cenarios.find((c) => c.regra === "pedagio-50")!.lacuna?.motivo).toMatch(/até 2 anos/);
  });
  it("entrada inválida/sensível a mais é recusada", () => {
    expect(() => simularAposentadoria({ sexo: "mulher", idadeAnos: 10, anosContribuicao: 1, filiadoAntesDaReforma: true })).toThrow(/idadeAnos/);
  });
});
