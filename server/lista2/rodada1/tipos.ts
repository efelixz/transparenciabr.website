/**
 * Lista 2 · Rodada 1 — envelope comum (mesmo contrato das rodadas anteriores:
 * { status, fonte, coletadoEm, lacunas, dados }). Fato só com fonte oficial;
 * ausência de dado é lacuna explícita, nunca zero nem estimativa.
 */
export type StatusEnvelope = "ok" | "parcial" | "lacuna";

export interface Envelope<T> {
  status: StatusEnvelope;
  fonte: string;
  fonteUrl: string | null;
  periodo: string | null;
  limitacoes: string[];
  lacunas: string[];
  dados: T;
}

export const normalizarTexto = (valor: string): string =>
  valor.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** URL de fonte oficial: só https e host governamental/legislativo conhecido. */
export function fonteOficialUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    const oficial =
      host.endsWith(".gov.br") ||
      host.endsWith(".jus.br") ||
      host.endsWith(".leg.br") ||
      host.endsWith(".mp.br") ||
      host.endsWith(".tc.br");
    return oficial ? u.toString() : null;
  } catch {
    return null;
  }
}
