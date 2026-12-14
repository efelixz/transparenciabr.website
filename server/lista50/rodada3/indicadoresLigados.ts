/**
 * Item 29 — indicadores da cidade ligados (saúde/educação/segurança/
 * saneamento, cada um com ano/definição/unidade/fonte; catálogos e
 * validadores da lista4 rodada3). Loader ausente por área = catálogo
 * inteiro em lacuna nomeada + lacuna de ligação; valor de outro
 * município/ano é recusado pelos próprios montadores.
 *
 * Item 30 — comparação de cidades ligada: mesma régua/ano ou nada, sem
 * vencedora (compararCidades, lista4 rodada4). Cidade sem registro no
 * indicador/ano é listada à parte — não entra com zero nem com fonte
 * inventada para "completar" a tabela.
 */
import { montarSaudeCidade, type SaudeCidade } from "../../lista4/rodada3/saudeCidade";
import { montarEducacaoCidade, type EducacaoCidade, type EtapaEducacao, type RedeEducacao } from "../../lista4/rodada3/educacaoCidade";
import { montarSegurancaCidade, type SegurancaCidade } from "../../lista4/rodada3/segurancaCidade";
import { montarSaneamentoCidade, type SaneamentoCidade } from "../../lista4/rodada3/saneamentoCidade";
import { compararCidades, type ResultadoComparacao, type ValorCidade } from "../../lista4/rodada4/comparacaoCidades";
import type { IndicadorOficial } from "../../lista4/rodada3/fonte";
import { secaoLacuna, type ConsultaCidade, type LoadersRodada3, type MunicipioRef, type Secao } from "./tipos";

export interface IndicadoresCidadeLigados {
  saude: SaudeCidade;
  educacao: EducacaoCidade;
  seguranca: SegurancaCidade;
  saneamento: SaneamentoCidade;
  /** Áreas sem loader ligado nesta base (lacuna de ligação, não da cidade). */
  areasSemLoader: string[];
}

export async function montarIndicadoresLigados(
  consulta: ConsultaCidade & { etapa?: EtapaEducacao; rede?: RedeEducacao },
  loaders: LoadersRodada3,
): Promise<Secao<IndicadoresCidadeLigados>> {
  const ind = loaders.indicadores ?? {};
  const areasSemLoader: string[] = [];
  const etapa = consulta.etapa ?? "anos-iniciais-fundamental";
  const rede = consulta.rede ?? "municipal";
  const [saudeValores, educacaoRegistros, segurancaRegistros, saneamentoValores] = await Promise.all([
    ind.saude ? ind.saude(consulta) : (areasSemLoader.push("saúde (DATASUS)"), [] as IndicadorOficial[]),
    ind.educacao ? ind.educacao({ ...consulta, etapa, rede }) : (areasSemLoader.push("educação (INEP)"), []),
    ind.seguranca ? ind.seguranca(consulta) : (areasSemLoader.push("segurança (MJSP/secretarias)"), []),
    ind.saneamento ? ind.saneamento(consulta) : (areasSemLoader.push("saneamento (SNIS/SINISA)"), [] as IndicadorOficial[]),
  ]);
  const dados: IndicadoresCidadeLigados = {
    saude: montarSaudeCidade(saudeValores, consulta),
    educacao: montarEducacaoCidade(educacaoRegistros, { ...consulta, etapa, rede }),
    seguranca: montarSegurancaCidade(segurancaRegistros, consulta),
    saneamento: montarSaneamentoCidade(saneamentoValores, consulta),
    areasSemLoader,
  };
  const statuses = [dados.saude.status, dados.educacao.status, dados.seguranca.status, dados.saneamento.status];
  const status = statuses.every((s) => s === "ok") && !areasSemLoader.length
    ? "ok"
    : statuses.some((s) => s !== "lacuna")
      ? "parcial"
      : "lacuna";
  const lacunas = [
    ...areasSemLoader.map((area) => ({
      status: "indisponivel" as const,
      motivo: `Indicadores de ${area} ainda não ligados a loader oficial nesta base para ${consulta.municipio.nome}/${consulta.municipio.uf} em ${consulta.ano}; o catálogo aparece em lacuna — ausência de coleta, não zero nem desempenho da cidade.`,
    })),
    ...dados.saude.lacunas, ...dados.educacao.lacunas,
    ...dados.seguranca.lacunas, ...dados.saneamento.lacunas,
  ];
  return { status, dados, lacunas };
}

export interface ComparacaoCidadesLigada {
  indicadorId: string;
  ano: number;
  resultado: ResultadoComparacao;
  /** Cidades pedidas sem registro oficial do indicador/ano (fora da tabela). */
  semRegistro: MunicipioRef[];
  aviso: string;
}

export async function montarComparacaoLigada(
  consulta: { indicadorId: string; ano: number; municipios: MunicipioRef[] },
  loaders: LoadersRodada3,
): Promise<Secao<ComparacaoCidadesLigada>> {
  if (consulta.municipios.length < 2) {
    return secaoLacuna("Comparação exige pelo menos duas cidades; com uma só, não há comparação nem vencedora.");
  }
  if (!loaders.indicadoresComparacao) {
    return secaoLacuna(
      `Comparação de cidades (${consulta.indicadorId}, ${consulta.ano}) ainda não ligada a loader oficial nesta base: nenhum valor é exibido sem fonte importada das duas cidades na mesma régua e ano.`,
    );
  }
  const registros = await loaders.indicadoresComparacao(consulta);
  const valores: ValorCidade[] = [];
  const semRegistro: MunicipioRef[] = [];
  for (const m of consulta.municipios) {
    const r = registros.find(
      (x) => x.municipio?.codigoIbge === m.codigoIbge && x.indicadorId === consulta.indicadorId && x.ano === consulta.ano,
    );
    if (!r || !r.fonte) { semRegistro.push(m); continue; }
    valores.push({
      ibge: m.codigoIbge, municipio: m.nome, uf: m.uf,
      indicadorId: r.indicadorId, definicao: r.definicao, unidade: r.unidade,
      periodo: String(r.ano), valor: r.valor, fonte: r.fonte,
    });
  }
  if (valores.length < 2) {
    return {
      status: "lacuna",
      dados: null,
      lacunas: [{
        status: "sem-dado",
        motivo:
          `Sem registro oficial comparável de "${consulta.indicadorId}" em ${consulta.ano} para pelo menos duas das cidades pedidas` +
          (semRegistro.length ? ` (sem registro: ${semRegistro.map((m) => `${m.nome}/${m.uf}`).join(", ")})` : "") +
          ". Cidade sem dado não entra com zero; comparação não calculada.",
      }],
    };
  }
  const resultado = compararCidades(valores);
  const lacunas: { status: "sem-dado" | "nao-calculado"; motivo: string }[] = semRegistro.map((m) => ({
    status: "sem-dado" as const,
    motivo: `${m.nome}/${m.uf} sem registro oficial de "${consulta.indicadorId}" em ${consulta.ano}: fora da tabela (lacuna, não zero).`,
  }));
  if (resultado.status === "recusada") {
    lacunas.push({ status: "nao-calculado", motivo: `Comparação recusada: ${resultado.motivos.join("; ")}.` });
  }
  return {
    status: resultado.status === "comparavel" && !semRegistro.length ? "ok" : "parcial",
    dados: {
      indicadorId: consulta.indicadorId,
      ano: consulta.ano,
      resultado,
      semRegistro,
      aviso: "Mesma régua e mesmo ano, lado a lado com a fonte de cada cidade. Não há vencedora: valor maior ou menor não significa, por si só, melhor ou pior gestão.",
    },
    lacunas,
  };
}
