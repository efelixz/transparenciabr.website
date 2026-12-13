/**
 * Lista 4 · Rodada 2 (itens 6–10) — político em profundidade.
 * Base comum: reutiliza a validação de fonte oficial das rodadas anteriores
 * (nome do órgão + URL https em domínio oficial + data de coleta ISO).
 * Lacuna é resultado de primeira classe: ausência de dado nunca vira zero,
 * lista vazia muda nem estimativa disfarçada.
 */
export {
  dataIsoValida, diasEntre, parseDataBr, parseNumeroBr, problemasDaFonte,
  textoLimpo, urlOficial,
} from "../../rodada3/fonte";
export type { FonteOficial, Lacuna } from "../../rodada3/fonte";
import { problemasDaFonte, type FonteOficial, type Lacuna } from "../../rodada3/fonte";

export const fonteOficialValida = (
  f: Partial<FonteOficial> | null | undefined,
): f is FonteOficial => problemasDaFonte(f).length === 0;

export const lacuna = (motivo: string, status: Lacuna["status"] = "sem-dado"): Lacuna =>
  ({ status, motivo });

export const arred2 = (n: number) => Math.round(n * 100) / 100;

/** Normaliza nome p/ comparação/chave (sem acento/caixa/espaço duplo). */
export const normalizarNome = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** CPF/CNPJ formatado ou sequência longa de dígitos — nunca exibir como nome. */
export const pareceDocumento = (s: string) =>
  /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(s) || /\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/.test(s);
