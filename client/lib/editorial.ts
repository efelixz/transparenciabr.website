/**
 * Regras editoriais compartilhadas: deduplicação e rótulos honestos.
 * Monitoramento (descoberta jornalística) nunca é acusação nem condenação.
 */

export function normalizeEditorialKey(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s[-|–—].*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Chave canônica de link: sem hash, sem barra final, host em minúsculas. */
export function canonicalLinkKey(value: string | null | undefined): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    url.hash = "";
    return `${url.protocol}//${url.host.toLowerCase()}${url.pathname.replace(/\/$/, "")}${url.search}`;
  } catch {
    return "";
  }
}

/**
 * Remove duplicatas mantendo a primeira ocorrência. Dois registros são o
 * mesmo quando compartilham id, link canônico ou título normalizado.
 * Registros sem nenhuma chave são mantidos (não dá para afirmar duplicata).
 */
export function dedupeEditorialItems<T>(
  items: T[],
  keys: (item: T) => { id?: string | null; link?: string | null; title?: string | null },
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const { id, link, title } = keys(item);
    const candidates = [
      id ? `id:${id}` : "",
      canonicalLinkKey(link) ? `link:${canonicalLinkKey(link)}` : "",
      normalizeEditorialKey(title) ? `title:${normalizeEditorialKey(title)}` : "",
    ].filter(Boolean);
    if (candidates.length > 0 && candidates.some((key) => seen.has(key))) continue;
    candidates.forEach((key) => seen.add(key));
    result.push(item);
  }
  return result;
}

export type EditorialStage = "monitoramento" | "dossie" | "investigacao" | "julgamento" | "condenado" | "encerrado" | "desconhecido";

export function editorialStageLabel(stage: EditorialStage): string {
  switch (stage) {
    case "monitoramento": return "Em monitoramento — ainda não é dossiê confirmado";
    case "dossie": return "Dossiê com vínculo documentado";
    case "investigacao": return "Em investigação — sem conclusão";
    case "julgamento": return "Em julgamento — sem decisão final";
    case "condenado": return "Condenação registrada na fonte";
    case "encerrado": return "Encerrado ou arquivado";
    default: return "Status editorial não informado";
  }
}

export const PRESUNCAO_INOCENCIA =
  "Presunção de inocência: ser citado, investigado ou monitorado não significa culpa. " +
  "Só há condenação quando uma decisão judicial assim o declarar, e decisões podem ser revistas em recurso.";
