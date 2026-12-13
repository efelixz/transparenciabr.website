export const ORCAMENTO: {
  cargaInicialGzipMaxBytes: number;
  chunkUnicoGzipMaxBytes: number;
  precacheMaxBytes: number;
};

export interface ArquivoMedido {
  nome: string;
  bytes: number;
  gzipBytes: number;
}

export interface ResultadoMedicao {
  dirDist: string;
  cargaInicial: ArquivoMedido[];
  totalInicialBytes: number;
  totalInicialGzipBytes: number;
  maiorChunk: ArquivoMedido | null;
  chunks: ArquivoMedido[];
  precache: { arquivos: { nome: string; bytes: number | null }[]; totalBytes: number };
  orcamento: typeof ORCAMENTO;
  dentroDoOrcamento: boolean;
  excedentes: string[];
}

export function medirBundle(dirDist: string): ResultadoMedicao;
