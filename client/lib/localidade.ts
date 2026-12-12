/**
 * Camada local reutilizável por UF/município.
 *
 * O piloto é São Paulo/SP, mas nada aqui é específico da capital: qualquer
 * UF/município entra pelos mesmos tipos e funções. O piloto é só o recorte
 * padrão quando a URL não traz recorte nenhum.
 *
 * Regra central: custo por habitante só existe com população oficial do IBGE
 * do MESMO ano do fato (ex.: ano de publicação do contrato). Sem população
 * daquele ano, o resultado é uma lacuna explícita — nunca se usa o ano mais
 * próximo, média ou estimativa própria disfarçada de dado oficial.
 */

export type LocalidadeRef = {
  /** Sigla da UF, ex.: "SP". */
  uf: string;
  /** Nome do município como consta no IBGE, ex.: "São Paulo". */
  municipioNome: string;
  /** Código IBGE do município (7 dígitos), ex.: 3550308. */
  municipioIbgeId: number;
};

/** Recorte piloto da camada local. Trocar o piloto é trocar este objeto. */
export const LOCALIDADE_PILOTO: LocalidadeRef = {
  uf: "SP",
  municipioNome: "São Paulo",
  municipioIbgeId: 3550308,
};

export const UFS: { sigla: string; nome: string }[] = [
  { sigla: "AC", nome: "Acre" }, { sigla: "AL", nome: "Alagoas" },
  { sigla: "AP", nome: "Amapá" }, { sigla: "AM", nome: "Amazonas" },
  { sigla: "BA", nome: "Bahia" }, { sigla: "CE", nome: "Ceará" },
  { sigla: "DF", nome: "Distrito Federal" }, { sigla: "ES", nome: "Espírito Santo" },
  { sigla: "GO", nome: "Goiás" }, { sigla: "MA", nome: "Maranhão" },
  { sigla: "MT", nome: "Mato Grosso" }, { sigla: "MS", nome: "Mato Grosso do Sul" },
  { sigla: "MG", nome: "Minas Gerais" }, { sigla: "PA", nome: "Pará" },
  { sigla: "PB", nome: "Paraíba" }, { sigla: "PR", nome: "Paraná" },
  { sigla: "PE", nome: "Pernambuco" }, { sigla: "PI", nome: "Piauí" },
  { sigla: "RJ", nome: "Rio de Janeiro" }, { sigla: "RN", nome: "Rio Grande do Norte" },
  { sigla: "RS", nome: "Rio Grande do Sul" }, { sigla: "RO", nome: "Rondônia" },
  { sigla: "RR", nome: "Roraima" }, { sigla: "SC", nome: "Santa Catarina" },
  { sigla: "SP", nome: "São Paulo" }, { sigla: "SE", nome: "Sergipe" },
  { sigla: "TO", nome: "Tocantins" },
];

export function isUfValida(value: string | null | undefined): value is string {
  return !!value && UFS.some((uf) => uf.sigla === value);
}

/** Normaliza nome de município para casar PNCP/ANP/TSE com o nome do IBGE. */
export function normalizarNomeLocal(value: string | null | undefined): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/* ------------------------------------------------------------------ IBGE */

/**
 * População residente estimada por município — IBGE, API de Agregados (SIDRA):
 * agregado 6579, variável 9324 ("População residente estimada", pessoas).
 * Endpoint público, sem chave; o domínio já está liberado no CSP do servidor.
 * Atenção: a série tem lacunas (ex.: anos de Censo não têm estimativa), e é
 * exatamente por isso que o custo por habitante exige o ano exato.
 */
export const IBGE_POPULACAO_AGREGADO = "6579";
export const IBGE_POPULACAO_VARIAVEL = "9324";

export function ibgePopulacaoUrl(municipioIbgeId: number, ultimosPeriodos = 15): string {
  if (!Number.isInteger(municipioIbgeId) || municipioIbgeId < 1000000 || municipioIbgeId > 9999999) {
    throw new RangeError("Código IBGE de município inválido.");
  }
  const periodos = Math.min(30, Math.max(1, Math.trunc(ultimosPeriodos)));
  return `https://servicodados.ibge.gov.br/api/v3/agregados/${IBGE_POPULACAO_AGREGADO}/periodos/-${periodos}/variaveis/${IBGE_POPULACAO_VARIAVEL}?localidades=N6[${municipioIbgeId}]`;
}

export type PopulacaoMunicipal = {
  municipioIbgeId: number;
  municipioNome: string | null;
  /** ano -> população estimada (pessoas). Só anos publicados pelo IBGE. */
  porAno: Record<number, number>;
  fonte: { nome: string; url: string };
};

type IbgeAgregadoPayload = Array<{
  id?: string;
  resultados?: Array<{
    series?: Array<{
      localidade?: { id?: string; nome?: string };
      serie?: Record<string, string>;
    }>;
  }>;
}>;

