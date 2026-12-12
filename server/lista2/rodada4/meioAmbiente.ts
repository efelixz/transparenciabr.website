/**
 * Lista 2, item 16 — Meio ambiente da região (município/UF).
 *
 * Indicadores de fontes oficiais (INPE, IBAMA, MMA/órgãos estaduais via
 * fonte oficial declarada na coleta). O catálogo define indicador, unidade,
 * definição e LIMITAÇÃO — nenhum VALOR é semeado aqui. Valor só entra por
 * parser/loader com fonte oficial (nome + URL https .gov.br + data de
 * coleta, reutilizando server/rodada3/fonte.ts).
 *
 * Guardas de código:
 * - indicador fora do catálogo é rejeitado (nada de indicador inventado);
 * - unidade/órgão divergentes do catálogo são rejeitados;
 * - período obrigatório (início ≤ fim): desmatamento de um ano nunca é
 *   somado/comparado com queimadas de um mês como se fosse a mesma coisa;
 * - agregação só soma registros do MESMO indicador, MESMA unidade e MESMO
 *   período; conjunto misto é recusado com motivos, nunca somado;
 * - indicador do catálogo sem registro vira lacuna explícita, nunca zero.
 *   Zero só aparece quando a fonte respondeu e o valor coletado é 0.
 */
import type { RequestHandler } from "express";
import {
  dataIsoValida,
  parseNumeroBr,
  problemasDaFonte,
  textoLimpo,
  type FonteOficial,
  type Lacuna,
} from "../../rodada3/fonte";

export type OrgaoAmbiental = "INPE" | "IBAMA" | "MMA";

export type DefinicaoAmbiental = {
  id: string;
  nome: string;
  orgao: OrgaoAmbiental;
  unidade: string;
  definicao: string;
  /** Limitação que acompanha o indicador em toda exibição. */
  limitacao: string;
  /** Como o valor municipal/estadual é obtido na fonte (sem prometer cobertura). */
  agregacao: string;
};

export const CATALOGO_AMBIENTAL: DefinicaoAmbiental[] = [
  {
    id: "desmatamento-prodes",
    nome: "Desmatamento (corte raso, PRODES/INPE)",
    orgao: "INPE",
    unidade: "km² no período",
    definicao:
      "Área de corte raso detectada pelo monitoramento por satélite do INPE (PRODES) no recorte territorial e período informados.",
    limitacao:
      "PRODES mede corte raso em floresta no bioma monitorado; degradação, corte seletivo e áreas fora do bioma coberto não entram. O ano PRODES não é o ano civil comum — o período exato vem da fonte.",
    agregacao: "Soma das áreas dos polígonos atribuídos ao município/UF na coleta oficial.",
  },
  {
    id: "alertas-deter",
    nome: "Alertas de desmatamento (DETER/INPE)",
    orgao: "INPE",
    unidade: "km² em alertas no período",
    definicao:
      "Área dos alertas de alteração de cobertura emitidos pelo DETER/INPE no recorte e período informados.",
    limitacao:
      "Alerta DETER é sinal rápido para fiscalização, não é a taxa oficial de desmatamento; pode incluir áreas depois descartadas na validação. Não somar com PRODES.",
    agregacao: "Soma das áreas dos alertas atribuídos ao município/UF na coleta oficial.",
  },
  {
    id: "focos-queimadas",
    nome: "Focos de queimadas (INPE)",
    orgao: "INPE",
    unidade: "focos detectados no período",
    definicao:
      "Número de focos de calor detectados por satélite e atribuídos ao município/UF no período informado (Programa Queimadas/INPE).",
    limitacao:
      "Foco detectado não é área queimada nem prova de incêndio criminoso: depende de satélite, horário da passagem, nuvem e tamanho/intensidade do fogo. Um mesmo incêndio pode gerar vários focos.",
    agregacao: "Contagem dos focos atribuídos ao município/UF na coleta oficial.",
  },
  {
    id: "qualidade-ar-iqar",
    nome: "Qualidade do ar (índice da rede oficial de monitoramento)",
    orgao: "MMA",
    unidade: "índice (escala da rede que mediu)",
    definicao:
      "Índice de qualidade do ar publicado pela rede oficial de monitoramento que cobre o local, na data/período informados.",
    limitacao:
      "Não há rede nacional uniforme: a cobertura é de órgãos estaduais/municipais, com estações e poluentes diferentes por cidade. Sem estação oficial no município, é lacuna — nunca estimativa a partir de cidade vizinha.",
    agregacao: "Valor da estação/rede oficial declarada na fonte; não é média inventada entre estações.",
  },
  {
    id: "autos-infracao-ibama",
    nome: "Autos de infração ambiental (IBAMA)",
    orgao: "IBAMA",
    unidade: "autos lavrados no período",
    definicao:
      "Número de autos de infração lavrados pelo IBAMA com local da infração no município/UF, no período informado.",
    limitacao:
      "Auto lavrado é autuação, não condenação: pode ser anulado, reduzido ou prescrito em processo administrativo/judicial. Contagem de autos não mede sozinha a gravidade do dano nem o valor efetivamente pago.",
    agregacao: "Contagem dos autos atribuídos ao município/UF na coleta oficial (dados abertos do IBAMA).",
  },
  {
    id: "multas-ibama-valor",
    nome: "Valor das multas aplicadas (IBAMA)",
    orgao: "IBAMA",
    unidade: "R$ aplicados no período",
    definicao:
      "Soma dos valores das multas aplicadas pelo IBAMA com local da infração no município/UF, no período informado.",
    limitacao:
      "Valor aplicado não é valor arrecadado: há desconto, parcelamento, recurso e anulação. Não somar com outras categorias de gasto/receita.",
    agregacao: "Soma dos valores dos autos atribuídos ao município/UF na coleta oficial.",
  },
];

