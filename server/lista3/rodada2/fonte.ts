/**
 * Lista 3 · Rodada 2 (itens 6–10) — base de fonte/lacuna.
 * Reutiliza a validação oficial das rodadas anteriores e mantém lista FECHADA
 * de instituições de pesquisa identificada (índices imobiliários: Fipe e FGV;
 * DIEESE herdado). Pesquisa nunca é rotulada como dado do governo: a natureza
 * viaja no tipo e a metodologia publicada é obrigatória.
 */
export { dataIsoValida, parseNumeroBr, parseDataBr, textoLimpo, urlOficial } from "../../rodada3/fonte";
export type { FonteOficial, Lacuna } from "../../rodada3/fonte";
import { dataIsoValida, urlOficial } from "../../rodada3/fonte";

export type FonteIdentificada = {
  nome: string;
  url: string;
  coletadoEm: string;
  natureza: "oficial" | "pesquisa-identificada";
  /** Metodologia publicada (obrigatória p/ pesquisa: sem ela não entra). */
  metodologiaUrl?: string;
};

/** Domínios de pesquisa aceitos por nome — lista fechada, nunca "qualquer site". */
const DOMINIOS_PESQUISA = ["dieese.org.br", "fipe.org.br", "fgv.br"];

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
      p.push("pesquisa fora da lista de instituições identificadas (hoje: DIEESE, Fipe, FGV)");
    if (!f.metodologiaUrl) p.push("pesquisa sem URL de metodologia publicada");
    else {
      try { if (new URL(f.metodologiaUrl).protocol !== "https:") p.push("metodologia sem https"); }
      catch { p.push("metodologia sem URL válida"); }
    }
  } else p.push("natureza da fonte não declarada (oficial | pesquisa-identificada)");
  return p;
}

export const fonteValida = (f: Partial<FonteIdentificada> | null | undefined): f is FonteIdentificada =>
  problemasDaFonteIdentificada(f).length === 0;

/** Normaliza nome de cidade/bairro p/ comparação (sem acento/caixa/espaço duplo). */
export const normalizarNome = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const arred2 = (n: number) => Math.round(n * 100) / 100;
