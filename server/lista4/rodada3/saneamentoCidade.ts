/**
 * Item 15 — Saneamento e água: cobertura oficial de água/esgoto por município
 * (SNIS/Ministério das Cidades), com ano, fonte e definição do que conta como
 * atendido. Município sem dado tem lacuna NOMEADA (nome/UF/IBGE/ano) — nunca
 * 0%, nunca média estadual disfarçada de municipal.
 * ATENÇÃO pós-deploy: conferir as definições contra o glossário oficial do
 * SNIS/SINISA do ano carregado; divergência é recusada, não ajustada em silêncio.
 */
import {
  anoValido, lacunaSemDado, problemasDoIndicador, problemasDoMunicipio,
  type DefinicaoCatalogo, type IndicadorOficial, type Lacuna, type MunicipioRef,
} from "./fonte";

export interface DefinicaoSaneamento extends DefinicaoCatalogo {
  /** O que conta como "atendido" neste indicador — exibido ao cidadão. */
  oQueContaComoAtendido: string;
}

export const CATALOGO_SANEAMENTO_CIDADE: DefinicaoSaneamento[] = [
  {
    id: "cobertura-agua", nome: "Cobertura de abastecimento de água", orgao: "SNIS/Ministério das Cidades",
    unidade: "% da população",
    definicao: "População atendida com abastecimento de água sobre a população total do município no ano, conforme o indicador oficial de cobertura do SNIS/SINISA.",
    oQueContaComoAtendido:
      "Conta como atendida a população residente em domicílios ligados à rede pública de abastecimento de água do prestador que declarou ao SNIS/SINISA; poço, cisterna ou fonte alternativa não contam como rede.",
    faixa: [0, 100],
  },
  {
    id: "cobertura-esgoto-coleta", nome: "Cobertura de coleta de esgoto", orgao: "SNIS/Ministério das Cidades",
    unidade: "% da população",
    definicao: "População atendida com coleta de esgoto sobre a população total do município no ano, conforme o indicador oficial de cobertura do SNIS/SINISA.",
    oQueContaComoAtendido:
      "Conta como atendida a população residente em domicílios ligados à rede coletora de esgoto do prestador que declarou ao SNIS/SINISA; fossa séptica/rudimentar não conta como coleta em rede.",
    faixa: [0, 100],
  },
  {
    id: "esgoto-tratado", nome: "Esgoto coletado que é tratado", orgao: "SNIS/Ministério das Cidades",
    unidade: "% do esgoto coletado",
    definicao: "Volume de esgoto tratado sobre o volume de esgoto coletado no município no ano, conforme o indicador oficial do SNIS/SINISA.",
    oQueContaComoAtendido:
      "Conta como tratado o volume que passou por estação de tratamento do prestador declarante; esgoto coletado e lançado sem tratamento não conta, e esgoto não coletado está fora deste percentual.",
    faixa: [0, 100],
  },
];

export interface IndicadorSaneamentoCidade extends IndicadorOficial {
  catalogoId: string;
  oQueContaComoAtendido: string;
  lacuna: Lacuna | null;
}

export interface SaneamentoCidade {
  status: "ok" | "parcial" | "lacuna";
  municipio: MunicipioRef;
  ano: number;
  indicadores: IndicadorSaneamentoCidade[];
  recusados: { indicadorId: string; motivos: string[] }[];
  lacunas: Lacuna[];
  nota: string;
}

export function montarSaneamentoCidade(
  valores: IndicadorOficial[],
  consulta: { municipio: MunicipioRef; ano: number },
): SaneamentoCidade {
  const problemas = [...problemasDoMunicipio(consulta.municipio),
    ...(anoValido(consulta.ano) ? [] : ["ano da consulta inválido"])];
  if (problemas.length) throw new Error(`Saneamento da cidade recusado: ${problemas.join("; ")}.`);

  const recusados: SaneamentoCidade["recusados"] = [];
  const validos = new Map<string, IndicadorOficial>();
  for (const v of valores ?? []) {
    const catalogo = CATALOGO_SANEAMENTO_CIDADE.find((c) => c.id === v.indicadorId);
    if (!catalogo) {
      recusados.push({ indicadorId: v.indicadorId ?? "(sem id)",
        motivos: ["indicador fora do catálogo de saneamento — entra só com definição do que conta como atendido, revisada"] });
      continue;
    }
    if (v.municipio?.codigoIbge !== consulta.municipio.codigoIbge || v.ano !== consulta.ano) {
      recusados.push({ indicadorId: v.indicadorId,
        motivos: [`valor de outro município/ano não entra na consulta ${consulta.municipio.codigoIbge}/${consulta.ano}; média de outro recorte não substitui o município`] });
      continue;
    }
    const motivos = problemasDoIndicador(v, catalogo);
    if (motivos.length) { recusados.push({ indicadorId: v.indicadorId, motivos }); continue; }
    if (validos.has(v.indicadorId)) {
      recusados.push({ indicadorId: v.indicadorId, motivos: ["valor duplicado para o mesmo indicador/município/ano — mantido o primeiro"] });
      continue;
    }
    validos.set(v.indicadorId, v);
  }

  const { nome, uf, codigoIbge } = consulta.municipio;
  const indicadores: IndicadorSaneamentoCidade[] = CATALOGO_SANEAMENTO_CIDADE.map((c) => {
    const v = validos.get(c.id);
    if (v) return { ...v, catalogoId: c.id, oQueContaComoAtendido: c.oQueContaComoAtendido, lacuna: null };
    return {
      indicadorId: c.id, catalogoId: c.id, nome: c.nome, municipio: consulta.municipio,
      ano: consulta.ano, valor: null, unidade: c.unidade, definicao: c.definicao, fonte: null,
      oQueContaComoAtendido: c.oQueContaComoAtendido,
      lacuna: lacunaSemDado(
        `Sem dado oficial de "${c.nome}" para ${nome}/${uf} (IBGE ${codigoIbge}) em ${consulta.ano} — lacuna nomeada deste município, não é 0% nem média estadual.`),
    };
  });
  const lacunas = indicadores.flatMap((i) => (i.lacuna ? [i.lacuna] : []));
  return {
    status: lacunas.length === 0 ? "ok" : validos.size ? "parcial" : "lacuna",
    municipio: consulta.municipio, ano: consulta.ano, indicadores, recusados, lacunas,
    nota: "Cobertura é percentual oficial do SNIS/SINISA com ano e definição do que conta como atendido; município sem declaração/dado fica em lacuna nomeada. Comparação só no mesmo indicador, ano, unidade e definição.",
  };
}
