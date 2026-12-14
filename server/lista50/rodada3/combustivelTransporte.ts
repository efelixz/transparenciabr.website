/**
 * Item 27 — combustível ANP ligado à página do município (amostra, semana,
 * comparação na mesma semana/produto/unidade; reusa o repositório ANP da
 * camada local). Item 28 — transporte além de SP: registro validado por
 * cidade ou lacuna honesta com o que falta mapear; tarifa de outra cidade
 * nunca é emprestada.
 */
import { ANP_SHPC_FONTE } from "../../local/anpPrecos";
import { normalizarNomeMunicipio } from "../../local/combustivelCasamento";
import { isTabelaCombustivelAusente } from "../../local/combustivelRepositorio";
import {
  montarTransporteCidade,
  validarRegistroTransporte,
  type RegistroTransporteCidade,
  type TransporteCidadeResponse,
} from "../../local/transporte";
import { secaoIndisponivel, secaoLacuna, type LoadersRodada3, type MunicipioRef, type Secao } from "./tipos";

/** Abaixo disto a média da amostra é sinalizada como amostra pequena. */
export const AMOSTRA_PEQUENA_COLETAS = 5;

export interface CombustivelCidadeLigado {
  estado: "ok" | "municipio-sem-coleta" | "sem-dados";
  produto: string;
  unidade: string | null;
  /** Semana mais recente da série do município (null sem série). */
  semanaMaisRecente: string | null;
  /** Nº de coletas (revendas) da semana mais recente — tamanho da amostra. */
  coletasSemanaMaisRecente: number | null;
  amostraPequena: boolean;
  serie: { semanaInicio: string; coletas: number; precoMedio: number; precoMinimo: number; precoMaximo: number }[];
  /** Média ponderada pelas coletas, mesma semana/produto/unidade. */
  comparacao: {
    semanaInicio: string;
    estado: { precoMedioPonderado: number; coletas: number; municipios: number } | null;
    nacional: { precoMedioPonderado: number; coletas: number; municipios: number } | null;
  } | null;
  cobertura: { semanaMaisRecente: string | null; municipiosNaSemanaMaisRecente: number; coletadoEm: string | null };
  limitacoes: string[];
  fonte: { nome: string; pagina: string };
}

const LIMITACOES_COMBUSTIVEL = [
  "Pesquisa por amostra de revendas da ANP: a média é da amostra coletada na semana, não de todos os postos do município.",
  "Município fora da amostra numa semana não tem preço publicado naquela semana; ausência não é zero nem ausência de postos.",
  "Comparação com estado/país só na mesma semana, produto e unidade, ponderada pelas coletas.",
  "O preço de revenda não decompõe produto, impostos, distribuição e margem; decomposição exige fonte própria, ainda não integrada.",
];

