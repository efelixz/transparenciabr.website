/**
 * Lista 2 · Rodada 2 · Item 10 — Dívida pública e juros (Tesouro/BCB).
 *
 * Guardas:
 * - parsers para o formato SGS do BCB ([{data:"dd/MM/aaaa", valor:"..."}],
 *   mesmo formato já usado em server/economy/sources.ts) e para linhas
 *   estruturadas do Tesouro; unidade declarada é obrigatória — valor sem
 *   unidade conhecida é recusado, nunca assumido;
 * - custo por dia = juros do período ÷ dias do período (fórmula visível);
 * - custo por habitante SÓ com população oficial do MESMO ano do valor;
 *   ano incompatível ou população ausente = lacuna, sem substituir por
 *   outro ano (mesma regra do custo por habitante municipal existente);
 * - o código da série SGS é parâmetro de quem liga o loader: não afirmamos
 *   aqui qual série representa a dívida — confirmar em staging na fonte
 *   oficial (BCB/Tesouro) antes de publicar qualquer número.
 */
import { errosDaFonte, sustentaFatoOficial, type FonteDocumental } from "../../rodada2/fonte";

export type UnidadeMonetaria = "BRL" | "BRL_milhoes" | "BRL_bilhoes";

const MULTIPLICADOR: Record<UnidadeMonetaria, number> = {
  BRL: 1,
  BRL_milhoes: 1e6,
  BRL_bilhoes: 1e9,
};

export function paraReais(valor: number, unidade: UnidadeMonetaria): number {
  if (!Number.isFinite(valor)) throw new Error("Valor monetário não finito");
  if (!(unidade in MULTIPLICADOR)) throw new Error(`Unidade monetária desconhecida: ${unidade}`);
  return valor * MULTIPLICADOR[unidade];
}

export interface PontoSerie {
  /** AAAA-MM-DD */
  data: string;
  valorReais: number;
}

/** Parser do formato SGS/BCB. Unidade vem declarada de quem configurou a série. */
export function parseSerieBcbSgs(entrada: unknown, unidade: UnidadeMonetaria): PontoSerie[] {
  if (!Array.isArray(entrada)) throw new Error("Série BCB inválida: esperado lista");
  return entrada.map((item) => {
    const registro = item as { data?: unknown; valor?: unknown };
    const match = typeof registro.data === "string" && registro.data.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) throw new Error("Data BCB inválida (esperado dd/MM/aaaa)");
    const data = `${match[3]}-${match[2]}-${match[1]}`;
    if (new Date(`${data}T00:00:00Z`).toISOString().slice(0, 10) !== data) {
      throw new Error("Data BCB fora do calendário");
    }
    const valor = typeof registro.valor === "string" ? Number(registro.valor) : registro.valor;
    if (typeof valor !== "number" || !Number.isFinite(valor)) throw new Error("Valor BCB inválido");
    return { data, valorReais: paraReais(valor, unidade) };
  });
}

export interface LinhaTesouro {
  /** AAAA-MM da referência. */
  referencia: string;
  estoque: number | null;
  jurosPeriodo: number | null;
  diasPeriodo: number | null;
}

/** Parser de linhas estruturadas do Tesouro (unidade declarada, campos ausentes = null). */
export function parseLinhasTesouro(entrada: unknown, unidade: UnidadeMonetaria): (LinhaTesouro & {
  estoqueReais: number | null;
  jurosPeriodoReais: number | null;
})[] {
  if (!Array.isArray(entrada)) throw new Error("Linhas do Tesouro inválidas: esperado lista");
  return entrada.map((item) => {
    const linha = item as Partial<LinhaTesouro>;
    if (!linha.referencia || !/^\d{4}-\d{2}$/.test(linha.referencia)) {
      throw new Error("Referência do Tesouro deve ser AAAA-MM");
    }
    const numeroOuNull = (valor: unknown, campo: string): number | null => {
      if (valor == null) return null;
      if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0) {
        throw new Error(`${campo} do Tesouro inválido`);
      }
      return valor;
    };
    const estoque = numeroOuNull(linha.estoque, "estoque");
    const juros = numeroOuNull(linha.jurosPeriodo, "juros do período");
    const dias = numeroOuNull(linha.diasPeriodo, "dias do período");
    return {
      referencia: linha.referencia,
      estoque,
      jurosPeriodo: juros,
      diasPeriodo: dias,
      estoqueReais: estoque == null ? null : paraReais(estoque, unidade),
      jurosPeriodoReais: juros == null ? null : paraReais(juros, unidade),
    };
  });
}

export interface ValorComFonte {
  valorReais: number;
  ano: number;
  fonte: FonteDocumental;
}

