/**
 * Item 7 — Tracker de promessas.
 *
 * Estrutura + validação, sem nenhuma promessa real embutida: promessa só
 * entra com texto, fonte e data. Status só muda com evidência documentada
 * e contraditório buscado; prazo vencido sem evidência gera alerta de
 * revisão, nunca mudança automática de status. Notícia é camada separada:
 * sozinha, não cumpre nem descumpre promessa.
 */
import { dataIsoValida, errosDaFonte, sustentaFatoOficial, type FonteDocumental } from "./fonte";

export type StatusPromessa =
  | "registrada"
  | "em_andamento"
  | "cumprida"
  | "parcialmente_cumprida"
  | "nao_cumprida"
  | "abandonada_declarada"
  | "sem_evidencia_suficiente";

export type PrazoPromessa =
  | { tipo: "data"; dataLimite: string; descricao: string }
  | { tipo: "mandato"; descricao: string }
  | { tipo: "sem_prazo_declarado"; descricao: string };

export type TipoEvidencia =
  | "entrega_oficial"
  | "ato_oficial"
  | "declaracao"
  | "noticia"
  | "contraditorio";

export interface EvidenciaPromessa {
  descricao: string;
  tipo: TipoEvidencia;
  data: string;
  fonte: FonteDocumental;
}

export interface Contraditorio {
  resultado: "resposta_registrada" | "sem_resposta_ate_data" | "nao_buscado";
  buscadoEm?: string | null;
  fonte?: FonteDocumental | null;
}

export interface TransicaoPromessa {
  de: StatusPromessa;
  para: StatusPromessa;
  em: string;
  revisor: string;
  evidencias: EvidenciaPromessa[];
  contraditorio: Contraditorio;
}

export interface Promessa {
  id: string;
  politicoSlug: string;
  texto: string;
  tema: string;
  feitaEm: string;
  fonte: FonteDocumental;
  prazo: PrazoPromessa;
  status: StatusPromessa;
  historico: TransicaoPromessa[];
}

const STATUS_TERMINAIS: StatusPromessa[] = ["cumprida", "parcialmente_cumprida", "nao_cumprida", "abandonada_declarada"];

export function errosDaPromessa(promessa: Partial<Promessa> | null | undefined): string[] {
  if (!promessa) return ["promessa: ausente"];
  const erros: string[] = [];
  if (!promessa.id?.trim()) erros.push("promessa: id ausente");
  if (!promessa.politicoSlug?.trim()) erros.push("promessa: politicoSlug ausente");
  if (!promessa.texto?.trim()) erros.push("promessa: texto ausente");
  if (!promessa.tema?.trim()) erros.push("promessa: tema ausente");
  if (!dataIsoValida(promessa.feitaEm)) erros.push("promessa: feitaEm ausente ou inválida");
  erros.push(...errosDaFonte(promessa.fonte, "promessa.fonte"));
  if (!promessa.prazo?.descricao?.trim()) erros.push("promessa: prazo sem descrição");
  if (promessa.prazo?.tipo === "data") {
    if (!dataIsoValida(promessa.prazo.dataLimite)) erros.push("promessa: dataLimite inválida");
    else if (dataIsoValida(promessa.feitaEm) && promessa.prazo.dataLimite < promessa.feitaEm) {
      erros.push("promessa: prazo anterior à data da promessa");
    }
  }
  return erros;
}

function errosDaEvidencia(evidencia: EvidenciaPromessa, indice: number): string[] {
  const erros: string[] = [];
  if (!evidencia.descricao?.trim()) erros.push(`evidência ${indice + 1}: descrição ausente`);
  if (!dataIsoValida(evidencia.data)) erros.push(`evidência ${indice + 1}: data ausente ou inválida`);
  erros.push(...errosDaFonte(evidencia.fonte, `evidência ${indice + 1}.fonte`));
  if (evidencia.tipo === "noticia" && evidencia.fonte?.tipo !== "noticia") {
    erros.push(`evidência ${indice + 1}: tipo noticia exige fonte do tipo noticia (camada separada rotulada)`);
  }
  return erros;
}

export interface ResultadoTransicao {
  ok: boolean;
  erros: string[];
  promessa: Promessa | null;
}

