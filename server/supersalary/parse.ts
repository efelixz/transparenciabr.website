/** Converte valor monetário em texto para centavos. Aceita "46.366,19", "46366.19", "46366,19" e "46366". */
export function parseMoneyToCents(raw: string): number {
  const text = raw.trim().replace(/^R\$\s*/, "");
  if (!text) return 0;
  let normalized: string;
  if (text.includes(",")) {
    normalized = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    // "1.000" e "1.000.000" são separadores de milhar no padrão brasileiro.
    normalized = text.replace(/\./g, "");
  } else {
    normalized = text;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error(`Valor monetário inválido: "${raw}"`);
  const [whole, fraction = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export const SPHERES = ["executivo", "legislativo", "judiciario", "ministerio_publico"] as const;
export type Sphere = (typeof SPHERES)[number];

export function parsePeriod(raw: string): string {
  const value = raw.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error(`Período inválido (use AAAA-MM): "${raw}"`);
  return value;
}