export interface ResumoDivida {
  estoque: (ValorComFonte & { porHabitante: number | null; formulaPorHabitante: string | null }) | null;
  jurosPeriodo:
    | (ValorComFonte & {
        diasPeriodo: number;
        custoPorDia: number;
        formulaPorDia: string;
        porHabitante: number | null;
        formulaPorHabitante: string | null;
      })
    | null;
  populacao: { habitantes: number; ano: number; fonte: FonteDocumental } | null;
  lacunas: string[];
  aviso: string;
}

export const AVISO_DIVIDA =
  "Custo por habitante é uma divisão do valor publicado pela população oficial do mesmo ano — " +
  "não é o que cada pessoa pagou. Estoque é o saldo da dívida na referência; juros são do período indicado.";

function porHabitante(
  valor: ValorComFonte,
  populacao: ResumoDivida["populacao"],
  rotulo: string,
  lacunas: string[],
): { porHabitante: number | null; formulaPorHabitante: string | null } {
  if (!populacao) {
    lacunas.push(`${rotulo} por habitante: população oficial não consta nesta coleta`);
    return { porHabitante: null, formulaPorHabitante: null };
  }
  if (populacao.ano !== valor.ano) {
    lacunas.push(
      `${rotulo} por habitante: população é de ${populacao.ano} e o valor é de ${valor.ano} — anos incompatíveis, cálculo não exibido`,
    );
    return { porHabitante: null, formulaPorHabitante: null };
  }
  return {
    porHabitante: valor.valorReais / populacao.habitantes,
    formulaPorHabitante: `${valor.valorReais} ÷ ${populacao.habitantes} habitantes (população oficial de ${populacao.ano})`,
  };
}

export function resumirDivida(entrada: {
  estoque?: ValorComFonte | null;
  jurosPeriodo?: (ValorComFonte & { diasPeriodo: number }) | null;
  populacao?: { habitantes: number; ano: number; fonte: FonteDocumental } | null;
}): ResumoDivida {
  const lacunas: string[] = [];
  const validarValor = (valor: ValorComFonte | null | undefined, rotulo: string): boolean => {
    if (!valor) {
      lacunas.push(`${rotulo} não consta nesta coleta`);
      return false;
    }
    if (!Number.isFinite(valor.valorReais) || valor.valorReais < 0) {
      lacunas.push(`${rotulo} com valor inválido: não exibido`);
      return false;
    }
    if (errosDaFonte(valor.fonte).length || !sustentaFatoOficial(valor.fonte)) {
      lacunas.push(`${rotulo} sem fonte oficial válida: não exibido`);
      return false;
    }
    return true;
  };

  let populacao: ResumoDivida["populacao"] = null;
  if (entrada.populacao) {
    if (
      Number.isFinite(entrada.populacao.habitantes) &&
      entrada.populacao.habitantes > 0 &&
      sustentaFatoOficial(entrada.populacao.fonte)
    ) {
      populacao = entrada.populacao;
    } else {
      lacunas.push("população inválida ou sem fonte oficial: custo por habitante não calculado");
    }
  }

  const estoque = validarValor(entrada.estoque, "estoque da dívida")
    ? { ...entrada.estoque!, ...porHabitante(entrada.estoque!, populacao, "estoque", lacunas) }
    : null;

  let jurosPeriodo: ResumoDivida["jurosPeriodo"] = null;
  if (validarValor(entrada.jurosPeriodo, "juros do período")) {
    const juros = entrada.jurosPeriodo!;
    if (!Number.isInteger(juros.diasPeriodo) || juros.diasPeriodo <= 0) {
      lacunas.push("juros do período sem dias do período válidos: custo por dia não calculado");
    } else {
      jurosPeriodo = {
        ...juros,
        custoPorDia: juros.valorReais / juros.diasPeriodo,
        formulaPorDia: `${juros.valorReais} ÷ ${juros.diasPeriodo} dias do período`,
        ...porHabitante(juros, populacao, "juros do período", lacunas),
      };
    }
  }

  return { estoque, jurosPeriodo, populacao, lacunas, aviso: AVISO_DIVIDA };
}

/** Loader BCB com fetch injetado; código da série confirmado por quem liga. */
export async function carregarSerieBcb(deps: {
  fetchJson: (url: string) => Promise<unknown>;
  serieCodigo: string;
  unidade: UnidadeMonetaria;
  ultimos?: number;
}): Promise<PontoSerie[]> {
  if (!/^\d+$/.test(deps.serieCodigo)) throw new Error("Código de série SGS deve ser numérico");
  const ultimos = deps.ultimos ?? 20;
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${deps.serieCodigo}/dados/ultimos/${ultimos}?formato=json`;
  return parseSerieBcbSgs(await deps.fetchJson(url), deps.unidade);
}
