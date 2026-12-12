/**
 * Rodada 2 — base comum de fonte documental.
 *
 * Regras do projeto aplicadas aqui: fato exige fonte oficial ou documento
 * público identificável; notícia é camada separada e rotulada, nunca prova
 * oficial; ausência de fonte é lacuna explícita, nunca preenchimento.
 */

export type TipoFonte = "oficial" | "documento_publico" | "noticia";

export interface FonteDocumental {
  nome: string;
  url: string;
  tipo: TipoFonte;
  /** Data de publicação do documento/notícia (AAAA-MM-DD), quando consta. */
  publicadoEm?: string | null;
  /** Data da coleta pelo portal (AAAA-MM-DD). */
  coletadoEm: string;
}

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Data AAAA-MM-DD real no calendário (rejeita 2026-02-30, texto livre etc.). */
export function dataIsoValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !DATA_ISO.test(valor)) return false;
  const data = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

export function urlHttpValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !valor.trim()) return false;
  try {
    const url = new URL(valor);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** Erros de uma fonte; lista vazia = fonte utilizável. Não corrige nem inventa. */
export function errosDaFonte(fonte: Partial<FonteDocumental> | null | undefined, rotulo = "fonte"): string[] {
  if (!fonte) return [`${rotulo}: ausente`];
  const erros: string[] = [];
  if (!fonte.nome?.trim()) erros.push(`${rotulo}: nome ausente`);
  if (!urlHttpValida(fonte.url)) erros.push(`${rotulo}: URL ausente ou inválida`);
  if (fonte.tipo !== "oficial" && fonte.tipo !== "documento_publico" && fonte.tipo !== "noticia") {
    erros.push(`${rotulo}: tipo deve ser oficial, documento_publico ou noticia`);
  }
  if (fonte.publicadoEm != null && !dataIsoValida(fonte.publicadoEm)) {
    erros.push(`${rotulo}: publicadoEm deve ser data AAAA-MM-DD válida ou null`);
  }
  if (!dataIsoValida(fonte.coletadoEm)) erros.push(`${rotulo}: coletadoEm deve ser data AAAA-MM-DD válida`);
  return erros;
}

export function fonteValida(fonte: Partial<FonteDocumental> | null | undefined): fonte is FonteDocumental {
  return errosDaFonte(fonte).length === 0;
}

/** Notícia nunca sustenta sozinha um fato oficial (voto, cumprimento, cargo). */
export function sustentaFatoOficial(fonte: FonteDocumental | null | undefined): boolean {
  return fonteValida(fonte) && fonte.tipo !== "noticia";
}
