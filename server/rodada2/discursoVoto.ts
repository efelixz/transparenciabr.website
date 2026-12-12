/**
 * Item 6 — Discurso × voto.
 *
 * Modelo com guardas: nenhuma leitura de coerência existe sem os DOIS lados
 * documentados (posição/promessa com fonte+data e voto nominal com
 * matéria+data) e sem revisão de contexto por uma pessoa identificada.
 * O sistema NUNCA rotula incoerência automaticamente: `rotuloAutomatico`
 * é sempre null, mesmo quando posição e voto parecem divergir — texto da
 * matéria pode ter mudado, o voto pode ser procedimental, pode haver
 * justificativa pública. A leitura, quando existe, é editorial e assinada.
 */
import { dataIsoValida, errosDaFonte, sustentaFatoOficial, type FonteDocumental } from "./fonte";
import type { VoteChoice } from "../postgres/nominalVotes";

export type SentidoPosicao = "favoravel" | "contrario" | "condicional" | "nao_declarado";

export interface PosicaoDocumentada {
  id: string;
  politicoSlug: string;
  tema: string;
  /** Citação literal ou resumo fiel identificado como resumo. */
  texto: string;
  sentido: SentidoPosicao;
  /** Data em que a posição foi declarada (AAAA-MM-DD). */
  data: string;
  fonte: FonteDocumental;
  contexto?: string | null;
  /** Matéria à qual a declaração se referia, quando identificável. */
  materiaRelacionada?: string | null;
}

export interface VotoNominalDocumentado {
  id: string;
  politicoSlug: string;
  casa: string;
  materia: { tipo: string; numero: string; ano: number; ementa?: string | null };
  dataVotacao: string;
  voto: VoteChoice;
  /** Rótulo bruto da fonte oficial, preservado para auditoria. */
  votoRotuloBruto: string;
  resultado?: string | null;
  fonte: FonteDocumental;
}

/** Revisão humana de contexto — pré-requisito de qualquer leitura. */
export interface ContextoRevisado {
  revisor: string;
  revisadoEm: string;
  /** O texto votado era o mesmo sobre o qual a posição foi declarada? */
  textoMateriaMudou: boolean | null;
  votoProcedimental: boolean | null;
  justificativaPublica?: string | null;
  observacoes?: string | null;
}

export type LeituraEditorial = "alinhado" | "divergente" | "insuficiente_para_concluir";

export interface AvaliacaoDiscursoVoto {
  estado:
    | "sem_dois_lados"
    | "aguardando_contexto"
    | "pronto_para_leitura_humana"
    | "leitura_registrada";
  /** O que falta para avançar; vazio só em leitura_registrada. */
  faltas: string[];
  avisos: string[];
  /** Sempre null por desenho: o sistema não classifica coerência sozinho. */
  rotuloAutomatico: null;
  leitura: { valor: LeituraEditorial; revisor: string; revisadoEm: string } | null;
}

export function errosDaPosicao(posicao: Partial<PosicaoDocumentada> | null | undefined): string[] {
  if (!posicao) return ["posição: ausente"];
  const erros: string[] = [];
  if (!posicao.politicoSlug?.trim()) erros.push("posição: politicoSlug ausente");
  if (!posicao.tema?.trim()) erros.push("posição: tema ausente");
  if (!posicao.texto?.trim()) erros.push("posição: texto/citação ausente");
  if (!dataIsoValida(posicao.data)) erros.push("posição: data da declaração ausente ou inválida");
  erros.push(...errosDaFonte(posicao.fonte, "posição.fonte"));
  return erros;
}

