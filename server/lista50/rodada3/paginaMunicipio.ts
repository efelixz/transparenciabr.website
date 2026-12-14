/**
 * Item 21 — página do município ligada: agrega as seções 22–30 para UM
 * município (código IBGE), cada uma com estado honesto próprio. Erro ou
 * ausência numa seção vira lacuna/indisponível daquela seção — nunca
 * derruba a página, nunca empresta dado do piloto ou de outra cidade.
 * Seções 23–26 (contratos/rastro/aditivos/preço) também vivem aqui como
 * montadores reutilizáveis pelas rotas individuais.
 */
import { rankingEmpresasCidade, type RankingCidade } from "../../lista4/rodada1/rankingCidade";
import { montarRastro, type RastroDoReal } from "../../lista4/rodada1/rastro";
import { alertasDeAditivos, type ResultadoAlertasAditivos } from "../../lista4/rodada1/contrato";
import { precoDeReferencia, type ConsultaPrecoReferencia, type PrecoReferencia } from "../../lista4/rodada1/precoReferencia";
import type { OrcamentoCidade } from "../../lista4/rodada3/orcamentoCidade";
import { montarOrcamentoLigado } from "./orcamentoLigado";
import { montarCombustivelLigado, montarTransporteLigado, type CombustivelCidadeLigado, type TransporteCidadeLigado } from "./combustivelTransporte";
import { montarIndicadoresLigados, type IndicadoresCidadeLigados } from "./indicadoresLigados";
import { etapaDoContrato } from "./adaptadoresPncp";
import {
  secaoIndisponivel, secaoLacuna,
  type ConsultaCidade, type LoadersRodada3, type MunicipioRef, type Secao,
} from "./tipos";

/** Isola falha de loader: seção indisponível com motivo, página de pé. */
async function isolada<T>(nome: string, fn: () => Promise<Secao<T>>): Promise<Secao<T>> {
  try {
    return await fn();
  } catch (erro) {
    return secaoIndisponivel(
      `${nome} indisponível nesta consulta (${erro instanceof Error ? erro.message : "erro inesperado do loader"}). As demais seções seguem; nenhum valor foi estimado no lugar.`,
    );
  }
}

/** Item 23 — ranking de empresas da cidade (PNCP; contratado ≠ pago). */
export async function montarRankingLigado(
  consulta: ConsultaCidade & { limite?: number },
  loaders: LoadersRodada3,
): Promise<Secao<RankingCidade & { semDataAssinatura: number }>> {
  if (!loaders.contratosCidade) {
    return secaoLacuna(
      `Contratos PNCP de ${consulta.municipio.nome}/${consulta.municipio.uf} ainda não ligados a loader nesta base: sem contratos coletados, não há ranking — ausência não é total zero para empresa nenhuma.`,
    );
  }
  const { registros, semDataAssinatura } = await loaders.contratosCidade(consulta);
  const ranking = rankingEmpresasCidade(registros, {
    municipioNome: consulta.municipio.nome,
    uf: consulta.municipio.uf,
    ano: consulta.ano,
    limite: consulta.limite,
  });
  const lacunas = [...ranking.lacunas];
  if (semDataAssinatura > 0) {
    lacunas.push({
      status: "nao-calculado",
      motivo: `${semDataAssinatura} contrato(s) do recorte sem data de assinatura no PNCP ficaram fora do ranking por ano (não usamos o ano de publicação fingindo assinatura).`,
    });
  }
  lacunas.push({
    status: "sem-dado",
    motivo: "Valor do ranking é o valor global CONTRATADO publicado no PNCP — não é valor pago nem entregue; pagamento só consta com documento próprio (Rastro do real).",
  });
  return {
    status: ranking.status === "ok" ? (lacunas.length > 1 ? "parcial" : "ok") : "lacuna",
    dados: { ...ranking, semDataAssinatura },
    lacunas,
  };
}

/**
 * Item 24 — rastro ligado: etapas do loader oficial quando existe; senão,
 * se o título é um id PNCP localizado, o contrato documenta só a etapa
 * empenho/contrato. Etapas nunca somadas (montarRastro).
 */
export async function montarRastroLigado(
  titulo: string,
  loaders: LoadersRodada3,
): Promise<Secao<RastroDoReal>> {
  const etapas = loaders.etapasRastro ? await loaders.etapasRastro(titulo) : [];
  if (!etapas.length && loaders.contratoPorId) {
    const contrato = await loaders.contratoPorId(titulo);
    if (contrato) etapas.push(etapaDoContrato(contrato));
  }
  if (!etapas.length && !loaders.etapasRastro && !loaders.contratoPorId) {
    return secaoLacuna(
      "Rastro do real ainda não ligado a loader oficial nesta base: origem, empenho/contrato, pagamento e entrega aparecem como lacunas nomeadas — não afirmamos que o valor foi pago ou entregue.",
    );
  }
  const rastro = montarRastro(titulo, etapas);
  return {
    status: rastro.status === "ok" ? (rastro.lacunas.length ? "parcial" : "ok") : "lacuna",
    dados: rastro,
    lacunas: rastro.lacunas,
  };
}