export async function montarCombustivelLigado(
  municipio: MunicipioRef,
  produto: string,
  loaders: LoadersRodada3,
): Promise<Secao<CombustivelCidadeLigado>> {
  if (!loaders.combustivel) {
    return secaoLacuna(
      `Combustível (ANP) ainda não ligado a loader nesta base para ${municipio.nome}/${municipio.uf}: nenhum preço é estimado — lacuna, não zero.`,
    );
  }
  let resultado;
  try {
    resultado = await loaders.combustivel({
      uf: municipio.uf,
      municipioIbgeId: Number(municipio.codigoIbge),
      municipioNomeNormalizado: normalizarNomeMunicipio(municipio.nome),
      produto,
      semanas: 12,
    });
  } catch (erro) {
    if (isTabelaCombustivelAusente(erro)) {
      return secaoIndisponivel("A base de preços da ANP ainda não foi criada/importada neste ambiente (tabela ausente).");
    }
    throw erro;
  }
  // Anti-piloto: série de outro município não entra nesta página.
  if (resultado.municipio && resultado.municipio.ibgeId !== Number(municipio.codigoIbge)) {
    return secaoLacuna(
      `A consulta ANP retornou série de outro município (IBGE ${resultado.municipio.ibgeId}); descartada — preço de outra cidade não é exibido como se fosse de ${municipio.nome}/${municipio.uf}.`,
    );
  }
  const base = {
    produto,
    unidade: resultado.unidade,
    cobertura: resultado.cobertura,
    limitacoes: LIMITACOES_COMBUSTIVEL,
    fonte: { nome: ANP_SHPC_FONTE.nome, pagina: ANP_SHPC_FONTE.pagina },
  };
  if (!resultado.serie.length || !resultado.municipio) {
    const semColeta = !!resultado.cobertura.semanaMaisRecente;
    return {
      status: "lacuna",
      dados: {
        ...base,
        estado: semColeta ? "municipio-sem-coleta" : "sem-dados",
        semanaMaisRecente: null,
        coletasSemanaMaisRecente: null,
        amostraPequena: false,
        serie: [],
        comparacao: null,
      },
      lacunas: [{
        status: "sem-dado",
        motivo: semColeta
          ? `Há coleta ANP importada de ${produto}, mas ${municipio.nome}/${municipio.uf} não aparece na amostra no período consultado. Lacuna da amostra — não é preço zero nem ausência de postos.`
          : `Nenhuma coleta ANP de ${produto} foi importada ainda; sem importação, não há preço para mostrar e nenhum é estimado.`,
      }],
    };
  }
  const recente = resultado.serie[0];
  const amostraPequena = recente.coletas < AMOSTRA_PEQUENA_COLETAS;
  return {
    status: amostraPequena ? "parcial" : "ok",
    dados: {
      ...base,
      estado: "ok",
      semanaMaisRecente: recente.semanaInicio,
      coletasSemanaMaisRecente: recente.coletas,
      amostraPequena,
      serie: resultado.serie.map((s) => ({
        semanaInicio: s.semanaInicio, coletas: s.coletas,
        precoMedio: s.precoMedio, precoMinimo: s.precoMinimo, precoMaximo: s.precoMaximo,
      })),
      comparacao: resultado.comparacao,
    },
    lacunas: amostraPequena
      ? [{ status: "nao-calculado", motivo: `Amostra pequena na semana mais recente (${recente.coletas} coleta(s), mínimo de referência ${AMOSTRA_PEQUENA_COLETAS}): a média oscila muito entre semanas; leia com a série, não como preço fixo da cidade.` }]
      : [],
  };
}

/** O que falta mapear para uma cidade entrar no transporte (item 28). */
export const CHECKLIST_TRANSPORTE_CIDADE = [
  "identificar o órgão gestor municipal e o sistema (ônibus, metrô, VLT) no escopo",
  "ato oficial que fixa a tarifa vigente (lei/decreto/portaria no diário oficial do município), com vigência",
  "passageiros transportados do órgão gestor, com definição (embarques × pagantes) e período",
  "subsídio/compensação tarifária do mesmo período (orçamento/portal de transparência), sem confundir com a despesa da função Transporte do RREO",
  "concessionárias e contratos de concessão ligados (PNCP/órgão gestor)",
] as const;

export interface TransporteCidadeLigado {
  resposta: TransporteCidadeResponse;
  /** Checklist do que falta para esta cidade (vazio quando há registro). */
  faltaMapear: string[];
}

export function montarTransporteLigado(
  municipio: MunicipioRef,
  registros: RegistroTransporteCidade[] | undefined,
): Secao<TransporteCidadeLigado> {
  const registro = (registros ?? []).find((r) => r.codigoIbge === municipio.codigoIbge) ?? null;
  if (!registro) {
    const resposta = montarTransporteCidade(null, {
      uf: municipio.uf, municipioNome: municipio.nome, codigoIbge: municipio.codigoIbge,
    });
    return {
      status: "lacuna",
      dados: { resposta, faltaMapear: [...CHECKLIST_TRANSPORTE_CIDADE] },
      lacunas: [
        { status: "sem-dado", motivo: `Transporte de ${municipio.nome}/${municipio.uf}: ainda não há adaptador validado do órgão gestor desta cidade. Tarifa, subsídio e passageiros de outra cidade (ex.: o piloto São Paulo/SP) NÃO são usados aqui.` },
        ...resposta.lacunas.map((motivo) => ({ status: "sem-dado" as const, motivo })),
      ],
    };
  }
  const problemas = validarRegistroTransporte(registro);
  if (problemas.length) {
    return secaoIndisponivel(
      `Registro de transporte de ${municipio.nome}/${municipio.uf} recusado na validação (${problemas.join(" ")}); número sem fonte oficial por campo não vira fato público.`,
    );
  }
  const resposta = montarTransporteCidade(registro, {
    uf: municipio.uf, municipioNome: municipio.nome, codigoIbge: municipio.codigoIbge,
  });
  return {
    status: resposta.lacunas.length ? "parcial" : "ok",
    dados: { resposta, faltaMapear: [] },
    lacunas: resposta.lacunas.map((motivo) => ({ status: "sem-dado" as const, motivo })),
  };
}