export type RegistroAmbiental = {
  indicadorId: string;
  /** Código IBGE de 7 dígitos quando o recorte é municipal; ausente = recorte UF. */
  codigoIbge?: string;
  municipioNome?: string;
  uf: string;
  /** Período do fato na fonte (ISO yyyy-mm-dd), nunca a data da coleta. */
  periodoInicio: string;
  periodoFim: string;
  valor: number;
  unidade: string;
  orgao: OrgaoAmbiental;
  fonte: FonteOficial;
};

export function definicaoAmbiental(id: string): DefinicaoAmbiental | undefined {
  return CATALOGO_AMBIENTAL.find((d) => d.id === id);
}

export function validarRegistroAmbiental(r: RegistroAmbiental): string[] {
  const p = problemasDaFonte(r.fonte);
  const catalogo = definicaoAmbiental(r.indicadorId);
  if (!catalogo) {
    p.push(`indicador fora do catálogo ambiental: ${r.indicadorId || "(vazio)"}`);
  } else {
    if (r.unidade !== catalogo.unidade) p.push(`unidade divergente do catálogo para ${r.indicadorId}`);
    if (r.orgao !== catalogo.orgao) p.push(`órgão divergente do catálogo para ${r.indicadorId}`);
  }
  if (!/^[A-Z]{2}$/.test(r.uf ?? "")) p.push("UF inválida");
  if (r.codigoIbge !== undefined && !/^\d{7}$/.test(r.codigoIbge)) {
    p.push("código IBGE deve ter 7 dígitos");
  }
  if (r.codigoIbge !== undefined && !r.municipioNome?.trim()) {
    p.push("registro municipal sem nome do município");
  }
  if (!dataIsoValida(r.periodoInicio) || !dataIsoValida(r.periodoFim)) {
    p.push("período do fato inválido (ISO yyyy-mm-dd obrigatório)");
  } else if (r.periodoInicio > r.periodoFim) {
    p.push("período do fato com início depois do fim");
  }
  if (!Number.isFinite(r.valor) || r.valor < 0) p.push("valor ambiental inválido (negativo ou não numérico)");
  return p;
}

export type AgregadoAmbiental =
  | {
      ok: true;
      indicadorId: string;
      nome: string;
      unidade: string;
      definicao: string;
      limitacao: string;
      periodoInicio: string;
      periodoFim: string;
      /** Soma dos registros do mesmo indicador/unidade/período. */
      valorTotal: number;
      registrosSomados: number;
      fontes: FonteOficial[];
    }
  | { ok: false; motivos: string[] };

/**
 * Agrega (soma) só conjunto homogêneo: mesmo indicador, mesma unidade,
 * mesmo período. Misturar PRODES com DETER, ou períodos diferentes, é
 * recusado — o chamador exibe os motivos em vez de um número errado.
 */
export function agregarAmbiental(registros: RegistroAmbiental[]): AgregadoAmbiental {
  if (registros.length === 0) return { ok: false, motivos: ["sem registros para agregar"] };
  const motivos: string[] = [];
  const [primeiro, ...resto] = registros;
  for (const r of registros) {
    const problemas = validarRegistroAmbiental(r);
    if (problemas.length > 0) motivos.push(...problemas);
  }
  for (const outro of resto) {
    if (outro.indicadorId !== primeiro.indicadorId) {
      motivos.push(`indicadores diferentes não se somam (${primeiro.indicadorId} × ${outro.indicadorId})`);
    }
    if (outro.unidade !== primeiro.unidade) motivos.push("unidades diferentes não se somam");
    if (outro.periodoInicio !== primeiro.periodoInicio || outro.periodoFim !== primeiro.periodoFim) {
      motivos.push("períodos diferentes não se somam");
    }
  }
  if (motivos.length > 0) return { ok: false, motivos: [...new Set(motivos)] };
  const catalogo = definicaoAmbiental(primeiro.indicadorId)!;
  const fontesPorUrl = new Map<string, FonteOficial>();
  for (const r of registros) fontesPorUrl.set(r.fonte.url, r.fonte);
  return {
    ok: true,
    indicadorId: catalogo.id,
    nome: catalogo.nome,
    unidade: catalogo.unidade,
    definicao: catalogo.definicao,
    limitacao: catalogo.limitacao,
    periodoInicio: primeiro.periodoInicio,
    periodoFim: primeiro.periodoFim,
    valorTotal: registros.reduce((soma, r) => soma + r.valor, 0),
    registrosSomados: registros.length,
    fontes: [...fontesPorUrl.values()],
  };
}

