import { describe, expect, it } from "vitest";
import type { RreoRow } from "../../fiscal/siconfi";
import { resumirImpostoPorFuncao } from "./imposto";

const COLUNA = "DESPESAS LIQUIDADAS ATÉ O BIMESTRE";
const linha = (conta: string, valor: number | null, coluna = COLUNA): RreoRow => ({
  exercicio: 2025, periodo: 6, cod_ibge: 3550308, uf: "SP",
  anexo: "RREO-Anexo 02", coluna, cod_conta: "x", conta, valor,
});

describe("Para onde vai seu imposto (RREO Anexo 02)", () => {
  it("calcula R$ de cada R$ 100 pela linha de total, ignorando subfunção", () => {
    const r = resumirImpostoPorFuncao([
      linha("Saúde", 300), linha("Atenção Básica", 999), // subfunção fora
      linha("Educação", 200), linha("TOTAL DAS DESPESAS", 1000),
      linha("Saúde", 1, "OUTRA COLUNA"),
    ], { coluna: COLUNA, ente: "São Paulo/SP" });
    expect(r.status).toBe("ok");
    expect(r.dados.totalCents).toBe(100_000);
    expect(r.dados.funcoes).toEqual([
      { funcao: "Saúde", valorCents: 30_000, percentual: 30, por100Reais: 30 },
      { funcao: "Educação", valorCents: 20_000, percentual: 20, por100Reais: 20 },
    ]);
    expect(r.dados.formula).toMatch(/100 ×/);
  });

  it("sem linha de total: valores sem percentual inventado", () => {
    const r = resumirImpostoPorFuncao([linha("Saúde", 300)], { coluna: COLUNA });
    expect(r.status).toBe("parcial");
    expect(r.dados.funcoes[0].por100Reais).toBeNull();
    expect(r.lacunas.join(" ")).toMatch(/total/);
  });

  it("sem linhas: lacuna explícita, nada de zero", () => {
    const r = resumirImpostoPorFuncao([], { coluna: COLUNA });
    expect(r.status).toBe("lacuna");
    expect(r.dados.funcoes).toEqual([]);
    expect(r.dados.totalCents).toBeNull();
  });

  it("função sem valor vira lacuna contada", () => {
    const r = resumirImpostoPorFuncao(
      [linha("Saúde", null), linha("Educação", 10), linha("TOTAL", 10)], { coluna: COLUNA });
    expect(r.lacunas.join(" ")).toMatch(/1 função/);
  });
});
