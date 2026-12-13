import { describe, expect, it } from "vitest";
import { classificarCobertura, rotuloContador, zeroSeriaEnganoso } from "./estado-base";

const base = { rotulo: "dossiês com vínculo documentado", oQueFalta: "curadoria com documento primário" };

describe("classificarCobertura — zero nunca é dado de coleta ausente", () => {
  it("base vazia mesmo com filtro ativo: a causa é a base, não o filtro", () => {
    const c = classificarCobertura({ ...base, totalNaBase: 0, totalNoRecorte: 0, filtroAtivo: true });
    expect(c.estado).toBe("base_vazia");
    expect(c.explicacao).toContain("curadoria com documento primário");
    expect(rotuloContador(c, 0)).toBe("Sem coleta ainda");
    expect(zeroSeriaEnganoso(c)).toBe(true);
  });

  it("filtro sem resultado com base cheia: zero do recorte é legítimo e rotulado", () => {
    const c = classificarCobertura({ ...base, totalNaBase: 12, totalNoRecorte: 0, filtroAtivo: true });
    expect(c.estado).toBe("filtro_sem_resultado");
    expect(c.explicacao).toContain("12 registro(s) na base");
    expect(rotuloContador(c, 0)).toBe("0");
    expect(zeroSeriaEnganoso(c)).toBe(false);
  });

  it("filtro sem resultado sem total da base conhecido não inventa número", () => {
    const c = classificarCobertura({ ...base, totalNaBase: null, totalNoRecorte: 0, filtroAtivo: true });
    expect(c.estado).toBe("filtro_sem_resultado");
    expect(c.totalNaBase).toBeNull();
    expect(c.explicacao).not.toMatch(/\d+ registro/);
  });

  it("coleta falhou: totais null, nunca zero", () => {
    const c = classificarCobertura({ ...base, totalNaBase: 0, totalNoRecorte: 0, coletaFalhou: true });
    expect(c.estado).toBe("coleta_indisponivel");
    expect(c.totalNaBase).toBeNull();
    expect(c.totalNoRecorte).toBeNull();
    expect(rotuloContador(c, 0)).toBe("Indisponível");
  });

  it("coleta parcial sem registros não conclui ausência", () => {
    const c = classificarCobertura({ ...base, totalNaBase: null, totalNoRecorte: 0, coletaParcial: true, filtroAtivo: true });
    expect(c.estado).toBe("coleta_parcial");
    expect(zeroSeriaEnganoso(c)).toBe(true);
    expect(rotuloContador(c, 0)).toBe("Indisponível");
  });

  it("coleta parcial com registros mostra o número com aviso", () => {
    const c = classificarCobertura({ ...base, totalNaBase: null, totalNoRecorte: 3, coletaParcial: true });
    expect(c.estado).toBe("coleta_parcial");
    expect(rotuloContador(c, 3)).toBe("3");
    expect(c.explicacao).toContain("incompletos");
  });

  it("sem filtro, sem registros e coleta ok é base vazia", () => {
    const c = classificarCobertura({ ...base, totalNaBase: null, totalNoRecorte: 0 });
    expect(c.estado).toBe("base_vazia");
  });

  it("coletando sem registros: contador não é zero", () => {
    const c = classificarCobertura({ ...base, totalNaBase: null, totalNoRecorte: 0, coletando: true });
    expect(c.estado).toBe("coletando");
    expect(c.totalNoRecorte).toBeNull();
    expect(rotuloContador(c, 0)).toBe("Coletando…");
    expect(zeroSeriaEnganoso(c)).toBe(true);
  });

  it("com dados", () => {
    const c = classificarCobertura({ ...base, totalNaBase: 5, totalNoRecorte: 5, coletadoEm: "2026-12-13T00:00:00Z" });
    expect(c.estado).toBe("com_dados");
    expect(c.coletadoEm).toBe("2026-12-13T00:00:00Z");
    expect(rotuloContador(c, 5)).toBe("5");
  });
});
