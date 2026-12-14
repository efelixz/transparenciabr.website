import type { IdadeDadosFonte } from "./contratos";

/**
 * Item 10 — idade dos dados por fonte, visível ao cidadão.
 *
 * A idade é calculada da data de COLETA (quando buscamos na fonte
 * oficial), não da data do fato. Sem data de coleta, o estado é
 * lacuna nomeada — nunca presumimos "atualizado hoje". Data futura
 * ou inválida é sinalizada, não arredondada para zero.
 */

export interface EntradaIdadeDados {
  fonte: string;
  fonteUrl?: string | null;
  coletadoEm?: string | Date | null;
  atualizadoNaFonteEm?: string | Date | null;
  /** Cadência esperada (dias). Padrão 1 (ciclo diário do auto-sync). */
  cadenciaDias?: number;
}

const DIA_MS = 86_400_000;

function paraData(valor: string | Date | null | undefined): Date | null {
  if (valor == null) return null;
  const data = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function rotuloIdade(idadeDias: number): string {
  if (idadeDias === 0) return "coletado hoje";
  if (idadeDias === 1) return "coletado ontem";
  if (idadeDias < 30) return `coletado há ${idadeDias} dias`;
  const meses = Math.floor(idadeDias / 30);
  return meses === 1 ? "coletado há cerca de 1 mês" : `coletado há cerca de ${meses} meses`;
}

export function avaliarIdadeDados(
  entrada: EntradaIdadeDados,
  agora: Date = new Date(),
): IdadeDadosFonte {
  const cadenciaDias = Math.max(1, Math.floor(entrada.cadenciaDias ?? 1));
  const base = {
    fonte: entrada.fonte,
    fonteUrl: entrada.fonteUrl ?? null,
    atualizadoNaFonteEm: paraData(entrada.atualizadoNaFonteEm)?.toISOString() ?? null,
    cadenciaDias,
  };

  if (entrada.coletadoEm == null || entrada.coletadoEm === "") {
    return {
      ...base,
      coletadoEm: null,
      idadeDias: null,
      estado: "sem_data_coleta",
      rotulo: "data de coleta não informada",
      lacuna: {
        codigo: "sem_data_coleta",
        descricao:
          "Não sabemos quando este dado foi coletado na fonte oficial; trate a atualidade como não confirmada.",
        fonteEsperada: entrada.fonte,
        fonteUrl: base.fonteUrl,
      },
    };
  }

  const coletado = paraData(entrada.coletadoEm);
  if (!coletado || coletado.getTime() > agora.getTime() + DIA_MS) {
    return {
      ...base,
      coletadoEm: coletado?.toISOString() ?? null,
      idadeDias: null,
      estado: "data_invalida",
      rotulo: "data de coleta inválida",
      lacuna: {
        codigo: "data_coleta_invalida",
        descricao:
          "A data de coleta registrada é inválida ou está no futuro; a atualidade deste dado não está confirmada.",
        fonteEsperada: entrada.fonte,
        fonteUrl: base.fonteUrl,
      },
    };
  }

  const idadeDias = Math.max(0, Math.floor((agora.getTime() - coletado.getTime()) / DIA_MS));
  const estado =
    idadeDias <= cadenciaDias
      ? "atual"
      : idadeDias <= cadenciaDias * 3
        ? "envelhecendo"
        : "desatualizado";
  return {
    ...base,
    coletadoEm: coletado.toISOString(),
    idadeDias,
    estado,
    rotulo: rotuloIdade(idadeDias),
    lacuna:
      estado === "desatualizado"
        ? {
            codigo: "dado_desatualizado",
            descricao: `Última coleta há ${idadeDias} dias, acima da cadência esperada de ${cadenciaDias} dia(s); pode haver mudança na fonte oficial ainda não refletida aqui.`,
            fonteEsperada: entrada.fonte,
            fonteUrl: base.fonteUrl,
          }
        : null,
  };
}

/** Ordena da fonte mais velha para a mais nova; sem data vai primeiro (pior caso visível). */
export function ordenarPorIdade(fontes: IdadeDadosFonte[]): IdadeDadosFonte[] {
  const peso = (f: IdadeDadosFonte) => (f.idadeDias == null ? Number.POSITIVE_INFINITY : f.idadeDias);
  return [...fontes].sort((a, b) => peso(b) - peso(a));
}
