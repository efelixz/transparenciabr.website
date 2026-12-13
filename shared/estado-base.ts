/**
 * Estado da base / cobertura de uma listagem — contrato explícito entre API
 * e UI para nunca mostrar zero como se fosse dado.
 *
 * Cinco estados, nunca misturados:
 * - "com_dados": a coleta respondeu e há registros no recorte.
 * - "base_vazia": a coleta respondeu e a base não tem registro algum
 *   (sem coleta/curadoria ainda). Zero aqui NÃO é dado sobre o mundo:
 *   é ausência de coleta. A UI mostra "sem coleta ainda", não "0".
 * - "filtro_sem_resultado": há registros na base (ou a coleta respondeu),
 *   mas a busca/filtro atual não retornou nenhum. Só aqui um zero de
 *   recorte é um resultado legítimo — e vem rotulado como do filtro.
 * - "coleta_indisponivel": a consulta à base/fonte falhou; não se sabe
 *   quantos registros existem (totais vêm null, nunca 0).
 * - "coleta_parcial": parte das fontes falhou. Com registros, eles são
 *   mostrados com o aviso; sem registros, não dá para concluir ausência.
 * - "coletando": a coleta está em andamento e ainda não há resultado;
 *   contador fica em "Coletando…", nunca em zero.
 */

export type EstadoBase =
  | "com_dados"
  | "base_vazia"
  | "filtro_sem_resultado"
  | "coleta_indisponivel"
  | "coleta_parcial"
  | "coletando";

export interface CoberturaBase {
  estado: EstadoBase;
  /** Registros na base antes de busca/filtro; null quando desconhecido. */
  totalNaBase: number | null;
  /** Registros no recorte atual; null quando a coleta falhou. */
  totalNoRecorte: number | null;
  /** Última coleta conhecida (ISO); null quando não há coleta registrada. */
  coletadoEm: string | null;
  /** Explicação honesta para o cidadão: o que falta e o que o vazio significa. */
  explicacao: string;
}

export interface ClassificarCoberturaInput {
  /** O que está sendo contado, ex.: "dossiês com vínculo documentado". */
  rotulo: string;
  totalNaBase: number | null;
  totalNoRecorte: number;
  filtroAtivo?: boolean;
  coletaFalhou?: boolean;
  coletaParcial?: boolean;
  coletando?: boolean;
  coletadoEm?: string | null;
  /** O que falta para a base ter dados, ex.: "curadoria com documento primário". */
  oQueFalta?: string;
}

export function classificarCobertura(input: ClassificarCoberturaInput): CoberturaBase {
  const coletadoEm = input.coletadoEm ?? null;
  const falta = input.oQueFalta ? ` Falta ${input.oQueFalta}.` : "";

  if (input.coletando && input.totalNoRecorte === 0) {
    return {
      estado: "coletando",
      totalNaBase: null,
      totalNoRecorte: null,
      coletadoEm,
      explicacao: `A coleta de ${input.rotulo} está em andamento e ainda não retornou registros. Aguarde a coleta terminar — nenhum contador é exibido como zero enquanto isso.${falta}`,
    };
  }

  if (input.coletaFalhou) {
    return {
      estado: "coleta_indisponivel",
      totalNaBase: null,
      totalNoRecorte: null,
      coletadoEm,
      explicacao: `A consulta de ${input.rotulo} falhou agora, então não dá para saber quantos registros existem. Isso não significa que não existam casos.${falta}`,
    };
  }

  if (input.totalNaBase === 0) {
    return {
      estado: "base_vazia",
      totalNaBase: 0,
      totalNoRecorte: 0,
      coletadoEm,
      explicacao: `Ainda não há ${input.rotulo} coletados nesta base — a coleta/curadoria não retornou registros, então nenhum contador é exibido como zero.${falta} A ausência aqui é da base, não prova de que nada exista fora dela.`,
    };
  }

  if (input.totalNoRecorte === 0 && input.coletaParcial) {
    return {
      estado: "coleta_parcial",
      totalNaBase: input.totalNaBase,
      totalNoRecorte: 0,
      coletadoEm,
      explicacao: `Parte das fontes de ${input.rotulo} não respondeu nesta consulta e nenhum registro foi retornado. Não dá para concluir que não exista resultado.${falta}`,
    };
  }

  if (input.totalNoRecorte === 0) {
    if (input.filtroAtivo || (input.totalNaBase !== null && input.totalNaBase > 0)) {
      const base =
        input.totalNaBase !== null && input.totalNaBase > 0
          ? ` Há ${input.totalNaBase.toLocaleString("pt-BR")} registro(s) na base antes do filtro.`
          : "";
      return {
        estado: "filtro_sem_resultado",
        totalNaBase: input.totalNaBase,
        totalNoRecorte: 0,
        coletadoEm,
        explicacao: `Nenhum registro de ${input.rotulo} atende à busca/filtro atual.${base} Ajuste ou limpe o filtro para ver o restante da base.`,
      };
    }
    return {
      estado: "base_vazia",
      totalNaBase: input.totalNaBase,
      totalNoRecorte: 0,
      coletadoEm,
      explicacao: `Ainda não há ${input.rotulo} coletados nesta base — a coleta não retornou registros, então nenhum contador é exibido como zero.${falta} A ausência aqui é da base, não prova de que nada exista fora dela.`,
    };
  }

  if (input.coletaParcial) {
    return {
      estado: "coleta_parcial",
      totalNaBase: input.totalNaBase,
      totalNoRecorte: input.totalNoRecorte,
      coletadoEm,
      explicacao: `Parte das fontes de ${input.rotulo} não respondeu nesta consulta; os registros exibidos podem estar incompletos.${falta}`,
    };
  }

  return {
    estado: "com_dados",
    totalNaBase: input.totalNaBase,
    totalNoRecorte: input.totalNoRecorte,
    coletadoEm,
    explicacao: `Registros de ${input.rotulo} retornados pela coleta.`,
  };
}

/**
 * Rótulo de contador para a UI: número só quando ele é dado de verdade.
 * Base vazia vira "Sem coleta ainda"; falha vira "Indisponível"; zero de
 * filtro continua zero, mas só no contador do recorte (rotule o contexto).
 */
export function rotuloContador(
  cobertura: CoberturaBase | null | undefined,
  valor: number,
): string {
  if (!cobertura) return valor.toLocaleString("pt-BR");
  if (cobertura.estado === "coletando") return "Coletando…";
  if (cobertura.estado === "coleta_indisponivel") return "Indisponível";
  if (cobertura.estado === "base_vazia") return "Sem coleta ainda";
  if (cobertura.estado === "coleta_parcial" && cobertura.totalNoRecorte === 0) {
    return "Indisponível";
  }
  return valor.toLocaleString("pt-BR");
}

/** Verdadeiro quando exibir "0" seria apresentar ausência de coleta como dado. */
export function zeroSeriaEnganoso(cobertura: CoberturaBase | null | undefined): boolean {
  if (!cobertura) return false;
  return (
    cobertura.estado === "base_vazia" ||
    cobertura.estado === "coletando" ||
    cobertura.estado === "coleta_indisponivel" ||
    (cobertura.estado === "coleta_parcial" && cobertura.totalNoRecorte === 0)
  );
}
