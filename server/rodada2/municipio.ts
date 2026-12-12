/**
 * Item 9 (lado servidor) — Página de município escalando o piloto SP.
 *
 * Monta o payload da página para qualquer município a partir do que a
 * integração fornecer (TSE eleitos, PNCP contratos, IBGE população,
 * indicadores). O que não vier — ou vier sem fonte — vira lacuna por campo,
 * nunca nome/valor inventado. Custo por habitante só com população do
 * MESMO ano do fato (mesma regra de client/lib/localidade.ts).
 */
import { fonteValida, type FonteDocumental } from "./fonte";

export interface CargoMunicipal {
  nome: string;
  cargo: "prefeito" | "vice-prefeito" | "vereador";
  partido?: string | null;
  mandatoInicio?: string | null;
  mandatoFim?: string | null;
  /** Ex.: "em exercício confirmado" vs "eleito (exercício não confirmado)". */
  situacao?: string | null;
  fonte: FonteDocumental;
}

export interface ContratoMunicipal {
  id: string;
  orgao: string;
  fornecedor?: string | null;
  /** null = valor não publicado na fonte; nunca vira zero. */
  valor: number | null;
  anoPublicacao: number | null;
  fonte: FonteDocumental;
}

export interface IndicadorMunicipal {
  rotulo: string;
  valor: number | null;
  unidade: string;
  ano: number | null;
  fonte: FonteDocumental;
}

export interface EntradaMunicipio {
  uf: string;
  municipioNome: string;
  municipioIbgeId: number;
  prefeito?: CargoMunicipal | null;
  vereadores?: CargoMunicipal[] | null;
  contratos?: ContratoMunicipal[] | null;
  indicadores?: IndicadorMunicipal[] | null;
  /** ano -> população estimada IBGE; só anos publicados. */
  populacaoPorAno?: Record<number, number> | null;
  fontePopulacao?: FonteDocumental | null;
}

export type CustoPorHabitanteMunicipio =
  | { status: "ok"; ano: number; habitantes: number; porHabitante: number }
  | { status: "sem-valor"; ano: number | null }
  | { status: "sem-populacao-do-periodo"; ano: number; anosDisponiveis: number[] };

export function custoPorHabitanteMunicipio(input: {
  valor: number | null | undefined;
  ano: number | null | undefined;
  populacaoPorAno: Record<number, number> | null | undefined;
}): CustoPorHabitanteMunicipio {
  const ano = typeof input.ano === "number" && Number.isInteger(input.ano) ? input.ano : null;
  if (typeof input.valor !== "number" || !Number.isFinite(input.valor) || input.valor < 0 || ano === null) {
    return { status: "sem-valor", ano };
  }
  const habitantes = input.populacaoPorAno?.[ano];
  if (!habitantes || habitantes <= 0) {
    return {
      status: "sem-populacao-do-periodo",
      ano,
      anosDisponiveis: Object.keys(input.populacaoPorAno || {}).map(Number).sort((a, b) => a - b),
    };
  }
  return { status: "ok", ano, habitantes, porHabitante: input.valor / habitantes };
}

export interface PayloadMunicipio {
  uf: string;
  municipioNome: string;
  municipioIbgeId: number;
  prefeito: CargoMunicipal | null;
  vereadores: CargoMunicipal[];
  contratos: Array<ContratoMunicipal & { custoPorHabitante: CustoPorHabitanteMunicipio }>;
  indicadores: IndicadorMunicipal[];
  populacao: { porAno: Record<number, number>; fonte: FonteDocumental | null };
  /** Lacuna explícita por campo ausente/sem fonte. */
  lacunas: string[];
}

function cargoComFonte(cargo: CargoMunicipal | null | undefined): cargo is CargoMunicipal {
  return !!cargo && !!cargo.nome?.trim() && fonteValida(cargo.fonte);
}

export function montarPayloadMunicipio(entrada: EntradaMunicipio): PayloadMunicipio {
  const lacunas: string[] = [];

  const prefeito = cargoComFonte(entrada.prefeito) ? entrada.prefeito : null;
  if (!prefeito) lacunas.push("prefeito: sem registro com fonte oficial ligado a este município nesta base");

  const vereadores = (entrada.vereadores || []).filter(cargoComFonte);
  if (!vereadores.length) lacunas.push("vereadores: sem registros com fonte oficial ligados a este município nesta base");
  else if (entrada.vereadores && vereadores.length < entrada.vereadores.length) {
    lacunas.push("vereadores: parte dos registros veio sem fonte válida e foi omitida");
  }

  const contratosBrutos = (entrada.contratos || []).filter((c) => fonteValida(c.fonte));
  if (!contratosBrutos.length) lacunas.push("contratos: nenhum contrato com fonte ligado a este município nesta base");
  const contratos = contratosBrutos.map((contrato) => ({
    ...contrato,
    custoPorHabitante: custoPorHabitanteMunicipio({
      valor: contrato.valor,
      ano: contrato.anoPublicacao,
      populacaoPorAno: entrada.populacaoPorAno,
    }),
  }));

  const indicadores = (entrada.indicadores || []).filter((i) => fonteValida(i.fonte));
  if (!indicadores.length) lacunas.push("indicadores: nenhum indicador com fonte para este município nesta base");

  const porAno = entrada.populacaoPorAno || {};
  if (!Object.keys(porAno).length) lacunas.push("população: série IBGE não carregada para este município");

  return {
    uf: entrada.uf,
    municipioNome: entrada.municipioNome,
    municipioIbgeId: entrada.municipioIbgeId,
    prefeito,
    vereadores,
    contratos,
    indicadores,
    populacao: { porAno, fonte: entrada.fontePopulacao ?? null },
    lacunas,
  };
}
