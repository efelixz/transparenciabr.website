/**
 * Rodada 2 — tipos de exibição (espelho estrutural dos modelos de
 * server/rodada2; o cliente não importa código do servidor).
 * Notícia é sempre camada separada rotulada; monitoramento não é acusação.
 */

export interface FonteExibicao {
  nome: string;
  url: string;
  tipo: "oficial" | "documento_publico" | "noticia";
  publicadoEm?: string | null;
  coletadoEm?: string;
}

export interface DiscursoVotoExibicao {
  politicoNome: string;
  posicao: {
    tema: string;
    texto: string;
    sentido: "favoravel" | "contrario" | "condicional" | "nao_declarado";
    data: string;
    fonte: FonteExibicao;
  } | null;
  voto: {
    casa: string;
    materia: { tipo: string; numero: string; ano: number; ementa?: string | null };
    dataVotacao: string;
    votoRotuloBruto: string;
    fonte: FonteExibicao;
  } | null;
  /** Estado vindo da avaliação do servidor (server/rodada2/discursoVoto.ts). */
  estado: "sem_dois_lados" | "aguardando_contexto" | "pronto_para_leitura_humana" | "leitura_registrada";
  faltas?: string[];
  avisos?: string[];
  leitura?: { valor: "alinhado" | "divergente" | "insuficiente_para_concluir"; revisor: string; revisadoEm: string } | null;
}

export type StatusPromessaExibicao =
  | "registrada"
  | "em_andamento"
  | "cumprida"
  | "parcialmente_cumprida"
  | "nao_cumprida"
  | "abandonada_declarada"
  | "sem_evidencia_suficiente";

export interface PromessaExibicao {
  id: string;
  texto: string;
  tema: string;
  feitaEm: string;
  fonte: FonteExibicao;
  prazoDescricao: string;
  status: StatusPromessaExibicao;
  evidencias?: Array<{ descricao: string; tipo: string; data: string; fonte: FonteExibicao }>;
  contraditorio?: { resultado: "resposta_registrada" | "sem_resposta_ate_data" | "nao_buscado"; buscadoEm?: string | null } | null;
}

export const ROTULO_TIPO_FONTE: Record<FonteExibicao["tipo"], string> = {
  oficial: "Fonte oficial",
  documento_publico: "Documento público",
  noticia: "Notícia (camada separada, não é prova oficial)",
};
