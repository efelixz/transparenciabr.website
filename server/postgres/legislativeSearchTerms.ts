/**
 * Expansão de sinônimos da busca de matérias legislativas.
 *
 * Motivo: a ementa oficial da PEC 26/2026 (EC 143/2026) fala em
 * "financiamento de campanhas eleitorais por pessoas jurídicas", não na
 * expressão "financiamento empresarial" que o cidadão digita. Sem
 * expansão, a busca retornava vazio mesmo com a matéria importada.
 *
 * Regra de honestidade: a expansão só amplia o conjunto de termos
 * buscados nos campos oficiais (ementa/resumo, tipo, número/ano,
 * situação, órgão). Nunca fabrica resultado: se nenhuma matéria
 * importada contém os termos, a busca continua vazia.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

const SYNONYM_GROUPS: Array<{ trigger: RegExp; terms: string[] }> = [
  {
    trigger: /financiamento empresarial|doacao de empresas|doacoes de empresas|financiamento de campanha|financiamento eleitoral/,
    terms: [
      "financiamento empresarial",
      "financiamento de campanha",
      "financiamento eleitoral",
      "pessoas juridicas",
      "doacoes de empresas",
      "pec 26/2026",
      "emenda constitucional 143",
    ],
  },
  {
    trigger: /\bec\s*143\b|emenda constitucional 143/,
    terms: ["emenda constitucional 143", "ec 143", "pec 26/2026", "pec 26", "ajuste fiscal"],
  },
  {
    trigger: /\bpec\s*26(\/2026)?\b/,
    terms: ["pec 26/2026", "pec 26", "emenda constitucional 143", "ec 143", "ajuste fiscal"],
  },
  {
    trigger: /cide[- ]?digital|\bpl\s*6155\b|6155\/2026/,
    terms: ["cide-digital", "cide digital", "pl 6155/2026", "6155", "ajuste fiscal"],
  },
  {
    trigger: /ajuste fiscal/,
    terms: ["ajuste fiscal", "pec 26/2026", "ec 143", "emenda constitucional 143", "pl 6155/2026"],
  },
];

export function expandLegislativeSearch(raw: string): string[] {
  const original = raw.trim();
  if (!original) return [];
  const normalized = normalizeSearchText(original);
  const terms = new Set<string>([original]);
  for (const group of SYNONYM_GROUPS) {
    if (group.trigger.test(normalized)) {
      for (const term of group.terms) terms.add(term);
    }
  }
  return [...terms];
}
