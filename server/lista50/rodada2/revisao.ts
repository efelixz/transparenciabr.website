/**
 * Itens 15 e 16 — ligação com fila de revisão editorial.
 *
 * 15 · Promessas: o payload público só inclui promessa válida E cujo status
 * atual tem prova registrada (última transição revalidada pela própria
 * regra de server/rodada2/promessas: evidência + revisor + contraditório
 * quando terminal). Status sem prova não é "corrigido" em silêncio nem
 * exibido como fato: sai do público, entra na fila com o motivo, e a
 * contagem em revisão é dita. Prazo vencido gera fila, nunca muda status.
 * 16 · Discurso × voto: lado sem fonte/data válidos é redigido do payload
 * público (texto sem fonte não vira fato); a avaliação reaproveitada nunca
 * produz rótulo automático de incoerência (rotuloAutomatico: null sempre).
 */
import {
  avaliarPrazo, errosDaPromessa, transicionarStatus,
  type Promessa, type StatusPromessa,
} from "../../rodada2/promessas";
import {
  avaliarDiscursoVoto, errosDaPosicao, errosDoVoto,
  type AvaliacaoDiscursoVoto,
} from "../../rodada2/discursoVoto";
import type { ParDiscursoVoto } from "./contratos";

const TERMINAIS: StatusPromessa[] = [
  "cumprida", "parcialmente_cumprida", "nao_cumprida", "abandonada_declarada",
];

/** Revalida a última transição com a regra original; [] = status tem prova. */
export function problemasDaProvaDoStatus(promessa: Promessa): string[] {
  const ultima = promessa.historico?.[promessa.historico.length - 1];
  if (!ultima) {
    return TERMINAIS.includes(promessa.status)
      ? [`status terminal "${promessa.status}" sem transição registrada (evidência+revisor+contraditório)`]
      : [];
  }
  if (ultima.para !== promessa.status)
    return [`histórico termina em "${ultima.para}" mas o status atual é "${promessa.status}"`];
  const anterior: Promessa = {
    ...promessa, status: ultima.de, historico: promessa.historico.slice(0, -1),
  };
  const resultado = transicionarStatus(anterior, {
    para: ultima.para, em: ultima.em, revisor: ultima.revisor,
    evidencias: ultima.evidencias, contraditorio: ultima.contraditorio,
  });
  return resultado.ok ? [] : resultado.erros;
}

export interface PromessaPublica {
  promessa: Promessa;
  alertaPrazo: ReturnType<typeof avaliarPrazo>;
}

export interface ItemFilaPromessa {
  promessaId: string;
  politicoSlug: string;
  status: StatusPromessa;
  motivos: string[];
  proximaAcao: string;
}

export interface ResultadoPromessasLigadas {
  publicas: PromessaPublica[];
  /** Quantas estão fora do público aguardando revisão (contagem dita, conteúdo não). */
  emRevisao: number;
  fila: ItemFilaPromessa[];
  lacuna: string | null;
}

export function ligarPromessas(promessas: Promessa[], hoje: string): ResultadoPromessasLigadas {
  const publicas: PromessaPublica[] = [];
  const fila: ItemFilaPromessa[] = [];

  for (const promessa of promessas ?? []) {
    const erros = errosDaPromessa(promessa);
    const prova = erros.length ? [] : problemasDaProvaDoStatus(promessa);
    const alerta = erros.length ? null : avaliarPrazo(promessa, hoje);
    const motivos: string[] = [];
    let proximaAcao = "";

    if (erros.length) {
      motivos.push(...erros);
      proximaAcao = "Corrigir o registro (texto/fonte/data/prazo) antes de qualquer exibição.";
    } else if (prova.length) {
      motivos.push(...prova);
      proximaAcao = "Revisor registra evidência + contraditório pela transição oficial, ou o status volta ao anterior com registro.";
    } else if (alerta?.alerta === "prazo_vencido_sem_evidencia") {
      motivos.push(alerta.detalhe);
      proximaAcao = "Coletar evidência e contraditório; o status NÃO muda sozinho pelo vencimento.";
    } else if (promessa.status === "registrada" && !promessa.historico?.length) {
      motivos.push("Promessa registrada ainda sem evidência de andamento.");
      proximaAcao = "Buscar evidência documentada de andamento/entrega e contraditório.";
    }

    if (erros.length || prova.length) {
      // Fora do público: inválida ou status sem prova nunca é exibido como fato.
      fila.push({
        promessaId: promessa.id ?? "(sem id)", politicoSlug: promessa.politicoSlug ?? "(sem slug)",
        status: promessa.status, motivos, proximaAcao,
      });
      continue;
    }
    publicas.push({ promessa, alertaPrazo: alerta as ReturnType<typeof avaliarPrazo> });
    if (motivos.length) {
      fila.push({
        promessaId: promessa.id, politicoSlug: promessa.politicoSlug,
        status: promessa.status, motivos, proximaAcao,
      });
    }
  }

  const foraDoPublico = (promessas?.length ?? 0) - publicas.length;
  return {
    publicas,
    emRevisao: foraDoPublico,
    fila,
    lacuna: publicas.length
      ? null
      : "Nenhuma promessa documentada e publicável para este perfil nesta base — lacuna de cobertura, não prova de que não houve promessas.",
  };
}

export interface ItemDiscursoVotoPublico {
  /** Lado redigido (null) quando sem fonte/data válidos: texto sem fonte não é fato. */
  posicao: ParDiscursoVoto["posicao"];
  voto: ParDiscursoVoto["voto"];
  avaliacao: AvaliacaoDiscursoVoto;
}

export interface ResultadoDiscursoVotoLigado {
  itens: ItemDiscursoVotoPublico[];
  fila: Array<{
    posicaoId: string | null; votoId: string | null;
    estado: AvaliacaoDiscursoVoto["estado"]; faltas: string[]; proximaAcao: string;
  }>;
  lacuna: string | null;
  aviso: string;
}

export function ligarDiscursoVoto(pares: ParDiscursoVoto[]): ResultadoDiscursoVotoLigado {
  const itens: ItemDiscursoVotoPublico[] = [];
  const fila: ResultadoDiscursoVotoLigado["fila"] = [];

  for (const par of pares ?? []) {
    const avaliacao = avaliarDiscursoVoto(par);
    itens.push({
      posicao: par.posicao && errosDaPosicao(par.posicao).length === 0 ? par.posicao : null,
      voto: par.voto && errosDoVoto(par.voto).length === 0 ? par.voto : null,
      avaliacao,
    });
    if (avaliacao.estado !== "leitura_registrada") {
      fila.push({
        posicaoId: par.posicao?.id ?? null,
        votoId: par.voto?.id ?? null,
        estado: avaliacao.estado,
        faltas: avaliacao.faltas,
        proximaAcao: avaliacao.estado === "sem_dois_lados"
          ? "Documentar os dois lados (posição com fonte+data e voto nominal oficial) antes de qualquer leitura."
          : "Revisor identificado confere contexto (texto da matéria, voto procedimental, justificativa) e assina a leitura — o sistema nunca rotula incoerência sozinho.",
      });
    }
  }

  return {
    itens, fila,
    lacuna: itens.length
      ? null
      : "Nenhum par posição×voto documentado para este perfil nesta base — sem os dois lados, não há leitura de coerência.",
    aviso: "Discurso × voto só recebe leitura editorial assinada, com contexto revisado. Nunca há rótulo automático de incoerência.",
  };
}
