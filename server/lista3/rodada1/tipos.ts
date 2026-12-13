/**
 * Lista 3 · Rodada 1 — envelope e validação de fonte no mesmo contrato das
 * listas anteriores: { status, fonte, fonteUrl, periodo, limitacoes, lacunas,
 * dados }. Fato só com fonte; ausência é lacuna explícita, nunca zero,
 * nunca estimativa sem rótulo. Reusa o envelope/fonte oficial da lista 2.
 */
export {
  fonteOficialUrl,
  normalizarTexto,
  type Envelope,
  type StatusEnvelope,
} from "../../lista2/rodada1/tipos";

import { normalizarTexto, type Envelope } from "../../lista2/rodada1/tipos";

/** URL https qualquer (fonte de conteúdo já aprovado editorialmente). */
export function fonteHttpsUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    if (/[\u0000-\u0020\u007f\\]/.test(url)) return null;
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

export const escaparXml = (valor: string): string =>
  valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

/** Data ISO AAAA-MM-DD válida (rejeita 2026-02-31). */
export function dataIsoValida(valor: string | null | undefined): valor is string {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/** Diferença em dias inteiros (b - a), só com datas ISO válidas. */
export function diferencaDias(a: string, b: string): number | null {
  if (!dataIsoValida(a) || !dataIsoValida(b)) return null;
  return Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000,
  );
}

export const slug = (valor: string): string =>
  normalizarTexto(valor).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "geral";

export function envelopeLacuna<T>(fonte: string, lacunas: string[], dados: T): Envelope<T> {
  return { status: "lacuna", fonte, fonteUrl: null, periodo: null, limitacoes: [], lacunas, dados };
}
