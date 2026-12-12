// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  avaliarOrgao,
  CRITERIOS_TRANSPARENCIA,
  montarRanking,
  type CriterioId,
  type EvidenciaCriterio,
  type OrgaoAvaliado,
} from "./rankingTransparencia";

function evidencia(pontos: number): EvidenciaCriterio {
  return {
    pontos,
    descricao: "Conferido na página de dados abertos (fixture de teste).",
    url: "https://www.gov.br/exemplo/dados-abertos",
    coletadoEm: "2026-12-12",
  };
}

function orgao(nome: string, pontos: Partial<Record<CriterioId, number>>): OrgaoAvaliado {
  const evidencias: OrgaoAvaliado["evidencias"] = {};
  for (const [criterio, valor] of Object.entries(pontos)) {
    evidencias[criterio as CriterioId] = evidencia(valor as number);
  }
  return { id: nome.toLowerCase(), nome, url: "https://www.gov.br/exemplo", evidencias };
}

const COMPLETO = { completude: 35, atualizacao: 25, reutilizacao: 20, formato: 20 };

describe("ranking de transparência (item 20)", () => {
  it("metodologia aberta: 4 critérios somando 100, cada um com evidência esperada", () => {
    expect(CRITERIOS_TRANSPARENCIA.map((c) => c.id)).toEqual([
      "completude",
      "atualizacao",
      "reutilizacao",
      "formato",
    ]);
    expect(CRITERIOS_TRANSPARENCIA.reduce((s, c) => s + c.maximo, 0)).toBe(100);
    for (const c of CRITERIOS_TRANSPARENCIA) expect(c.evidenciaEsperada.length).toBeGreaterThan(20);
  });

  it("pontua só com evidência em todos os critérios", () => {
    const avaliado = avaliarOrgao(orgao("OrgaoA", COMPLETO));
    expect(avaliado.status).toBe("pontuado");
    expect(avaliado.total).toBe(100);
    expect(avaliado.criteriosSemEvidencia).toEqual([]);
  });

  it("sem evidência em um critério = não pontuado, total null (nunca zero)", () => {
    const parcial = orgao("OrgaoB", { completude: 35, atualizacao: 25, reutilizacao: 20 });
    const avaliado = avaliarOrgao(parcial);
    expect(avaliado.status).toBe("nao-pontuado");
    expect(avaliado.total).toBeNull();
    expect(avaliado.criteriosSemEvidencia).toEqual(["formato"]);
    // A evidência parcial continua visível por critério, sem virar nota.
    expect(avaliado.porCriterio.find((c) => c.criterio === "completude")?.pontos).toBe(35);
    expect(avaliado.porCriterio.find((c) => c.criterio === "formato")?.pontos).toBeNull();
  });

  it("evidência incompleta ou pontos fora da faixa não pontuam", () => {
    const semUrl = orgao("OrgaoC", COMPLETO);
    semUrl.evidencias.formato = { ...evidencia(20), url: "http://inseguro.exemplo" };
    expect(avaliarOrgao(semUrl).status).toBe("nao-pontuado");

    const foraDaFaixa = orgao("OrgaoD", { ...COMPLETO, completude: 36 });
    const avaliado = avaliarOrgao(foraDaFaixa);
    expect(avaliado.status).toBe("nao-pontuado");
    expect(avaliado.motivos.join(" ")).toMatch(/fora da faixa/);
  });

  it("empate divide a posição (1, 1, 3) e não pontuado vai ao final sem posição", () => {
    const ranking = montarRanking([
      orgao("Beta", { completude: 30, atualizacao: 20, reutilizacao: 15, formato: 15 }), // 80
      orgao("Alfa", { completude: 30, atualizacao: 20, reutilizacao: 15, formato: 15 }), // 80
      orgao("Gama", { completude: 20, atualizacao: 20, reutilizacao: 15, formato: 15 }), // 70
      orgao("Delta", { completude: 35 }), // sem evidência nos demais
    ]);
    expect(ranking.resultados.map((r) => [r.nome, r.posicao, r.total])).toEqual([
      ["Alfa", 1, 80],
      ["Beta", 1, 80],
      ["Gama", 3, 70],
      ["Delta", null, null],
    ]);
    expect(ranking.lacuna).toBeNull();
  });

  it("sem nenhum órgão avaliado, lacuna explícita em vez de ranking vazio mudo", () => {
    const ranking = montarRanking([]);
    expect(ranking.resultados).toEqual([]);
    expect(ranking.lacuna?.motivo).toMatch(/Nenhum órgão foi avaliado/);
    expect(ranking.metodologia.regra).toMatch(/nunca zero/);
  });
});
