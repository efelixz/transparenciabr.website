/**
 * Lista 50 · Rodada 1 — espelho cliente dos contratos do servidor
 * (server/lista50/rodada1/contratos.ts). Duplicado de propósito:
 * o cliente não importa código de servidor. Manter os dois em sincronia.
 */

export interface Lacuna {
  codigo: string;
  descricao: string;
  fonteEsperada: string | null;
  fonteUrl: string | null;
}

export type EstadoConfirmacao =
  | "confirmado"
  | "eleito_sem_confirmacao_exercicio"
  | "lacuna_fonte"
  | "ambiguo";

export interface CargoAvaliado {
  officeCode: string;
  rotulo: string;
  jurisdicao: string | null;
  estado: EstadoConfirmacao;
  pessoa: string | null;
  fonteNome: string | null;
  fonteUrl: string | null;
  fonteAtualizadaEm: string | null;
  lacuna: Lacuna | null;
}

export type EstadoIdadeDados =
  | "atual"
  | "envelhecendo"
  | "desatualizado"
  | "sem_data_coleta"
  | "data_invalida";

export interface IdadeDadosFonte {
  fonte: string;
  fonteUrl: string | null;
  coletadoEm: string | null;
  atualizadoNaFonteEm: string | null;
  cadenciaDias: number;
  idadeDias: number | null;
  estado: EstadoIdadeDados;
  rotulo: string;
  lacuna: Lacuna | null;
}

export interface ResumoPresenca {
  presencasRegistradas: number;
  ausenciasRegistradas: number | null;
  ausenciasJustificadas: number | null;
  percentualPresenca: number | null;
  votosRecusadosComoPresenca: number;
  lacunas: Lacuna[];
  nota: string;
}
