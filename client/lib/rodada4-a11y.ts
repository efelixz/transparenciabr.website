/**
 * Item 20 — Utilitários de acessibilidade (contraste WCAG 2.x e foco).
 * Puros e testáveis; usados pelos componentes novos da rodada 4 e pela
 * auditoria estática (scripts/rodada4-a11y-audit.mjs espelha a fórmula).
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = parseInt(match[1], 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

/** Converte o formato de token do global.css ("232 52% 7%") para RGB. */
export function hslTokenToRgb(token: string): Rgb | null {
  const match = /^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec(token.trim());
  if (!match) return null;
  const h = Number(match[1]) / 360;
  const s = Number(match[2]) / 100;
  const l = Number(match[3]) / 100;
  const hue = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue(p, q, h + 1 / 3) * 255),
    g: Math.round(hue(p, q, h) * 255),
    b: Math.round(hue(p, q, h - 1 / 3) * 255),
  };
}

function channelLuminance(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance({ r, g, b }: Rgb): number {
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

/** Razão de contraste WCAG (1–21). Aceita hex ou token HSL do tema. */
export function contrastRatio(foreground: string, background: string): number | null {
  const fg = hexToRgb(foreground) ?? hslTokenToRgb(foreground);
  const bg = hexToRgb(background) ?? hslTokenToRgb(background);
  if (!fg || !bg) return null;
  const [lighter, darker] = [relativeLuminance(fg), relativeLuminance(bg)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

export type ContrastLevel = "AAA" | "AA" | "AA-large" | "fail";

/** AA: 4.5:1 texto normal, 3:1 texto grande (≥18pt ou 14pt negrito). */
export function contrastLevel(ratio: number): ContrastLevel {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA-large";
  return "fail";
}

export function meetsAA(foreground: string, background: string, largeText = false): boolean {
  const ratio = contrastRatio(foreground, background);
  if (ratio === null) return false;
  return ratio >= (largeText ? 3 : 4.5);
}

/**
 * Classe de foco visível padrão da rodada 4 (alinhada ao :focus-visible global
 * e ao padrão já usado no Header). Nunca usar outline-none sem substituto.
 */
export const FOCUS_VISIBLE_CLASS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Alvo mínimo recomendado (WCAG 2.5.8 AA = 24px; prática do site = 44px). */
export const MIN_TARGET_CLASS = "min-h-11 min-w-11";

/** Tokens atuais do tema (client/global.css) para checagem automatizada. */
export const THEME_TOKENS = {
  background: "232 52% 7%",
  foreground: "220 30% 96%",
  card: "231 36% 12%",
  primary: "38 100% 64%",
  primaryForeground: "232 52% 9%",
  mutedForeground: "224 20% 73%",
  destructive: "0 78% 62%",
  destructiveForeground: "232 52% 9%",
} as const;
