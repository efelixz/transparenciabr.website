import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COBERTURA_ATUALIZADO_EM, COBERTURA_DOCUMENTO_FONTE, MODULOS_COBERTURA } from "./cobertura";

/**
 * O inventário em código não pode divergir do documento-fonte nem declarar
 * cobertura que o documento não declara.
 */
describe("inventário de cobertura", () => {
  const documento = readFileSync(path.resolve(process.cwd(), COBERTURA_DOCUMENTO_FONTE), "utf8");

  it("data do inventário é a data declarada no documento-fonte", () => {
    expect(documento).toContain("Atualizado em 2026-12-12");
    expect(COBERTURA_ATUALIZADO_EM).toBe("2026-12-12");
  });

  it("todo módulo exibido continua citado no documento-fonte", () => {
    expect(MODULOS_COBERTURA.length).toBeGreaterThanOrEqual(15);
    for (const item of MODULOS_COBERTURA) {
      // "Como isso te afeta?" aparece entre aspas no documento.
      const nome = item.modulo.replace("?", "");
      expect(documento, `módulo ausente do inventário: ${item.modulo}`).toContain(nome);
    }
  });

  it("todo módulo nomeia produção, código local e lacuna — nenhum estado vazio", () => {
    for (const item of MODULOS_COBERTURA) {
      expect(item.producao.length).toBeGreaterThan(20);
      expect(item.codigoLocal.length).toBeGreaterThan(20);
      expect(item.lacuna.length).toBeGreaterThan(20);
    }
  });

  it("não declara como produção o que o inventário marca como ausente", () => {
    const texto = JSON.stringify(MODULOS_COBERTURA);
    // Fatos do inventário de 2026-12-12 que a página não pode inverter.
    expect(texto).toContain("80 dos 81 senadores");
    expect(texto).toContain("Nenhum dossiê confirmado");
    expect(texto).toContain("Nada publicado");
  });
});
