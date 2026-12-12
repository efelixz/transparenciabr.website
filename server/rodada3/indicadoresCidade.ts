/**
 * Item 14 — Saúde/educação/segurança por cidade: indicadores oficiais com
 * ano, fonte e unidade; comparação entre cidades só do MESMO indicador,
 * MESMO ano, MESMA unidade e MESMA definição.
 *
 * Fontes por área: saúde DataSUS/MS, educação INEP, segurança MJ/SINESP,
 * contexto IBGE. O catálogo abaixo define indicadores (unidade/definição) —
 * nenhum VALOR é semeado; valor só entra importado com fonte oficial.
 *
 * Guardas de código:
 * - indicador fora do catálogo só entra com unidade+definição próprias;
 *   indicador do catálogo com unidade divergente é rejeitado;
 * - comparar() recusa ano/indicador/unidade/definição diferentes e diz por
 *   quê; ranking() recusa conjunto misto em vez de ordenar maçã com laranja;
 * - código IBGE de 7 dígitos obrigatório (casamento com o radar local).
 */
import type { RequestHandler } from "express";
import { parseNumeroBr, problemasDaFonte, textoLimpo, type FonteOficial } from "./fonte";

export type AreaIndicador = "saude" | "educacao" | "seguranca";
export type OrgaoIndicador = "DataSUS" | "INEP" | "MJ" | "IBGE";

export type DefinicaoIndicador = {
  id: string;
  nome: string;
  area: AreaIndicador;
  orgao: OrgaoIndicador;
  unidade: string;
  definicao: string;
  /** true quando menor é melhor (mortalidade, homicídios) — só p/ leitura, não p/ nota. */
  menorMelhor: boolean;
};

export const CATALOGO_INDICADORES: DefinicaoIndicador[] = [
  {
    id: "mortalidade-infantil",
    nome: "Mortalidade infantil",
    area: "saude",
    orgao: "DataSUS",
    unidade: "óbitos por mil nascidos vivos",
    definicao: "Óbitos de menores de 1 ano por mil nascidos vivos no município e ano (SIM/SINASC).",
    menorMelhor: true,
  },
  {
    id: "cobertura-esf",
    nome: "Cobertura da Estratégia Saúde da Família",
    area: "saude",
    orgao: "DataSUS",
    unidade: "% da população",
    definicao: "População coberta por equipes de Saúde da Família sobre a população do município no ano.",
    menorMelhor: false,
  },
  {
    id: "ideb-anos-iniciais",
    nome: "IDEB — anos iniciais do ensino fundamental (rede municipal)",
    area: "educacao",
    orgao: "INEP",
    unidade: "índice de 0 a 10",
    definicao: "IDEB dos anos iniciais da rede municipal; publicado a cada dois anos pelo INEP.",
    menorMelhor: false,
  },
  {
    id: "ideb-anos-finais",
    nome: "IDEB — anos finais do ensino fundamental (rede municipal)",
    area: "educacao",
    orgao: "INEP",
    unidade: "índice de 0 a 10",
    definicao: "IDEB dos anos finais da rede municipal; publicado a cada dois anos pelo INEP.",
    menorMelhor: false,
  },
  {
    id: "homicidios-100mil",
    nome: "Homicídios",
    area: "seguranca",
    orgao: "MJ",
    unidade: "por 100 mil habitantes",
    definicao: "Mortes violentas intencionais por 100 mil habitantes no município e ano, conforme a base oficial usada.",
    menorMelhor: true,
  },
];

export type IndicadorCidade = {
  codigoIbge: string;
  municipioNome: string;
  uf: string;
  area: AreaIndicador;
  indicadorId: string;
  indicadorNome: string;
  ano: number;
  valor: number;
  unidade: string;
  definicao: string;
  orgao: OrgaoIndicador;
  fonte: FonteOficial;
};

export function validarIndicador(i: IndicadorCidade): string[] {
  const p = problemasDaFonte(i.fonte);
  if (!/^\d{7}$/.test(i.codigoIbge ?? "")) p.push("código IBGE deve ter 7 dígitos");
  if (!i.municipioNome?.trim() || !/^[A-Z]{2}$/.test(i.uf ?? "")) p.push("indicador sem município/UF válidos");
  if (!Number.isInteger(i.ano) || i.ano < 2000 || i.ano > 2100) p.push("ano do indicador inválido");
  if (!Number.isFinite(i.valor)) p.push("valor do indicador inválido");
  if (!i.unidade?.trim() || !i.definicao?.trim()) p.push("indicador sem unidade/definição");
  const catalogo = CATALOGO_INDICADORES.find((c) => c.id === i.indicadorId);
  if (catalogo) {
    if (i.unidade !== catalogo.unidade) p.push(`unidade divergente do catálogo para ${i.indicadorId}`);
    if (i.area !== catalogo.area) p.push(`área divergente do catálogo para ${i.indicadorId}`);
    if (i.orgao !== catalogo.orgao) p.push(`órgão divergente do catálogo para ${i.indicadorId}`);
  }
  return p;
}

export type Comparacao =
  | {
      comparavel: true;
      indicadorId: string;
      ano: number;
      unidade: string;
      a: { municipioNome: string; uf: string; valor: number };
      b: { municipioNome: string; uf: string; valor: number };
      diferenca: number;
      /** null quando a base (b) é zero — percentual não é inventado. */
      diferencaPercentualSobreB: number | null;
    }
  | { comparavel: false; motivos: string[] };

