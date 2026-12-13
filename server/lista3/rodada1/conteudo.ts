import { fonteHttpsUrl, normalizarTexto } from "./tipos";

/**
 * Modelo de ENTRADA de conteúdo já aprovado editorialmente (itens 1–3).
 * Esta rodada não importa nem conhece o blog/notícias: o coordenador liga um
 * loader que entrega neste formato apenas o que já passou pela aprovação.
 * Aqui, de novo, só entra status "aprovado", com título, resumo e fonte
 * (nome + URL https) — o resto é descartado e contado, nunca completado.
 */
export interface ConteudoEntrada {
  id: string;
  titulo: string;
  resumo: string;
  /** Cidade do conteúdo; null = nacional/geral (não entra em edição de cidade). */
  cidade: string | null;
  uf?: string | null;
  fonteNome: string;
  fonteUrl: string;
  status: "aprovado" | "rascunho" | "em_revisao" | "rejeitado" | string;
  aprovadoEm?: string | null; // ISO
  publicadoEm?: string | null; // ISO
  [extra: string]: unknown; // ignorado na saída de propósito
}

export interface ConteudoAprovado {
  id: string;
  titulo: string;
  resumo: string;
  cidade: string | null;
  uf: string | null;
  fonteNome: string;
  fonteUrl: string;
  aprovadoEm: string | null;
}

export interface FiltroConteudo {
  aprovados: ConteudoAprovado[];
  descartadosNaoAprovados: number;
  descartadosSemFonteOuTitulo: number;
  duplicados: number;
}

/**
 * Filtra a entrada: só aprovado com título/resumo/fonte https, deduplicado
 * por id. Se `cidade` for informada, conteúdo de outra cidade (ou sem
 * cidade) não entra — edição da cidade não mistura pauta alheia.
 */
export function filtrarConteudosAprovados(
  entradas: ConteudoEntrada[],
  opts: { cidade?: string | null; limite?: number } = {},
): FiltroConteudo {
  const cidadeAlvo = opts.cidade ? normalizarTexto(opts.cidade) : null;
  const vistos = new Set<string>();
  const aprovados: ConteudoAprovado[] = [];
  let naoAprovados = 0;
  let semFonteOuTitulo = 0;
  let duplicados = 0;

  for (const e of entradas ?? []) {
    if (!e || e.status !== "aprovado") { naoAprovados++; continue; }
    const fonteUrl = fonteHttpsUrl(e.fonteUrl);
    const titulo = typeof e.titulo === "string" ? e.titulo.trim() : "";
    const resumo = typeof e.resumo === "string" ? e.resumo.trim() : "";
    if (!e.id || !titulo || !resumo || !e.fonteNome?.trim() || !fonteUrl) {
      semFonteOuTitulo++;
      continue;
    }
    if (cidadeAlvo && normalizarTexto(e.cidade ?? "") !== cidadeAlvo) continue;
    if (vistos.has(e.id)) { duplicados++; continue; }
    vistos.add(e.id);
    aprovados.push({
      id: e.id,
      titulo,
      resumo,
      cidade: e.cidade?.trim() || null,
      uf: e.uf?.trim().toUpperCase() || null,
      fonteNome: e.fonteNome.trim(),
      fonteUrl,
      aprovadoEm: e.aprovadoEm ?? null,
    });
    if (opts.limite && aprovados.length >= opts.limite) break;
  }
  return {
    aprovados,
    descartadosNaoAprovados: naoAprovados,
    descartadosSemFonteOuTitulo: semFonteOuTitulo,
    duplicados,
  };
}

export function lacunasDoFiltro(f: FiltroConteudo): string[] {
  const lacunas: string[] = [];
  if (f.descartadosNaoAprovados > 0)
    lacunas.push(`${f.descartadosNaoAprovados} conteúdo(s) fora do status "aprovado" foram excluídos (rascunho/revisão/rejeitado nunca é publicado aqui).`);
  if (f.descartadosSemFonteOuTitulo > 0)
    lacunas.push(`${f.descartadosSemFonteOuTitulo} conteúdo(s) aprovado(s) sem título, resumo ou fonte https foram excluídos.`);
  if (f.duplicados > 0)
    lacunas.push(`${f.duplicados} conteúdo(s) duplicado(s) por id foram removidos.`);
  return lacunas;
}
