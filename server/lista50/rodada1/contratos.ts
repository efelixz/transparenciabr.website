/**
 * Lista 50 · Rodada 1 (itens 1–10) — contratos compartilhados da rodada.
 *
 * Regras que atravessam todos os itens (docs/LISTA50_RODADA1.md):
 * - Fato só com fonte oficial; sem fonte, o estado é lacuna NOMEADA,
 *   nunca zero, nunca estimativa, nunca homônimo.
 * - Eleito (TSE) ≠ em exercício: exercício exige fonte oficial atual.
 * - Categorias de gasto nunca são somadas entre si; estrutura do órgão
 *   nunca vira gasto pessoal.
 * - Presença nunca é inferida de voto; percentual só com denominador
 *   oficial de sessões elegíveis.
 */

/** Lacuna nomeada: o que falta, por quê e onde deveria vir. */
export interface Lacuna {
  /** Código estável para UI/testes, ex.: "governador_exercicio_nao_confirmado". */
  codigo: string;
  /** Texto honesto para o cidadão, sem jargão de bastidor. */
  descricao: string;
  /** Fonte oficial que deveria confirmar, quando conhecida. */
  fonteEsperada: string | null;
  fonteUrl: string | null;
}

export type EstadoConfirmacao =
  /** Fonte oficial atual confirma a pessoa no cargo/função. */
  | "confirmado"
  /** Eleição comprovada (TSE), exercício atual sem confirmação oficial. */
  | "eleito_sem_confirmacao_exercicio"
  /** Nenhum registro da fonte oficial na última coleta. */
  | "lacuna_fonte"
  /** Mais de um registro plausível: não vincular, revisar. */
  | "ambiguo";

export interface CargoAvaliado {
  officeCode: string;
  rotulo: string;
  /** UF quando estadual; "BR" quando nacional; null se desconhecido. */
  jurisdicao: string | null;
  estado: EstadoConfirmacao;
  /** Nome só quando a fonte oficial afirma; null na lacuna. */
  pessoa: string | null;
  fonteNome: string | null;
  fonteUrl: string | null;
  /** Data de atualização declarada pela fonte, quando existe. */
  fonteAtualizadaEm: string | null;
  lacuna: Lacuna | null;
}

/** Item 10 — contrato da idade dos dados por fonte (servidor → cliente). */
export type EstadoIdadeDados =
  | "atual"
  | "envelhecendo"
  | "desatualizado"
  | "sem_data_coleta"
  | "data_invalida";

export interface IdadeDadosFonte {
  /** Nome da fonte oficial, ex.: "Planalto · Ministros e Ministras". */
  fonte: string;
  fonteUrl: string | null;
  /** ISO da coleta; null = não informada (lacuna, nunca "hoje"). */
  coletadoEm: string | null;
  /** ISO da atualização declarada pela própria fonte, quando existe. */
  atualizadoNaFonteEm: string | null;
  /** Cadência esperada de atualização, em dias. */
  cadenciaDias: number;
  /** Idade em dias inteiros desde a coleta; null sem data válida. */
  idadeDias: number | null;
  estado: EstadoIdadeDados;
  /** Rótulo pronto para o cidadão, ex.: "coletado há 3 dias". */
  rotulo: string;
  lacuna: Lacuna | null;
}
