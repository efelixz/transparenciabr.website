/**
 * Lista 4 · Rodada 1 (itens 1–5) — dinheiro público rastreável.
 * Base comum: fato só com fonte oficial identificada (nome do órgão, URL
 * https em domínio oficial, data de coleta), reutilizando server/rodada3.
 * Lacuna é explícita e nunca vira zero; imprensa não entra nesta camada.
 * CPF nunca é aceito nem exibido; CNPJ (PJ) só serve como chave interna de
 * agrupamento e não é incluído nas saídas.
 */
export { dataIsoValida, problemasDaFonte, textoLimpo, urlOficial } from "../../rodada3/fonte";
export type { FonteOficial, Lacuna } from "../../rodada3/fonte";
import { problemasDaFonte, type FonteOficial } from "../../rodada3/fonte";

export const fonteOficialValida = (f: Partial<FonteOficial> | null | undefined): f is FonteOficial =>
  problemasDaFonte(f).length === 0;

export const normalizarNome = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const arred2 = (n: number) => Math.round(n * 100) / 100;

/** Valor monetário documentado: null = lacuna; 0 documentado é fato, não lacuna. */
export const valorDocumentadoValido = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

/**
 * Documento da empresa: só CNPJ (14 dígitos) é aceito como chave interna.
 * 11 dígitos = CPF de pessoa física: registro rejeitado, nunca exibido.
 */
export function problemasDoDocumentoEmpresa(doc: unknown): string[] {
  if (doc === undefined || doc === null) return [];
  if (typeof doc !== "string") return ["documento da empresa inválido"];
  const digitos = doc.replace(/\D/g, "");
  if (digitos.length === 11) return ["documento de pessoa física (CPF) não é aceito nem exibido nesta camada"];
  if (digitos.length !== 14) return ["documento da empresa deve ser CNPJ (14 dígitos) ou ausente"];
  return [];
}

export const chaveEmpresa = (nome: string, documento?: string | null): string => {
  const digitos = (documento ?? "").replace(/\D/g, "");
  return digitos.length === 14 ? `cnpj:${digitos}` : `nome:${normalizarNome(nome)}`;
};
