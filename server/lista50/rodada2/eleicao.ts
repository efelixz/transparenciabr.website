/**
 * Item 20 — Modo eleição ligado: calendário oficial TSE + candidaturas
 * oficiais + orientação de local de votação, num payload só.
 * Reaproveita lista2/rodada1/eleicao2026 (calendário da Res. TSE
 * 23.760/2026, fase, candidaturas só do TSE) e lista3/rodada3/
 * calendarioEleitoral (eventos só com fonte .jus.br, sem dado pessoal).
 * Sem loader de candidaturas/eventos: calendário oficial continua de pé e
 * o resto é lacuna nomeada — pré-candidato de imprensa nunca entra.
 */
import {
  CALENDARIO_2026, CALENDARIO_2026_FONTE_URL, montarEleicao2026,
  type Eleicao2026Dados,
} from "../../lista2/rodada1/eleicao2026";
import type { Envelope } from "../../lista2/rodada1/tipos";
import {
  montarCalendarioEleitoral, orientacaoLocalVotacao, parseEventoEleitoral,
  type EventoEleitoral,
} from "../../lista3/rodada3/calendarioEleitoral";
import { hojePadrao, tentarLoader, type Lista50Rodada2Deps } from "./contratos";

/** Calendário oficial embutido (Res. TSE 23.760/2026) como eventos validados. */
export function eventosCalendarioOficial2026(): EventoEleitoral[] {
  return CALENDARIO_2026.map((item, i) => parseEventoEleitoral({
    id: `tse-2026-${i + 1}`,
    titulo: item.evento,
    tipo: item.evento.includes("turno") ? "votacao" : "prazo",
    data: item.data,
    descricao: item.ate
      ? `${item.evento}: de ${item.data} a ${item.ate}, conforme o calendário oficial do TSE.`
      : `${item.evento}: ${item.data}, conforme o calendário oficial do TSE.`,
    documentosNecessarios: [],
    uf: null,
    fonte: {
      nome: "TSE — calendário eleitoral 2026 (Resolução nº 23.760/2026)",
      url: CALENDARIO_2026_FONTE_URL,
      tipo: "oficial",
      publicadoEm: null,
      // Data de consulta registrada no módulo de origem (eleicao2026.ts).
      coletadoEm: "2026-12-12",
    },
  }));
}

export interface ModoEleicaoLigado {
  eleicao: Envelope<Eleicao2026Dados>;
  calendario: ReturnType<typeof montarCalendarioEleitoral>;
  orientacaoLocalVotacao: ReturnType<typeof orientacaoLocalVotacao>;
  lacunas: string[];
}

export async function montarModoEleicao(
  deps: Lista50Rodada2Deps,
  entrada: { uf?: string | null; municipio?: string | null },
): Promise<ModoEleicaoLigado> {
  const hoje = hojePadrao(deps);
  const uf = entrada.uf?.toUpperCase() ?? null;

  const eleicao = await montarEleicao2026(
    { uf, municipio: entrada.municipio ?? null, hoje },
    deps.carregarCandidatos,
  );

  const { valor: eventosBrutos, lacuna: lacunaEventos } = await tentarLoader(
    deps.carregarEventosEleitorais ? () => deps.carregarEventosEleitorais!() : undefined,
    "Loader de eventos extras do calendário (TRE/UF) não ligado: exibimos só o calendário nacional oficial do TSE.",
  );
  const eventos: EventoEleitoral[] = [...eventosCalendarioOficial2026()];
  let descartados = 0;
  for (const bruto of eventosBrutos ?? []) {
    try { eventos.push(parseEventoEleitoral(bruto)); }
    catch { descartados += 1; } // sem fonte .jus.br não é afirmado
  }
  const calendario = montarCalendarioEleitoral(eventos, { hoje, uf });

  const lacunas = [
    ...eleicao.lacunas,
    ...(lacunaEventos ? [lacunaEventos] : []),
    ...(descartados
      ? [`${descartados} evento(s) descartado(s) por não ter fonte oficial da Justiça Eleitoral (.jus.br).`]
      : []),
    ...(calendario.lacuna ? [calendario.lacuna] : []),
  ];

  return {
    eleicao, calendario,
    orientacaoLocalVotacao: orientacaoLocalVotacao({
      uf: uf ?? undefined, municipio: entrada.municipio ?? undefined,
    }),
    lacunas: [...new Set(lacunas)],
  };
}
