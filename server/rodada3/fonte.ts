/**
 * Base comum da Rodada 3 (itens 11–15): fonte oficial obrigatória.
 *
 * Regra de código, não de texto: nenhum registro dos módulos desta pasta é
 * válido sem fonte oficial (nome + URL https em domínio oficial brasileiro +
 * data de coleta). Notícia é camada separada e NÃO entra aqui — quem quiser
 * exibir notícia usa a camada de imprensa existente, rotulada como notícia.
 */

export type FonteOficial = {
  /** Órgão/publicação oficial (ex.: "STF — Composição Atual"). */
  nome: string;
  url: string;
  /** Data em que o valor foi coletado/conferido na fonte (ISO yyyy-mm-dd). */
  coletadoEm: string;
  /** Atualização declarada pela própria fonte, quando ela declara (ISO). */
  atualizadoNaFonteEm?: string;
};

/** Lacuna explícita: ausência de dado nunca vira zero nem lista vazia muda. */
export type Lacuna = {
  status: "indisponivel" | "sem-dado" | "nao-calculado";
  motivo: string;
};

const SUFIXOS_OFICIAIS = [".gov.br", ".jus.br", ".leg.br", ".mp.br", ".def.br"];

export function urlOficial(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      SUFIXOS_OFICIAIS.some((s) => u.hostname === s.slice(1) || u.hostname.endsWith(s))
    );
  } catch {
    return false;
  }
}

const ISO_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function dataIsoValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !ISO_DATA.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/** Devolve lista de problemas; vazia = fonte válida. */
export function problemasDaFonte(fonte: Partial<FonteOficial> | null | undefined): string[] {
  if (!fonte) return ["fonte ausente"];
  const problemas: string[] = [];
  if (!fonte.nome?.trim()) problemas.push("fonte sem nome do órgão/publicação");
  if (!urlOficial(fonte.url)) problemas.push("fonte sem URL https em domínio oficial (.gov.br/.jus.br/.leg.br)");
  if (!dataIsoValida(fonte.coletadoEm)) problemas.push("fonte sem data de coleta ISO válida");
  if (fonte.atualizadoNaFonteEm !== undefined && !dataIsoValida(fonte.atualizadoNaFonteEm)) {
    problemas.push("data de atualização da fonte inválida");
  }
  return problemas;
}

/**
 * Número brasileiro ("R$ 1.234.567,89", "56,0%") -> number.
 * Inválido/ausente vira null, nunca zero. "5.30" (decimal anglo) é rejeitado
 * por ambiguidade, como em server/local/transporte.ts.
 */
export function parseNumeroBr(bruto: unknown): number | null {
  if (typeof bruto === "number") return Number.isFinite(bruto) ? bruto : null;
  if (typeof bruto !== "string") return null;
  const texto = bruto.replace(/R\$\s?/g, "").replace(/%$/, "").trim();
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(texto)) return null;
  const valor = Number(texto.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(valor) ? valor : null;
}

/** "dd/mm/aaaa" ou ISO -> ISO; inválido -> null. */
export function parseDataBr(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const texto = bruto.trim();
  if (dataIsoValida(texto as unknown)) return texto;
  const m = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return dataIsoValida(iso) ? iso : null;
}

/** Dias inteiros entre duas datas ISO (b - a); null se alguma inválida. */
export function diasEntre(a: string, b: string): number | null {
  if (!dataIsoValida(a) || !dataIsoValida(b)) return null;
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function textoLimpo(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const t = bruto.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > 0 ? t : null;
}
