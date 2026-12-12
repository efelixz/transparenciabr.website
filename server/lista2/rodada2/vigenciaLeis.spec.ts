import { describe, expect, it } from "vitest";
import { calcularVigencia, montarCalendarioVigencia, montarComoIssoTeAfetaLei, type LeiVigencia } from "./vigenciaLeis";

// FIXTURES FICTÍCIAS: lei, datas e grupos inventados para teste.
const fonteOficial = { nome: "Diário Oficial fictício", url: "https://example.gov.br/lei", tipo: "oficial" as const, coletadoEm: "2026-12-11" };
const lei: LeiVigencia = {
  id: "lei-1", rotulo: "Lei fictícia nº 1/2026", ementa: "Ementa fictícia.",
  dataPublicacao: "2026-12-01",
  textoVigenciaOficial: "Art. 9º Esta Lei entra em vigor após decorridos 90 dias de sua publicação oficial.",
  regraVigencia: { tipo: "vacatio_dias", dias: 90 },
  fonte: fonteOficial,
  quemAfeta: [{ grupo: "empresas fictícias", descricao: "precisam se adaptar (fictício)", fonte: fonteOficial }],
};

describe("item 9 — calendário de vigência: só texto oficial", () => {
  it("vacatio do texto oficial calcula a data com explicação", () => {
    const resultado = calcularVigencia(lei);
    expect(resultado).toMatchObject({ estado: "confirmada", dataVigencia: "2027-03-01" });
  });

  it("data expressa e na-publicação só com trecho oficial presente", () => {
    expect(calcularVigencia({ ...lei, regraVigencia: { tipo: "data_expressa", data: "2027-01-15" } }))
      .toMatchObject({ estado: "confirmada", dataVigencia: "2027-01-15" });
    expect(calcularVigencia({ ...lei, regraVigencia: { tipo: "na_publicacao" } }))
      .toMatchObject({ estado: "confirmada", dataVigencia: "2026-12-01" });
  });

  it("sem trecho/regra/fonte oficial: estado honesto, nunca presumir", () => {
    for (const variacao of [
      { ...lei, textoVigenciaOficial: null },
      { ...lei, regraVigencia: null },
      { ...lei, fonte: { ...fonteOficial, tipo: "noticia" as const } },
    ]) {
      const resultado = calcularVigencia(variacao);
      expect(resultado.estado).toBe("vigencia_nao_confirmada");
      expect(resultado.dataVigencia).toBeNull();
    }
  });

  it("calendário separa próximas, em vigor e sem vigência confirmada", () => {
    const calendario = montarCalendarioVigencia(
      [lei, { ...lei, id: "lei-2", regraVigencia: { tipo: "na_publicacao" } }, { ...lei, id: "lei-3", textoVigenciaOficial: null }],
      "2026-12-12",
    );
    expect(calendario.proximas.map((i) => i.lei.id)).toEqual(["lei-1"]);
    expect(calendario.jaEmVigor.map((i) => i.lei.id)).toEqual(["lei-2"]);
    expect(calendario.semVigenciaConfirmada.map((i) => i.lei.id)).toEqual(["lei-3"]);
  });

  it("quem afeta sem fonte oficial cai; ComoIssoTeAfeta separa fato e incerteza", () => {
    const semFonte = montarComoIssoTeAfetaLei({
      ...lei,
      quemAfeta: [{ grupo: "grupo fictício", descricao: "x", fonte: { ...fonteOficial, tipo: "noticia" } }],
    });
    expect(semFonte.oQueAconteceu.some((i) => i.text.includes("grupo fictício"))).toBe(false);
    expect(semFonte.incertezas.join(" ")).toMatch(/sem fonte oficial/);
    const comFonte = montarComoIssoTeAfetaLei(lei);
    expect(comFonte.completeness).toBe("parcial");
    expect(comFonte.oQueAconteceu.every((i) => i.evidence === "fato" && i.source.url)).toBe(true);
    expect(comFonte.reviewed).toBe(false);
  });
});
