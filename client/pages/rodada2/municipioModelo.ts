/**
 * Item 9 — Modelo da página de município (escala o piloto São Paulo/SP de
 * docs/CAMADA_LOCAL.md para qualquer município, pelos mesmos tipos de
 * client/lib/localidade.ts, sem editá-lo).
 *
 * Regra do ano: custo por habitante só com população oficial IBGE do MESMO
 * ano do fato, via `custoPorHabitante` existente. Cargo sem fonte não é
 * exibido como fato: vira lacuna por campo.
 */
import { custoPorHabitante, type CustoPorHabitante, type LocalidadeRef, type PopulacaoMunicipal } from "@/lib/localidade";
import type { FonteExibicao } from "@/components/rodada2/tipos";

export interface CargoMunicipalExibicao {
  nome: string;
  cargo: "prefeito" | "vice-prefeito" | "vereador";
  partido?: string | null;
  mandatoInicio?: string | null;
  mandatoFim?: string | null;
  situacao?: string | null;
  fonte: FonteExibicao;
}

export interface ContratoMunicipalExibicao {
  id: string;
  orgao: string;
  fornecedor?: string | null;
  valor: number | null;
  anoPublicacao: number | null;
  fonte: FonteExibicao;
}

export interface IndicadorMunicipalExibicao {
  rotulo: string;
  valor: number | null;
  unidade: string;
  ano: number | null;
  fonte: FonteExibicao;
}

export interface DadosMunicipio {
  localidade: LocalidadeRef;
  prefeito?: CargoMunicipalExibicao | null;
  vereadores?: CargoMunicipalExibicao[] | null;
  contratos?: ContratoMunicipalExibicao[] | null;
  indicadores?: IndicadorMunicipalExibicao[] | null;
  populacao?: PopulacaoMunicipal | null;
}

export function cargoExibivel(cargo: CargoMunicipalExibicao | null | undefined): cargo is CargoMunicipalExibicao {
  return !!cargo && !!cargo.nome?.trim() && !!cargo.fonte?.nome?.trim() && /^https?:\/\//.test(cargo.fonte?.url || "");
}

/** Custo por habitante de um contrato/indicador, só ano compatível. */
export function custoDoFato(
  fato: { valor: number | null; ano: number | null },
  populacao: PopulacaoMunicipal | null | undefined,
): CustoPorHabitante {
  return custoPorHabitante({ valor: fato.valor, ano: fato.ano, populacao: populacao ?? null });
}

export interface MunicipioPreparado {
  localidade: LocalidadeRef;
  prefeito: CargoMunicipalExibicao | null;
  vereadores: CargoMunicipalExibicao[];
  contratos: Array<ContratoMunicipalExibicao & { custo: CustoPorHabitante }>;
  indicadores: IndicadorMunicipalExibicao[];
  lacunas: string[];
}

export function prepararMunicipio(dados: DadosMunicipio): MunicipioPreparado {
  const lacunas: string[] = [];
  const prefeito = cargoExibivel(dados.prefeito) ? dados.prefeito : null;
  if (!prefeito) lacunas.push("Prefeito: sem registro com fonte oficial ligado a este município nesta base.");
  const vereadores = (dados.vereadores || []).filter(cargoExibivel);
  if (!vereadores.length) lacunas.push("Vereadores: sem registros com fonte oficial ligados a este município nesta base.");
  const contratos = (dados.contratos || []).map((contrato) => ({
    ...contrato,
    custo: custoDoFato({ valor: contrato.valor, ano: contrato.anoPublicacao }, dados.populacao),
  }));
  if (!contratos.length) lacunas.push("Contratos: nenhum contrato ligado a este município nesta base.");
  const indicadores = dados.indicadores || [];
  if (!indicadores.length) lacunas.push("Indicadores: nenhum indicador com fonte para este município nesta base.");
  if (!dados.populacao || !Object.keys(dados.populacao.porAno).length) {
    lacunas.push("População: série oficial do IBGE não carregada; custo por habitante indisponível.");
  }
  return { localidade: dados.localidade, prefeito, vereadores, contratos, indicadores, lacunas };
}
