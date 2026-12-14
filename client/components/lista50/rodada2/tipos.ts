/**
 * Lista 50 · Rodada 2 (itens 11–20) — tipos do cliente.
 * Espelham server/lista50/rodada2 (cliente não importa de server/; padrão
 * das rodadas anteriores) e reaproveitam os tipos de apresentação já
 * existentes nas listas anteriores.
 */
import type { PoliticianListItem } from "@shared/api";
import type {
  Ficha30sDados, QuemFinanciaDados, VotoDecisivoDados,
} from "../../lista4/rodada2/PoliticoProfundidade";
import type { DiscursoVotoExibicao, PromessaExibicao } from "../../rodada2/tipos";
import type { TimelineEvent } from "@/lib/rodada4-timeline";
import type { EnvelopeCliente } from "../../lista2/rodada1/componentes";
import type { CalendarioEleitoralDados } from "../../lista3/rodada3/CalendarioEleitoral";

export const BASE_LISTA50_RODADA2 = "/api/lista50/rodada2";

export interface BlocoLigado<T> {
  item: number;
  titulo: string;
  estado: "com-dado" | "parcial" | "lacuna";
  lacunas: string[];
  dados: T | null;
}

export interface PromessaPublicaDados {
  promessa: {
    id: string; texto: string; tema: string; feitaEm: string;
    fonte: PromessaExibicao["fonte"];
    prazo: { tipo: string; descricao: string; dataLimite?: string };
    status: PromessaExibicao["status"];
    historico: Array<{
      revisor: string; em: string;
      evidencias: NonNullable<PromessaExibicao["evidencias"]>;
      contraditorio: PromessaExibicao["contraditorio"];
    }>;
  };
  alertaPrazo: { alerta: string; detalhe: string };
}

export interface PromessasDados {
  publicas: PromessaPublicaDados[];
  emRevisao: number;
  lacuna: string | null;
}

export interface DiscursoVotoItemDados {
  posicao: DiscursoVotoExibicao["posicao"];
  voto: DiscursoVotoExibicao["voto"];
  avaliacao: {
    estado: DiscursoVotoExibicao["estado"];
    faltas: string[]; avisos: string[];
    rotuloAutomatico: null;
    leitura: DiscursoVotoExibicao["leitura"];
  };
}

export interface DiscursoVotoDados {
  itens: DiscursoVotoItemDados[];
  lacuna: string | null;
  aviso: string;
}

export interface LinhaDoTempoDados {
  events: TimelineEvent[];
  semData: TimelineEvent[];
  gaps: string[];
  camadas: { oficial: number; noticia: number };
  aviso: string;
}

export interface CardDados {
  disponivel: boolean;
  svgDisponivel: boolean;
  fileName?: string;
  altText?: string;
  fonte?: { nome: string; url: string };
  faltantes?: string[];
  lacuna?: string;
}

export interface PerfilLigadoDados {
  identidade: { politicoId: string; slug: string; nome: string | null };
  lacunaIdentidade: string | null;
  blocos: {
    ficha30s: BlocoLigado<Ficha30sDados>;
    votoDecisivo: BlocoLigado<VotoDecisivoDados>;
    quemFinancia: BlocoLigado<QuemFinanciaDados>;
    promessas: BlocoLigado<PromessasDados>;
    discursoVoto: BlocoLigado<DiscursoVotoDados>;
    linhaDoTempo: BlocoLigado<LinhaDoTempoDados>;
    card: BlocoLigado<CardDados>;
  };
  resumoLigacao: { comDado: number; parcial: number; lacuna: number; total: number };
}

export interface ComparadorDados {
  item: 12;
  estado: "com-dado" | "parcial" | "lacuna";
  a: PoliticianListItem | null;
  b: PoliticianListItem | null;
  camposExtras: Array<{
    chave: string; rotulo: string;
    valorA: number | string | null; valorB: number | string | null;
    periodoA: string | null; periodoB: string | null;
    fonteA: string | null; fonteB: string | null;
    aviso: string | null;
  }>;
  lacunas: string[];
  aviso: string;
}

export type BuscaDados = EnvelopeCliente<{
  pergunta: string;
  interpretacao: { intencao: string };
  perguntasSuportadas: string[];
  resultado: { proposicao?: string; votos?: Array<{ nome: string; voto: string }> } | null;
}>;

export interface ModoEleicaoDados {
  eleicao: EnvelopeCliente<{
    fase: string; uf: string | null;
    calendario: Array<{ data: string; ate: string | null; evento: string }>;
    porCargo: Array<{
      cargo: string; rotulo: string;
      candidatos: Array<{ nomeUrna: string; numero: number | null; partido: string | null; situacaoRegistro: string }>;
    }>;
  }>;
  calendario: CalendarioEleitoralDados & {
    passados: CalendarioEleitoralDados["proximos"];
  };
  orientacaoLocalVotacao: { passos: string[]; lacuna: string };
  lacunas: string[];
}

/** Promessa pública do servidor → exibição do TrackerPromessas existente. */
export function promessaParaExibicao(dado: PromessaPublicaDados): PromessaExibicao {
  const ultima = dado.promessa.historico[dado.promessa.historico.length - 1];
  return {
    id: dado.promessa.id,
    texto: dado.promessa.texto,
    tema: dado.promessa.tema,
    feitaEm: dado.promessa.feitaEm,
    fonte: dado.promessa.fonte,
    prazoDescricao: dado.promessa.prazo.descricao,
    status: dado.promessa.status,
    evidencias: ultima?.evidencias ?? [],
    contraditorio: ultima?.contraditorio ?? null,
  };
}

/** Item discurso×voto do servidor → exibição existente (sem rótulo automático). */
export function discursoVotoParaExibicao(
  item: DiscursoVotoItemDados, politicoNome: string,
): DiscursoVotoExibicao {
  return {
    politicoNome,
    posicao: item.posicao,
    voto: item.voto,
    estado: item.avaliacao.estado,
    faltas: item.avaliacao.faltas,
    avisos: item.avaliacao.avisos,
    leitura: item.avaliacao.leitura ?? null,
  };
}