export function errosDoVoto(voto: Partial<VotoNominalDocumentado> | null | undefined): string[] {
  if (!voto) return ["voto: ausente"];
  const erros: string[] = [];
  if (!voto.politicoSlug?.trim()) erros.push("voto: politicoSlug ausente");
  if (!voto.casa?.trim()) erros.push("voto: casa ausente");
  if (!voto.materia?.tipo?.trim() || !voto.materia?.numero?.trim() || !Number.isInteger(voto.materia?.ano)) {
    erros.push("voto: matéria incompleta (tipo, número e ano são obrigatórios)");
  }
  if (!dataIsoValida(voto.dataVotacao)) erros.push("voto: data da votação ausente ou inválida");
  if (!voto.votoRotuloBruto?.trim()) erros.push("voto: rótulo bruto da fonte ausente");
  erros.push(...errosDaFonte(voto.fonte, "voto.fonte"));
  if (voto.fonte && !sustentaFatoOficial(voto.fonte)) {
    erros.push("voto: notícia não sustenta voto nominal; exige fonte oficial da casa");
  }
  return erros;
}

const VOTOS_BINARIOS: VoteChoice[] = ["SIM", "NAO"];

/**
 * Avalia se um par posição×voto pode receber leitura de coerência.
 * Não decide a leitura: só abre ou fecha a porta, dizendo o que falta.
 */
export function avaliarDiscursoVoto(input: {
  posicao?: PosicaoDocumentada | null;
  voto?: VotoNominalDocumentado | null;
  contexto?: ContextoRevisado | null;
  leituraEditorial?: LeituraEditorial | null;
}): AvaliacaoDiscursoVoto {
  const faltas: string[] = [];
  const avisos: string[] = [];
  const base = { rotuloAutomatico: null as null, leitura: null };

  faltas.push(...errosDaPosicao(input.posicao), ...errosDoVoto(input.voto));
  if (input.posicao && input.voto && input.posicao.politicoSlug !== input.voto.politicoSlug) {
    faltas.push("posição e voto são de políticos diferentes");
  }
  if (faltas.length) return { estado: "sem_dois_lados", faltas, avisos, ...base };

  const posicao = input.posicao!;
  const voto = input.voto!;

  if (posicao.fonte.tipo === "noticia") {
    avisos.push("Posição registrada a partir de notícia (camada separada): conferir a declaração original antes da leitura.");
  }
  if (posicao.data > voto.dataVotacao) {
    avisos.push("A posição é posterior ao voto: não é promessa prévia, é declaração depois do fato.");
  }
  if (posicao.sentido === "condicional" || posicao.sentido === "nao_declarado") {
    faltas.push(`posição ${posicao.sentido === "condicional" ? "condicional" : "não declarada"} não admite leitura binária de coerência`);
  }
  if (!VOTOS_BINARIOS.includes(voto.voto)) {
    faltas.push(`voto registrado como ${voto.votoRotuloBruto} não admite leitura binária de coerência`);
  }
  if (faltas.length) return { estado: "aguardando_contexto", faltas, avisos, ...base };

  const contexto = input.contexto;
  if (!contexto?.revisor?.trim() || !dataIsoValida(contexto.revisadoEm)) {
    return {
      estado: "aguardando_contexto",
      faltas: ["revisão de contexto por pessoa identificada (mudança de texto, voto procedimental, justificativa pública)"],
      avisos,
      ...base,
    };
  }
  if (contexto.textoMateriaMudou === null || contexto.votoProcedimental === null) {
    return {
      estado: "aguardando_contexto",
      faltas: ["contexto incompleto: responder se o texto da matéria mudou e se o voto foi procedimental"],
      avisos,
      ...base,
    };
  }
  if (contexto.textoMateriaMudou) avisos.push("O texto votado diferia do texto sobre o qual a posição foi declarada.");
  if (contexto.votoProcedimental) avisos.push("Voto procedimental: não equivale a voto de mérito.");

  if (!input.leituraEditorial) {
    return { estado: "pronto_para_leitura_humana", faltas: ["leitura editorial assinada"], avisos, ...base };
  }
  return {
    estado: "leitura_registrada",
    faltas: [],
    avisos,
    rotuloAutomatico: null,
    leitura: { valor: input.leituraEditorial, revisor: contexto.revisor, revisadoEm: contexto.revisadoEm },
  };
}
