/**
 * Item 12 — Saúde da cidade em indicadores oficiais (DATASUS/Ministério da Saúde).
 * Catálogo define unidade/definição/faixa; nenhum VALOR é semeado aqui.
 * Valor só entra importado com ano+unidade+definição+fonte oficial idênticos
 * ao catálogo; ausente/inválido vira lacuna nomeada — ausente ≠ zero.
 * Comparação entre cidades: compararIndicadoresCidade (mesmo indicador, ano,
 * unidade e definição) em ./fonte. Sem ranking/nota de cidade.
 * ATENÇÃO pós-deploy: conferir cada definição contra o dicionário oficial da
 * base efetivamente carregada (SIM/SINASC, e-Gestor APS, CNES) antes de
 * publicar; divergência de definição é recusada pelo validador, não ajustada.
 */
import {
  anoValido, lacunaSemDado, problemasDoIndicador, problemasDoMunicipio,
  type DefinicaoCatalogo, type IndicadorOficial, type Lacuna, type MunicipioRef,
} from "./fonte";

export const CATALOGO_SAUDE_CIDADE: DefinicaoCatalogo[] = [
  {
    id: "cobertura-aps", nome: "Cobertura da Atenção Primária à Saúde", orgao: "Ministério da Saúde/DATASUS",
    unidade: "% da população",
    definicao: "População estimada coberta por equipes de Atenção Primária (Saúde da Família e equivalentes) sobre a população do município no ano, conforme a metodologia oficial vigente no ano de referência.",
    faixa: [0, 100],
  },
  {
    id: "mortalidade-infantil", nome: "Mortalidade infantil", orgao: "Ministério da Saúde/DATASUS (SIM/SINASC)",
    unidade: "óbitos por mil nascidos vivos",
    definicao: "Óbitos de menores de 1 ano de residentes no município por mil nascidos vivos de residentes, no ano (SIM/SINASC).",
    faixa: [0, 1000], menorMelhor: true,
  },
  {
    id: "leitos-sus-por-mil", nome: "Leitos SUS por mil habitantes", orgao: "Ministério da Saúde/DATASUS (CNES)",
    unidade: "leitos por mil habitantes",
    definicao: "Leitos hospitalares SUS cadastrados no CNES no município por mil habitantes no ano; cadastro não prova leito disponível/ocupável no dia da consulta.",
    faixa: [0, 100],
  },
  {
    id: "cobertura-vacinal-infantil", nome: "Cobertura vacinal infantil (esquema básico)", orgao: "Ministério da Saúde/DATASUS (SI-PNI)",
    unidade: "% do público-alvo",
    definicao: "Doses aplicadas do esquema básico infantil sobre o público-alvo estimado do município no ano, conforme o imunobiológico e a metodologia declarados pela fonte.",
    faixa: [0, 200],
  },
];

export interface IndicadorSaudeCidade extends IndicadorOficial {
  catalogoId: string;
  lacuna: Lacuna | null;
  /** Leitura orientativa do catálogo; não é nota nem ranking. */
  menorMelhor: boolean;
}

export interface SaudeCidade {
  status: "ok" | "parcial" | "lacuna";
  municipio: MunicipioRef;
  ano: number;
  indicadores: IndicadorSaudeCidade[];
  /** Valores recebidos e recusados (sem ano/definição/fonte etc.), com motivos. */
  recusados: { indicadorId: string; motivos: string[] }[];
  lacunas: Lacuna[];
  nota: string;
}

export function montarSaudeCidade(
  valores: IndicadorOficial[],
  consulta: { municipio: MunicipioRef; ano: number },
): SaudeCidade {
  const problemas = [...problemasDoMunicipio(consulta.municipio),
    ...(anoValido(consulta.ano) ? [] : ["ano da consulta inválido"])];
  if (problemas.length) throw new Error(`Saúde da cidade recusada: ${problemas.join("; ")}.`);

  const recusados: SaudeCidade["recusados"] = [];
  const validos = new Map<string, IndicadorOficial>();
  for (const v of valores ?? []) {
    const catalogo = CATALOGO_SAUDE_CIDADE.find((c) => c.id === v.indicadorId);
    if (!catalogo) {
      recusados.push({ indicadorId: v.indicadorId ?? "(sem id)",
        motivos: ["indicador fora do catálogo de saúde da cidade — entra só com definição/unidade próprias revisadas"] });
      continue;
    }
    if (v.municipio?.codigoIbge !== consulta.municipio.codigoIbge || v.ano !== consulta.ano) {
      recusados.push({ indicadorId: v.indicadorId,
        motivos: [`valor de outro município/ano (${v.municipio?.codigoIbge ?? "?"}/${v.ano ?? "sem ano"}) não entra na consulta ${consulta.municipio.codigoIbge}/${consulta.ano}`] });
      continue;
    }
    const motivos = problemasDoIndicador(v, catalogo);
    if (motivos.length) { recusados.push({ indicadorId: v.indicadorId, motivos }); continue; }
    if (validos.has(v.indicadorId)) {
      recusados.push({ indicadorId: v.indicadorId, motivos: ["valor duplicado para o mesmo indicador/município/ano — mantido o primeiro, duplicata recusada"] });
      continue;
    }
    validos.set(v.indicadorId, v);
  }

  const indicadores: IndicadorSaudeCidade[] = CATALOGO_SAUDE_CIDADE.map((c) => {
    const v = validos.get(c.id);
    if (v) return { ...v, catalogoId: c.id, lacuna: null, menorMelhor: !!c.menorMelhor };
    return {
      indicadorId: c.id, catalogoId: c.id, nome: c.nome, municipio: consulta.municipio,
      ano: consulta.ano, valor: null, unidade: c.unidade, definicao: c.definicao, fonte: null,
      menorMelhor: !!c.menorMelhor,
      lacuna: lacunaSemDado(
        `Sem dado oficial importado de "${c.nome}" para ${consulta.municipio.nome}/${consulta.municipio.uf} em ${consulta.ano} — lacuna de coleta, não é zero.`),
    };
  });
  const lacunas = indicadores.flatMap((i) => (i.lacuna ? [i.lacuna] : []));
  return {
    status: lacunas.length === 0 ? "ok" : validos.size ? "parcial" : "lacuna",
    municipio: consulta.municipio, ano: consulta.ano, indicadores, recusados, lacunas,
    nota: "Cada indicador carrega ano, unidade, definição e fonte oficial. Ausência é lacuna, nunca zero. Comparação entre cidades só no mesmo indicador, ano, unidade e definição.",
  };
}
