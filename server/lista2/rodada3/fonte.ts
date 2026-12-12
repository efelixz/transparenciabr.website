/**
 * Lista 2 · Rodada 3 (itens 11–15) — base de fonte/lacuna.
 * Reutiliza a validação oficial da rodada 3 da lista 1 e acrescenta fonte de
 * pesquisa identificada (ex.: DIEESE), que NÃO é fonte oficial: o tipo carrega
 * a natureza para a UI nunca rotular pesquisa como dado do governo.
 */
export { dataIsoValida, parseNumeroBr, parseDataBr, textoLimpo, urlOficial } from "../../rodada3/fonte";
export type { FonteOficial, Lacuna } from "../../rodada3/fonte";
import { dataIsoValida, urlOficial, type FonteOficial } from "../../rodada3/fonte";

export type FonteIdentificada = {
  nome: string;
  url: string;
  coletadoEm: string;
  natureza: "oficial" | "pesquisa-identificada";
  /** Metodologia publicada (obrigatória p/ pesquisa: sem ela não entra). */
  metodologiaUrl?: string;
};

/** Domínios de pesquisa aceitos por nome — lista fechada, nunca "qualquer site". */
const DOMINIOS_PESQUISA = ["dieese.org.br"];

export function problemasDaFonteIdentificada(f: Partial<FonteIdentificada> | null | undefined): string[] {
  if (!f) return ["fonte ausente"];
  const p: string[] = [];
  if (!f.nome?.trim()) p.push("fonte sem nome");
  if (!dataIsoValida(f.coletadoEm)) p.push("fonte sem data de coleta ISO válida");
  let host = "";
  try { const u = new URL(f.url ?? ""); if (u.protocol !== "https:") p.push("fonte sem https"); host = u.hostname; }
  catch { p.push("fonte sem URL válida"); }
  if (f.natureza === "oficial") {
    if (!urlOficial(f.url)) p.push("fonte oficial fora de domínio oficial (.gov.br/.jus.br/.leg.br)");
  } else if (f.natureza === "pesquisa-identificada") {
    if (!DOMINIOS_PESQUISA.some((d) => host === d || host.endsWith(`.${d}`)))
      p.push("pesquisa fora da lista de instituições identificadas (hoje: DIEESE)");
    if (!f.metodologiaUrl) p.push("pesquisa sem URL de metodologia publicada");
  } else p.push("natureza da fonte não declarada (oficial | pesquisa-identificada)");
  return p;
}

export const fonteValida = (f: Partial<FonteIdentificada> | null | undefined): f is FonteIdentificada =>
  problemasDaFonteIdentificada(f).length === 0;

export const comoFonteIdentificada = (f: FonteOficial): FonteIdentificada => ({ ...f, natureza: "oficial" });
