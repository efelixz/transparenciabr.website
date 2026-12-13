import { describe, expect, it } from "vitest";
import { contrastLevel, contrastRatio, hslTokenToRgb, meetsAA, THEME_TOKENS } from "./rodada4-a11y";

describe("contraste WCAG", () => {
  it("preto sobre branco é 21:1 e cores iguais são 1:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("invalido", "#ffffff")).toBeNull();
  });

  it("converte token HSL do tema", () => {
    expect(hslTokenToRgb("0 0% 100%")).toEqual({ r: 255, g: 255, b: 255 });
    expect(hslTokenToRgb("38 100% 64%")).not.toBeNull();
  });

  it("pares principais do tema atual passam em AA para texto normal", () => {
    // Evidência automatizada do item 20: se um token mudar e quebrar AA,
    // este teste falha antes de ir ao ar.
    expect(meetsAA(THEME_TOKENS.foreground, THEME_TOKENS.background)).toBe(true);
    expect(meetsAA(THEME_TOKENS.mutedForeground, THEME_TOKENS.background)).toBe(true);
    expect(meetsAA(THEME_TOKENS.mutedForeground, THEME_TOKENS.card)).toBe(true);
    expect(meetsAA(THEME_TOKENS.primary, THEME_TOKENS.background)).toBe(true);
    expect(meetsAA(THEME_TOKENS.primaryForeground, THEME_TOKENS.primary)).toBe(true);
  });

  it("classifica níveis e expõe o par destrutivo para decisão do coordenador", () => {
    expect(contrastLevel(7)).toBe("AAA");
    expect(contrastLevel(4.5)).toBe("AA");
    expect(contrastLevel(3)).toBe("AA-large");
    expect(contrastLevel(2.9)).toBe("fail");
    const destructive = contrastRatio(THEME_TOKENS.destructiveForeground, THEME_TOKENS.destructive);
    expect(destructive).not.toBeNull();
    // Lista 5 (item 6): token corrigido — AA para texto normal, não só grande.
    expect(meetsAA(THEME_TOKENS.destructiveForeground, THEME_TOKENS.destructive)).toBe(true);
    expect(meetsAA(THEME_TOKENS.destructive, THEME_TOKENS.background)).toBe(true);
  });
});