/** Extrai a série do payload do IBGE. Valores não numéricos ("...", "-") são descartados, não viram zero. */
export function parseIbgePopulacao(payload: unknown, municipioIbgeId: number): PopulacaoMunicipal {
  const base: PopulacaoMunicipal = {
    municipioIbgeId,
    municipioNome: null,
    porAno: {},
    fonte: { nome: "IBGE · Estimativas da população residente (SIDRA 6579/9324)", url: ibgePopulacaoUrl(municipioIbgeId) },
  };
  if (!Array.isArray(payload)) return base;
  for (const variavel of payload as IbgeAgregadoPayload) {
    if (variavel?.id !== IBGE_POPULACAO_VARIAVEL) continue;
    for (const resultado of variavel.resultados || []) {
      for (const item of resultado.series || []) {
        if (item.localidade?.id !== String(municipioIbgeId)) continue;
        base.municipioNome = item.localidade?.nome || null;
        for (const [anoTexto, valorTexto] of Object.entries(item.serie || {})) {
          const ano = Number(anoTexto);
          const valor = Number(valorTexto);
          if (Number.isInteger(ano) && Number.isFinite(valor) && valor > 0) base.porAno[ano] = valor;
        }
      }
    }
  }
  return base;
}

export async function fetchPopulacaoMunicipal(
  municipioIbgeId: number,
  options: { signal?: AbortSignal; fetchFn?: typeof fetch } = {},
): Promise<PopulacaoMunicipal> {
  const fetchFn = options.fetchFn || fetch;
  const response = await fetchFn(ibgePopulacaoUrl(municipioIbgeId), { signal: options.signal });
  if (!response.ok) throw new Error("O IBGE não respondeu à consulta de população.");
  return parseIbgePopulacao(await response.json(), municipioIbgeId);
}

/** Ano mais recente publicado na série, ou null se a série veio vazia. */
export function populacaoMaisRecente(populacao: PopulacaoMunicipal): { ano: number; habitantes: number } | null {
  const anos = Object.keys(populacao.porAno).map(Number).sort((a, b) => b - a);
  return anos.length ? { ano: anos[0], habitantes: populacao.porAno[anos[0]] } : null;
}

/* ------------------------------------------------------- custo/habitante */

export type CustoPorHabitante =
  | {
      status: "ok";
      valorTotal: number;
      ano: number;
      habitantes: number;
      porHabitante: number;
      municipioNome: string | null;
      fontePopulacao: { nome: string; url: string };
    }
  | { status: "sem-valor"; ano: number | null }
  | { status: "sem-populacao-do-periodo"; ano: number; anosDisponiveis: number[] }
  | { status: "sem-municipio-identificado"; ano: number | null };

/**
 * Custo por habitante de um valor público, só com população oficial do mesmo
 * ano. `populacao === null` significa município não identificado na fonte
 * (ex.: contrato sem município ou nome que não casou com o IBGE).
 */
export function custoPorHabitante(input: {
  valor: number | null | undefined;
  ano: number | null | undefined;
  populacao: PopulacaoMunicipal | null;
}): CustoPorHabitante {
  const ano = typeof input.ano === "number" && Number.isInteger(input.ano) ? input.ano : null;
  if (typeof input.valor !== "number" || !Number.isFinite(input.valor) || input.valor < 0 || ano === null) {
    return { status: "sem-valor", ano };
  }
  if (!input.populacao) return { status: "sem-municipio-identificado", ano };
  const habitantes = input.populacao.porAno[ano];
  if (!habitantes) {
    return {
      status: "sem-populacao-do-periodo",
      ano,
      anosDisponiveis: Object.keys(input.populacao.porAno).map(Number).sort((a, b) => a - b),
    };
  }
  return {
    status: "ok",
    valorTotal: input.valor,
    ano,
    habitantes,
    porHabitante: input.valor / habitantes,
    municipioNome: input.populacao.municipioNome,
    fontePopulacao: input.populacao.fonte,
  };
}

/* ---------------------------------------------------------- comparações */

export type MedidaComparavel = {
  indicador: string;
  unidade: string;
  /** Período de referência, ex.: "2025", "2025-11", "semana 2025-11-24". */
  periodo: string;
  fonte: string;
  valor: number;
};

/**
 * Comparação só entra com base comparável: mesmo indicador, mesma unidade,
 * mesmo período e mesma fonte/metodologia. Fora disso, a UI deve mostrar a
 * lacuna em vez de um ranking ou diferença inventada.
 */
export function saoComparaveis(a: MedidaComparavel, b: MedidaComparavel): boolean {
  return (
    a.indicador === b.indicador &&
    a.unidade === b.unidade &&
    a.periodo === b.periodo &&
    a.fonte === b.fonte &&
    Number.isFinite(a.valor) &&
    Number.isFinite(b.valor)
  );
}