function normalizarCabecalho(h: string): string {
  return h.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Parser CSV (";" ou ",") de exportação oficial já coletada — uma fonte por
 * arquivo, declarada pelo loader. Colunas esperadas (cabeçalho sem acento):
 * indicador; ibge (opcional); municipio (opcional); uf; periodo_inicio;
 * periodo_fim; valor. Unidade/órgão vêm do catálogo, nunca do arquivo.
 * Linha inválida é contada como rejeitada, nunca corrigida por chute.
 */
export function parseAmbientalCsv(
  csv: string,
  fonte: FonteOficial,
): { registros: RegistroAmbiental[]; rejeitados: number } {
  const linhas = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (linhas.length < 2) return { registros: [], rejeitados: 0 };
  const separador = linhas[0].includes(";") ? ";" : ",";
  const cab = linhas[0].split(separador).map(normalizarCabecalho);
  const idx = (nome: string) => cab.indexOf(nome);
  const registros: RegistroAmbiental[] = [];
  let rejeitados = 0;
  for (const linha of linhas.slice(1)) {
    const c = linha.split(separador);
    const pegar = (nome: string) => (idx(nome) >= 0 ? (c[idx(nome)] ?? "").trim() : "");
    const indicadorId = pegar("indicador");
    const catalogo = definicaoAmbiental(indicadorId);
    const ibge = pegar("ibge") || pegar("codigo ibge");
    const registro: RegistroAmbiental = {
      indicadorId,
      ...(ibge ? { codigoIbge: ibge } : {}),
      ...(pegar("municipio") ? { municipioNome: textoLimpo(pegar("municipio")) ?? "" } : {}),
      uf: pegar("uf").toUpperCase(),
      periodoInicio: pegar("periodo_inicio") || pegar("periodo inicio"),
      periodoFim: pegar("periodo_fim") || pegar("periodo fim"),
      valor: parseNumeroBr(pegar("valor")) ?? Number.NaN,
      unidade: catalogo?.unidade ?? "",
      orgao: (catalogo?.orgao ?? "") as OrgaoAmbiental,
      fonte,
    };
    if (validarRegistroAmbiental(registro).length === 0) registros.push(registro);
    else rejeitados += 1;
  }
  return { registros, rejeitados };
}

export type MeioAmbienteRegiao = {
  recorte: { codigoIbge?: string; uf?: string };
  /** Um agregado por indicador+período presente nos dados coletados. */
  indicadores: Extract<AgregadoAmbiental, { ok: true }>[];
  /** Indicadores do catálogo sem nenhum registro coletado neste recorte. */
  lacunas: Array<{ indicadorId: string; nome: string; lacuna: Lacuna }>;
  descartadosInvalidos: number;
  nota: string;
};

export function montarMeioAmbiente(
  registros: RegistroAmbiental[],
  filtro: { codigoIbge?: string; uf?: string } = {},
): MeioAmbienteRegiao {
  const validos = registros.filter((r) => validarRegistroAmbiental(r).length === 0);
  const filtrados = validos.filter(
    (r) =>
      (!filtro.codigoIbge || r.codigoIbge === filtro.codigoIbge) &&
      (!filtro.uf || r.uf === filtro.uf.toUpperCase()),
  );
  const grupos = new Map<string, RegistroAmbiental[]>();
  for (const r of filtrados) {
    const chave = `${r.indicadorId}|${r.periodoInicio}|${r.periodoFim}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), r]);
  }
  const indicadores = [...grupos.values()]
    .map(agregarAmbiental)
    .filter((a): a is Extract<AgregadoAmbiental, { ok: true }> => a.ok)
    .sort((a, b) => a.indicadorId.localeCompare(b.indicadorId) || a.periodoInicio.localeCompare(b.periodoInicio));
  const presentes = new Set(indicadores.map((i) => i.indicadorId));
  const lacunas = CATALOGO_AMBIENTAL.filter((d) => !presentes.has(d.id)).map((d) => ({
    indicadorId: d.id,
    nome: d.nome,
    lacuna: {
      status: "sem-dado" as const,
      motivo: `Nenhum dado oficial de ${d.nome} foi coletado para este recorte ainda. Ausência de coleta não é zero.`,
    },
  }));
  return {
    recorte: filtro,
    indicadores,
    lacunas,
    descartadosInvalidos: registros.length - validos.length,
    nota: "Cada indicador mostra período do fato, unidade, definição, limitação e fonte oficial com data de coleta. Indicadores diferentes não são somados entre si.",
  };
}

export function createMeioAmbienteHandler(
  carregar: () => RegistroAmbiental[] | Promise<RegistroAmbiental[]>,
): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(
        montarMeioAmbiente(await carregar(), {
          codigoIbge: typeof req.query.ibge === "string" ? req.query.ibge : undefined,
          uf: typeof req.query.uf === "string" ? req.query.uf : undefined,
        }),
      );
    } catch (error) {
      next(error);
    }
  };
}