/** Comparação só mesmo indicador + mesmo ano + mesma unidade + mesma definição. */
export function compararIndicadores(a: IndicadorCidade, b: IndicadorCidade): Comparacao {
  const motivos: string[] = [];
  if (a.indicadorId !== b.indicadorId) motivos.push(`indicadores diferentes (${a.indicadorId} × ${b.indicadorId})`);
  if (a.ano !== b.ano) motivos.push(`anos diferentes (${a.ano} × ${b.ano}) — comparação entre cidades exige o mesmo ano`);
  if (a.unidade !== b.unidade) motivos.push(`unidades diferentes (${a.unidade} × ${b.unidade})`);
  if (a.definicao !== b.definicao) motivos.push("definições diferentes do indicador");
  if (validarIndicador(a).length > 0 || validarIndicador(b).length > 0) {
    motivos.push("um dos indicadores não passou na validação de fonte/unidade");
  }
  if (motivos.length > 0) return { comparavel: false, motivos };
  return {
    comparavel: true,
    indicadorId: a.indicadorId,
    ano: a.ano,
    unidade: a.unidade,
    a: { municipioNome: a.municipioNome, uf: a.uf, valor: a.valor },
    b: { municipioNome: b.municipioNome, uf: b.uf, valor: b.valor },
    diferenca: a.valor - b.valor,
    diferencaPercentualSobreB: b.valor !== 0 ? ((a.valor - b.valor) / Math.abs(b.valor)) * 100 : null,
  };
}

/** Ranking só de conjunto comparável; misto é recusado com motivos. */
export function rankingIndicador(
  indicadores: IndicadorCidade[],
): { ok: true; ordenados: IndicadorCidade[] } | { ok: false; motivos: string[] } {
  if (indicadores.length === 0) return { ok: false, motivos: ["sem indicadores para ordenar"] };
  const [primeiro, ...resto] = indicadores;
  for (const outro of resto) {
    const c = compararIndicadores(primeiro, outro);
    if (!c.comparavel) return { ok: false, motivos: c.motivos };
  }
  const definicao = CATALOGO_INDICADORES.find((c) => c.id === primeiro.indicadorId);
  const ordenados = [...indicadores].sort((x, y) =>
    definicao?.menorMelhor ? x.valor - y.valor : y.valor - x.valor,
  );
  return { ok: true, ordenados };
}

/** Parser CSV ";" de exportação oficial já coletada (uma fonte por arquivo). */
export function parseIndicadoresCsv(
  csv: string,
  fonte: FonteOficial,
): { indicadores: IndicadorCidade[]; rejeitados: number } {
  const linhas = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (linhas.length < 2) return { indicadores: [], rejeitados: 0 };
  const cab = linhas[0].split(";").map((h) =>
    h.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(),
  );
  const idx = (nome: string) => cab.indexOf(nome);
  const indicadores: IndicadorCidade[] = [];
  let rejeitados = 0;
  for (const linha of linhas.slice(1)) {
    const c = linha.split(";");
    const pegar = (nome: string) => (idx(nome) >= 0 ? (c[idx(nome)] ?? "").trim() : "");
    const indicadorId = pegar("indicador");
    const catalogo = CATALOGO_INDICADORES.find((d) => d.id === indicadorId);
    const indicador: IndicadorCidade = {
      codigoIbge: pegar("codigo ibge") || pegar("ibge"),
      municipioNome: textoLimpo(pegar("municipio")) ?? "",
      uf: pegar("uf").toUpperCase(),
      area: (catalogo?.area ?? (pegar("area") as AreaIndicador)) as AreaIndicador,
      indicadorId,
      indicadorNome: catalogo?.nome ?? textoLimpo(pegar("indicador nome")) ?? indicadorId,
      ano: Number(pegar("ano")),
      valor: parseNumeroBr(pegar("valor")) ?? Number.NaN,
      unidade: catalogo?.unidade ?? pegar("unidade"),
      definicao: catalogo?.definicao ?? pegar("definicao"),
      orgao: (catalogo?.orgao ?? pegar("orgao")) as OrgaoIndicador,
      fonte,
    };
    if (validarIndicador(indicador).length === 0) indicadores.push(indicador);
    else rejeitados += 1;
  }
  return { indicadores, rejeitados };
}

export function montarIndicadoresCidade(
  indicadores: IndicadorCidade[],
  filtro: { codigoIbge?: string; ano?: number } = {},
) {
  const validos = indicadores.filter((i) => validarIndicador(i).length === 0);
  const filtrados = validos.filter(
    (i) =>
      (!filtro.codigoIbge || i.codigoIbge === filtro.codigoIbge) &&
      (filtro.ano === undefined || i.ano === filtro.ano),
  );
  const porArea: Record<AreaIndicador, IndicadorCidade[]> = { saude: [], educacao: [], seguranca: [] };
  for (const i of filtrados) porArea[i.area].push(i);
  return {
    porArea,
    catalogo: CATALOGO_INDICADORES,
    descartadosInvalidos: indicadores.length - validos.length,
    nota: "Cada indicador carrega ano, unidade, definição e fonte oficial. Comparação entre cidades só é feita no mesmo indicador e mesmo ano.",
  };
}

export function createIndicadoresCidadeHandler(
  carregar: () => IndicadorCidade[] | Promise<IndicadorCidade[]>,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const ano = req.query.ano ? Number(req.query.ano) : undefined;
      res.json(
        montarIndicadoresCidade(await carregar(), {
          codigoIbge: typeof req.query.ibge === "string" ? req.query.ibge : undefined,
          ano: Number.isInteger(ano) ? ano : undefined,
        }),
      );
    } catch (error) {
      next(error);
    }
  };
}