/** Item 25 — alerta de aditivos ligado (limiar configurável, sem juízo). */
export async function montarAditivosLigado(
  consulta: ConsultaCidade & { limiarPercentual?: number },
  loaders: LoadersRodada3,
): Promise<Secao<ResultadoAlertasAditivos>> {
  if (!loaders.contratosCompletos) {
    return secaoLacuna(
      `Aditivos de contratos de ${consulta.municipio.nome}/${consulta.municipio.uf} ainda não ligados a loader nesta base: sem termos aditivos documentados, não há percentual nem alerta — ausência não é 0%.`,
    );
  }
  const contratos = await loaders.contratosCompletos(consulta);
  const resultado = alertasDeAditivos(contratos, { limiarPercentual: consulta.limiarPercentual });
  return {
    status: resultado.status === "ok" ? (resultado.naoCalculados.length ? "parcial" : "ok") : "lacuna",
    dados: resultado,
    lacunas: resultado.lacunas,
  };
}

/** Item 26 — preço de referência ligado (mediana, amostra mínima). */
export async function montarPrecoLigado(
  consulta: ConsultaCidade & ConsultaPrecoReferencia,
  loaders: LoadersRodada3,
): Promise<Secao<PrecoReferencia>> {
  if (!loaders.itensCompra) {
    return secaoLacuna(
      "Itens de compra oficial ainda não ligados a loader nesta base (a tabela atual guarda contratos, não itens): sem amostra comparável, não há mediana — e nenhum preço é acusado de alto ou baixo sem ela.",
    );
  }
  const itens = await loaders.itensCompra(consulta);
  const resultado = precoDeReferencia(itens, consulta);
  return {
    status: resultado.status === "ok" ? "ok" : "lacuna",
    dados: resultado,
    lacunas: resultado.lacunas,
  };
}

export interface PaginaMunicipioLigada {
  municipio: MunicipioRef;
  ano: number;
  /** Resumo honesto: quantas seções têm dado, parcial ou lacuna. */
  cobertura: { comDado: number; parciais: number; lacunas: number; indisponiveis: number; totalSecoes: number };
  secoes: {
    orcamento: Secao<OrcamentoCidade>;
    contratosRanking: Secao<RankingCidade & { semDataAssinatura: number }>;
    aditivosAlerta: Secao<ResultadoAlertasAditivos>;
    combustivel: Secao<CombustivelCidadeLigado>;
    transporte: Secao<TransporteCidadeLigado>;
    indicadores: Secao<IndicadoresCidadeLigados>;
  };
  nota: string;
}

export async function montarPaginaMunicipio(
  consulta: ConsultaCidade & { bimestre?: number; produtoCombustivel?: string; limiarAditivos?: number },
  loaders: LoadersRodada3,
): Promise<PaginaMunicipioLigada> {
  const [orcamento, contratosRanking, aditivosAlerta, combustivel, transporte, indicadores] =
    await Promise.all([
      isolada("Orçamento da cidade", () =>
        montarOrcamentoLigado({ ...consulta, bimestre: consulta.bimestre ?? 6 }, loaders)),
      isolada("Contratos da cidade", () => montarRankingLigado(consulta, loaders)),
      isolada("Alerta de aditivos", () =>
        montarAditivosLigado({ ...consulta, limiarPercentual: consulta.limiarAditivos }, loaders)),
      isolada("Combustível ANP", () =>
        montarCombustivelLigado(consulta.municipio, consulta.produtoCombustivel ?? "GASOLINA", loaders)),
      isolada("Transporte", async () =>
        montarTransporteLigado(consulta.municipio, loaders.transporteRegistros)),
      isolada("Indicadores da cidade", () => montarIndicadoresLigados(consulta, loaders)),
    ]);
  const secoes = { orcamento, contratosRanking, aditivosAlerta, combustivel, transporte, indicadores };
  const statuses = Object.values(secoes).map((s) => s.status);
  return {
    municipio: consulta.municipio,
    ano: consulta.ano,
    cobertura: {
      comDado: statuses.filter((s) => s === "ok").length,
      parciais: statuses.filter((s) => s === "parcial").length,
      lacunas: statuses.filter((s) => s === "lacuna").length,
      indisponiveis: statuses.filter((s) => s === "indisponivel").length,
      totalSecoes: statuses.length,
    },
    secoes,
    nota:
      `Página de ${consulta.municipio.nome}/${consulta.municipio.uf} (IBGE ${consulta.municipio.codigoIbge}): ` +
      "cada seção mostra dado oficial desta cidade ou lacuna nomeada. Nenhuma seção usa dado de outra cidade " +
      "(nem do piloto São Paulo/SP); lacuna é ausência de coleta nesta base, não ausência na cidade nem zero.",
  };
}
