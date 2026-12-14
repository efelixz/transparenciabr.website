import type { Lacuna } from "./contratos";

/**
 * Item 8 — presença oficial.
 *
 * Regras:
 * - Presença só vem de registro oficial de presença (ex.: arquivo
 *   eventosPresencaDeputados da Câmara, já usado por
 *   importCamaraActivity). Voto em votação NUNCA vira presença:
 *   votar prova voto, não presença em sessão — e não votar não prova
 *   ausência (pode haver obstrução, licença, missão oficial etc.).
 * - Percentual só com denominador oficial: total de sessões elegíveis
 *   publicado pela casa para o período e para a pessoa. Sem
 *   denominador, exibimos a contagem de presenças registradas e a
 *   lacuna — nunca uma frequência estimada.
 * - Falta só quando a fonte oficial registra ausência/justificativa;
 *   nunca calculamos falta como (sessões − presenças).
 */

export type OrigemRegistroPresenca =
  | "registro_oficial_presenca"
  | "registro_oficial_ausencia"
  | "voto"
  | "outro";

export interface RegistroPresenca {
  origem: OrigemRegistroPresenca;
  /** Identificador oficial do evento/sessão. */
  eventoId: string;
  data: string; // ISO yyyy-mm-dd
  fonteNome: string;
  fonteUrl: string;
  justificativa?: string | null;
}

export interface DenominadorOficial {
  /** Sessões elegíveis no período segundo a casa (não estimado). */
  sessoesElegiveis: number;
  periodoInicio: string;
  periodoFim: string;
  fonteNome: string;
  fonteUrl: string;
}

export interface ResumoPresenca {
  /** Presenças distintas registradas oficialmente (eventos únicos). */
  presencasRegistradas: number;
  /** Ausências registradas oficialmente; null = fonte não informa. */
  ausenciasRegistradas: number | null;
  ausenciasJustificadas: number | null;
  denominador: DenominadorOficial | null;
  /** 0–100, só com denominador oficial válido; senão null. */
  percentualPresenca: number | null;
  /** Registros de voto recebidos e recusados como prova de presença. */
  votosRecusadosComoPresenca: number;
  lacunas: Lacuna[];
  nota: string;
}

const NOTA =
  "Presença é o registro oficial da casa legislativa. Voto em votação não é usado como prova de presença, e ausência de registro não é apresentada como falta.";

export function resumirPresenca(
  registros: readonly RegistroPresenca[],
  denominador?: DenominadorOficial | null,
): ResumoPresenca {
  const presencas = new Set<string>();
  const ausencias = new Map<string, boolean>(); // eventoId -> justificada
  let votosRecusados = 0;

  for (const registro of registros) {
    if (registro.origem === "voto") {
      votosRecusados += 1;
      continue;
    }
    if (registro.origem === "registro_oficial_presenca") {
      presencas.add(registro.eventoId);
    } else if (registro.origem === "registro_oficial_ausencia") {
      ausencias.set(registro.eventoId, Boolean(registro.justificativa?.trim()));
    }
    // "outro" não prova presença nem ausência: ignorado de propósito.
  }

  const lacunas: Lacuna[] = [];
  const denominadorValido =
    denominador != null &&
    Number.isInteger(denominador.sessoesElegiveis) &&
    denominador.sessoesElegiveis > 0 &&
    denominador.sessoesElegiveis >= presencas.size
      ? denominador
      : null;

  if (!denominadorValido) {
    lacunas.push({
      codigo: "sem_denominador_oficial_presenca",
      descricao:
        "A casa não publicou, nesta coleta, o total oficial de sessões elegíveis do período; por isso não calculamos percentual de presença nem número de faltas.",
      fonteEsperada: "Câmara/Senado · dados abertos de presença e sessões",
      fonteUrl: null,
    });
  }
  if (ausencias.size === 0) {
    lacunas.push({
      codigo: "ausencias_nao_informadas",
      descricao:
        "A fonte coletada registra presenças, mas não informa ausências nem justificativas; falta não é inferida da ausência de registro.",
      fonteEsperada: "Câmara/Senado · registro oficial de ausências/justificativas",
      fonteUrl: null,
    });
  }
  if (votosRecusados > 0) {
    lacunas.push({
      codigo: "voto_nao_e_presenca",
      descricao: `${votosRecusados} registro(s) de voto foram desconsiderados como prova de presença: voto e presença em sessão são fatos diferentes.`,
      fonteEsperada: null,
      fonteUrl: null,
    });
  }

  return {
    presencasRegistradas: presencas.size,
    ausenciasRegistradas: ausencias.size > 0 ? ausencias.size : null,
    ausenciasJustificadas:
      ausencias.size > 0 ? [...ausencias.values()].filter(Boolean).length : null,
    denominador: denominadorValido,
    percentualPresenca: denominadorValido
      ? Math.round((presencas.size / denominadorValido.sessoesElegiveis) * 1000) / 10
      : null,
    votosRecusadosComoPresenca: votosRecusados,
    lacunas,
    nota: NOTA,
  };
}