/**
 * Tenta mudar o status. Imutável: devolve promessa nova com a transição no
 * histórico, ou os erros — nunca muda status sem evidência que o sustente.
 */
export function transicionarStatus(
  promessa: Promessa,
  input: {
    para: StatusPromessa;
    em: string;
    revisor: string;
    evidencias: EvidenciaPromessa[];
    contraditorio: Contraditorio;
  },
): ResultadoTransicao {
  const erros: string[] = [...errosDaPromessa(promessa)];
  if (!dataIsoValida(input.em)) erros.push("transição: data inválida");
  if (!input.revisor?.trim()) erros.push("transição: revisor identificado é obrigatório");
  if (input.para === promessa.status) erros.push("transição: novo status é igual ao atual");
  if (!input.evidencias?.length) erros.push("transição: status só muda com evidência documentada");
  (input.evidencias || []).forEach((evidencia, i) => erros.push(...errosDaEvidencia(evidencia, i)));

  const evidencias = input.evidencias || [];
  const temOficial = evidencias.some(
    (e) => (e.tipo === "entrega_oficial" || e.tipo === "ato_oficial") && sustentaFatoOficial(e.fonte),
  );
  const temDeclaracao = evidencias.some((e) => e.tipo === "declaracao" && e.fonte?.tipo !== "noticia");

  if ((input.para === "cumprida" || input.para === "parcialmente_cumprida") && !temOficial) {
    erros.push("cumprimento exige entrega ou ato oficial documentado; notícia/declaração sozinhas não cumprem");
  }
  if (input.para === "abandonada_declarada" && !temDeclaracao) {
    erros.push("abandono exige declaração documentada de quem prometeu");
  }
  if (input.para === "nao_cumprida") {
    if (promessa.prazo.tipo !== "data") {
      erros.push("sem prazo com data declarada, não há descumprimento por tempo; usar sem_evidencia_suficiente");
    } else if (dataIsoValida(input.em) && input.em <= promessa.prazo.dataLimite) {
      erros.push("prazo ainda não venceu na data da transição");
    }
    if (!evidencias.some((e) => sustentaFatoOficial(e.fonte))) {
      erros.push("não cumprimento exige evidência com fonte oficial/documento público, não só notícia");
    }
  }
  if (STATUS_TERMINAIS.includes(input.para)) {
    if (!input.contraditorio || input.contraditorio.resultado === "nao_buscado") {
      erros.push("status terminal exige contraditório buscado (resposta registrada ou sem resposta até a data)");
    } else if (!dataIsoValida(input.contraditorio.buscadoEm)) {
      erros.push("contraditório: buscadoEm ausente ou inválido");
    }
  }

  if (erros.length) return { ok: false, erros, promessa: null };
  const transicao: TransicaoPromessa = {
    de: promessa.status,
    para: input.para,
    em: input.em,
    revisor: input.revisor,
    evidencias,
    contraditorio: input.contraditorio,
  };
  return { ok: true, erros: [], promessa: { ...promessa, status: input.para, historico: [...promessa.historico, transicao] } };
}

/**
 * Prazo vencido não muda status sozinho: devolve o alerta para revisão
 * humana coletar evidência e contraditório.
 */
export function avaliarPrazo(
  promessa: Promessa,
  hoje: string,
): { alerta: "prazo_vencido_sem_evidencia" | "prazo_vigente" | "sem_prazo_com_data" | "status_terminal"; detalhe: string } {
  if (STATUS_TERMINAIS.includes(promessa.status)) {
    return { alerta: "status_terminal", detalhe: "Status terminal já registrado com evidência e contraditório." };
  }
  if (promessa.prazo.tipo !== "data") {
    return { alerta: "sem_prazo_com_data", detalhe: "Promessa sem prazo com data declarada: não vence por tempo." };
  }
  if (dataIsoValida(hoje) && hoje > promessa.prazo.dataLimite) {
    return {
      alerta: "prazo_vencido_sem_evidencia",
      detalhe: `Prazo declarado (${promessa.prazo.dataLimite}) passou; status permanece "${promessa.status}" até revisão com evidência e contraditório.`,
    };
  }
  return { alerta: "prazo_vigente", detalhe: `Prazo declarado até ${promessa.prazo.dataLimite}.` };
}
