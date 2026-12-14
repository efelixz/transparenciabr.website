/**
 * Lista 50, Rodada 5, item 49 — Desempenho: orçamento travado.
 *
 * O orçamento já existe e já é medido de forma reproduzível:
 * ORCAMENTO_BUNDLE (Lista 4) = tetos de scripts/medir-bundle.mjs
 * (Lista 5), que sai com código 1 fora do orçamento. O que esta rodada
 * trava é a avaliação ÚNICA e completa — carga inicial + maior chunk
 * (incl. lazy, fora da carga inicial) + precache — com folga medida e
 * uma função-gate que LANÇA fora do orçamento, para CI/build falharem
 * em vez de só imprimir aviso. Medição continua sendo a do script
 * sobre o dist real; aqui nenhuma medição é inventada: sem medição
 * injetada, o resultado é lacuna, não "dentro do orçamento".
 */
import {
  avaliarBundle,
  avaliarPrecache,
  ORCAMENTO_BUNDLE,
  type ArquivoBundle,
} from "../../lista4/rodada4/desempenho";

export { ORCAMENTO_BUNDLE };
export type { ArquivoBundle };

export type MedicaoBundle = {
  cargaInicial: ArquivoBundle[];
  /** Todos os chunks JS/CSS do dist (lazy incluídos), com gzip medido. */
  todosChunks: ArquivoBundle[];
  precacheTamanhos: Record<string, number>;
  /** Quando/onde foi medido (ex.: "dist/spa, build de 2026-12-13"). */
  medidoEm: string;
};

export type AvaliacaoOrcamento = {
  medidoEm: string;
  orcamento: typeof ORCAMENTO_BUNDLE;
  /** null = gzip não medido em algum arquivo (excedente, nunca "ok"). */
  cargaInicialGzipBytes: number | null;
  /** Folga até o teto; negativa = estouro, null = não medido. */
  folgaCargaInicialBytes: number | null;
  maiorChunk: { nome: string; gzipBytes: number } | null;
  precacheBytes: number;
  dentroDoOrcamento: boolean;
  excedentes: string[];
};

export function avaliarOrcamentoTravado(medicao: MedicaoBundle): AvaliacaoOrcamento {
  const carga = avaliarBundle(medicao.cargaInicial);
  const precache = avaliarPrecache(medicao.precacheTamanhos);
  const excedentes = [...carga.excedentes, ...precache.excedentes];
  let maiorChunk: AvaliacaoOrcamento["maiorChunk"] = null;
  for (const chunk of medicao.todosChunks) {
    const gzip = chunk.gzipBytes ?? 0;
    if (!maiorChunk || gzip > maiorChunk.gzipBytes) {
      maiorChunk = { nome: chunk.nome, gzipBytes: gzip };
    }
    // Chunk lazy fora da carga inicial também tem teto: página pesada
    // continua pesada mesmo carregando depois.
    const jaNaCarga = medicao.cargaInicial.some((a) => a.nome === chunk.nome);
    if (!jaNaCarga && gzip > ORCAMENTO_BUNDLE.chunkUnicoGzipMaxBytes) {
      excedentes.push(
        `chunk ${chunk.nome} com ${gzip} bytes gzip acima de ${ORCAMENTO_BUNDLE.chunkUnicoGzipMaxBytes}`,
      );
    }
  }
  return {
    medidoEm: medicao.medidoEm,
    orcamento: ORCAMENTO_BUNDLE,
    cargaInicialGzipBytes: carga.totalGzipBytes,
    folgaCargaInicialBytes:
      carga.totalGzipBytes === null
        ? null
        : ORCAMENTO_BUNDLE.cargaInicialGzipMaxBytes - carga.totalGzipBytes,
    maiorChunk,
    precacheBytes: precache.totalBytes,
    dentroDoOrcamento: excedentes.length === 0,
    excedentes,
  };
}

/** Gate: fora do orçamento, lança com todos os excedentes (CI falha). */
export function exigirOrcamento(medicao: MedicaoBundle): AvaliacaoOrcamento {
  const avaliacao = avaliarOrcamentoTravado(medicao);
  if (!avaliacao.dentroDoOrcamento) {
    throw new Error(
      `orçamento de desempenho estourado (${avaliacao.medidoEm}): ${avaliacao.excedentes.join("; ")}`,
    );
  }
  return avaliacao;
}
