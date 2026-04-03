import axios from "axios";
import { bumpCacheNamespaceVersion } from "./cache/redis";
import { getPgPool } from "./postgres/client";

const REFRESH_INTERVAL_MS = 3 * 60 * 60 * 1000;

const IPCA_MENSAL_URL =
  "https://servicodados.ibge.gov.br/api/v3/agregados/1737/periodos/-6/variaveis/63?localidades=N1[all]";
const IPCA_12M_URL =
  "https://servicodados.ibge.gov.br/api/v3/agregados/1737/periodos/last/variaveis/2265?localidades=N1[all]";
const DESEMPREGO_URL =
  "https://servicodados.ibge.gov.br/api/v3/agregados/6381/periodos/-6/variaveis/4099?localidades=N1[all]";
const SELIC_URL =
  "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/6?formato=json";
const CAMBIO_URL =
  "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/6?formato=json";
const PIB_VARIACAO_URL =
  "https://apisidra.ibge.gov.br/values/t/5932/n1/1/v/6562/p/last%206/c11255/90707?formato=json";
const PIB_VALOR_URL =
  "https://apisidra.ibge.gov.br/values/t/1846/n1/1/v/585/p/last%206/c11255/90707?formato=json";

type IndicatorPayload = {
  label: string;
  atual: string;
  ano?: string;
  cinco?: string;
  variacao: string;
  grafico: number[];
  explicacao: string;
  impacto: string;
  previsao: string;
  previsaoDetalhada: string;
  alerta: string | null;
  fonteNome: string;
  fonteLink: string;
  fonteCalculo: string;
  fonteTratamento: string;
  detalhe: string;
  atualizadoEm: string;
};

type BcbSerieItem = {
  data: string;
  valor: string;
};

type SidraValueRow = {
  V: string;
  D2C?: string;
  D2N?: string;
  D3C?: string;
  D3N?: string;
};

declare global {
  var __transBrasilIndicatorRefreshPromise: Promise<void> | undefined;
  var __transBrasilIndicatorInterval: NodeJS.Timeout | undefined;
}

function formatNumber(value: number, digits = 2) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatSignedPercent(value: number, digits = 2) {
  const signal = value > 0 ? "+" : "";
  return `${signal}${formatNumber(value, digits)}%`;
}

function formatPercent(value: number, digits = 2) {
  return `${formatNumber(value, digits)}%`;
}

function formatPontosPercentuais(value: number, digits = 2) {
  const signal = value > 0 ? "+" : "";
  return `${signal}${formatNumber(value, digits)} p.p.`;
}

function formatCurrencyBRL(value: number, digits = 2) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatTrillionBRLFromMillions(valueInMillions: number) {
  const trillions = valueInMillions / 1_000_000;
  return `R$ ${formatNumber(trillions, 2)} tri`;
}

function parseNumber(value: string) {
  return Number.parseFloat(value.replace(",", "."));
}

function toIsoTimestamp(date = new Date()) {
  return date.toISOString();
}

function usePostgresProvider() {
  return (process.env.DB_PROVIDER || "sqlite") === "postgres";
}

function usePostgresOnlyMode() {
  return usePostgresProvider() && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

function extractIbgeSeries(response: any) {
  const serie =
    response?.[0]?.resultados?.[0]?.series?.[0]?.serie ??
    response?.resultados?.[0]?.series?.[0]?.serie;

  if (!serie || typeof serie !== "object") {
    throw new Error("Resposta do IBGE sem série válida.");
  }

  return Object.entries(serie)
    .map(([periodo, valor]) => ({
      periodo,
      valor: Number(valor),
    }))
    .filter((item) => Number.isFinite(item.valor))
    .sort((a, b) => a.periodo.localeCompare(b.periodo));
}

function extractSidraRows(response: SidraValueRow[]) {
  return response
    .slice(1)
    .filter((row) => row.V && row.V !== "..")
    .map((row) => ({
      value: Number(row.V),
      variableCode: row.D2C,
      variableName: row.D2N,
      periodCode: row.D3C,
      periodName: row.D3N,
    }))
    .filter((row) => Number.isFinite(row.value));
}

function diffFromPrevious(series: number[]) {
  if (series.length < 2) return 0;
  return series[series.length - 1] - series[series.length - 2];
}

function getLastValue<T>(items: T[]) {
  return items[items.length - 1];
}

function buildAlert({
  label,
  current,
  variation,
}: {
  label: string;
  current: number;
  variation: number;
}) {
  if (label === "IPCA" && current >= 4.5) return "Inflação acima do centro da meta";
  if (label === "SELIC" && current >= 12) return "Juros em patamar elevado";
  if (label === "Câmbio" && current >= 5.4) return "Dólar pressionado";
  if (label === "Desemprego" && current >= 8) return "Mercado de trabalho enfraquecido";
  if (label === "PIB" && variation < 0) return "Ritmo de atividade perdeu força";
  return null;
}

function buildAnaliseAutomatica({
  label,
  atual,
  variacao,
  explicacao,
  impactoPositivo,
  impactoNegativo,
}: {
  label: string;
  atual: string;
  variacao: string;
  explicacao: string;
  impactoPositivo: string;
  impactoNegativo: string;
}) {
  return [
    `Leitura automática: ${label} está em ${atual}, com variação recente de ${variacao}.`,
    explicacao,
    `Se esse movimento ajudar a economia, o efeito positivo tende a ser: ${impactoPositivo}`,
    `Se o movimento vier em direção desfavorável, o principal risco é: ${impactoNegativo}`,
  ].join("\n\n");
}

async function fetchIpca(): Promise<IndicatorPayload> {
  const [mensalResponse, acumuladoResponse] = await Promise.all([
    axios.get(IPCA_MENSAL_URL),
    axios.get(IPCA_12M_URL),
  ]);

  const mensalSeries = extractIbgeSeries(mensalResponse.data);
  const acumuladoSeries = extractIbgeSeries(acumuladoResponse.data);
  const graph = mensalSeries.map((item) => item.valor);
  const current = getLastValue(graph) ?? 0;
  const previous = graph.length > 1 ? graph[graph.length - 2] : current;
  const dozeMeses = getLastValue(acumuladoSeries)?.valor ?? current;
  const variation = current - previous;

  const impactoPositivo =
    "inflação mais comportada preserva o poder de compra e reduz a pressão por juros altos.";
  const impactoNegativo =
    "inflação alta corrói renda, encarece crédito e dificulta o planejamento de famílias e empresas.";

  return {
    label: "IPCA",
    atual: formatPercent(dozeMeses),
    ano: formatPercent(dozeMeses),
    cinco: formatPercent(graph[0] ?? current),
    variacao: formatPontosPercentuais(variation),
    grafico: graph,
    explicacao:
      "O IPCA é o índice oficial de inflação ao consumidor no Brasil, calculado pelo IBGE.",
    impacto:
      "Quando o IPCA sobe demais, o custo de vida pesa mais no bolso. Quando desacelera, há mais previsibilidade para consumo e investimento.",
    previsao: "Revalidação automática a cada 3 horas",
    previsaoDetalhada: buildAnaliseAutomatica({
      label: "IPCA",
      atual: formatPercent(dozeMeses),
      variacao: formatPontosPercentuais(variation),
      explicacao:
        "Ele mede quanto os preços de uma cesta ampla de bens e serviços estão subindo para as famílias.",
      impactoPositivo,
      impactoNegativo,
    }),
    alerta: buildAlert({ label: "IPCA", current: dozeMeses, variation }),
    fonteNome: "IBGE SIDRA",
    fonteLink: IPCA_12M_URL,
    fonteCalculo: "Variável 2265 da tabela 1737 do SIDRA: variação acumulada em 12 meses do IPCA.",
    fonteTratamento:
      "O card usa o valor oficial mais recente em 12 meses e compara a série mensal mais recente com a anterior para mostrar a variação.",
    detalhe:
      "Fonte oficial do IBGE. O valor principal mostra o acumulado em 12 meses e o gráfico acompanha a variação mensal recente.",
    atualizadoEm: toIsoTimestamp(),
  };
}

async function fetchSelic(): Promise<IndicatorPayload> {
  const response = await axios.get<BcbSerieItem[]>(SELIC_URL);
  const graph = response.data.map((item) => parseNumber(item.valor));
  const current = getLastValue(graph) ?? 0;
  const variation = diffFromPrevious(graph);

  const impactoPositivo =
    "juros mais baixos costumam estimular crédito, consumo e investimento produtivo.";
  const impactoNegativo =
    "juros altos encarecem financiamentos, reduzem atividade e podem frear emprego e consumo.";

  return {
    label: "SELIC",
    atual: formatPercent(current),
    ano: formatPercent(current),
    cinco: formatPercent(graph[0] ?? current),
    variacao: formatPontosPercentuais(variation),
    grafico: graph,
    explicacao:
      "A Selic é a taxa básica de juros da economia brasileira, definida pelo Banco Central.",
    impacto:
      "Ela influencia empréstimos, financiamentos, renda fixa e o ritmo geral da atividade econômica.",
    previsao: "Revalidação automática a cada 3 horas",
    previsaoDetalhada: buildAnaliseAutomatica({
      label: "SELIC",
      atual: formatPercent(current),
      variacao: formatPontosPercentuais(variation),
      explicacao:
        "Essa taxa serve de referência para o custo do dinheiro no país e afeta tanto crédito quanto investimentos.",
      impactoPositivo,
      impactoNegativo,
    }),
    alerta: buildAlert({ label: "SELIC", current, variation }),
    fonteNome: "Banco Central do Brasil (SGS 432)",
    fonteLink: SELIC_URL,
    fonteCalculo: "Série 432 do SGS do Banco Central: taxa Selic anualizada.",
    fonteTratamento:
      "O card usa a leitura mais recente disponível e compara com a leitura anterior da série oficial.",
    detalhe:
      "Fonte oficial do Banco Central. O indicador reflete o patamar vigente da taxa básica e seu movimento mais recente.",
    atualizadoEm: toIsoTimestamp(),
  };
}

async function fetchCambio(): Promise<IndicatorPayload> {
  const response = await axios.get<BcbSerieItem[]>(CAMBIO_URL);
  const graph = response.data.map((item) => parseNumber(item.valor));
  const current = getLastValue(graph) ?? 0;
  const previous = graph.length > 1 ? graph[graph.length - 2] : current;
  const variationPercent = previous === 0 ? 0 : ((current - previous) / previous) * 100;

  const impactoPositivo =
    "um real mais forte ajuda a aliviar custos de importação e pode reduzir pressões inflacionárias.";
  const impactoNegativo =
    "um dólar mais caro eleva custos de produtos importados, combustíveis e itens sensíveis ao câmbio.";

  return {
    label: "Câmbio",
    atual: formatCurrencyBRL(current, 4),
    ano: formatCurrencyBRL(current, 4),
    cinco: formatCurrencyBRL(graph[0] ?? current, 4),
    variacao: formatSignedPercent(variationPercent),
    grafico: graph,
    explicacao:
      "O câmbio mostra quanto custa um dólar em reais e afeta preços, comércio exterior e percepção de risco.",
    impacto:
      "Oscilações cambiais se espalham pela economia, especialmente em combustíveis, viagens, eletrônicos e insumos industriais.",
    previsao: "Revalidação automática a cada 3 horas",
    previsaoDetalhada: buildAnaliseAutomatica({
      label: "Câmbio",
      atual: formatCurrencyBRL(current, 4),
      variacao: formatSignedPercent(variationPercent),
      explicacao:
        "Esse indicador acompanha a cotação oficial do dólar divulgada pelo Banco Central.",
      impactoPositivo,
      impactoNegativo,
    }),
    alerta: buildAlert({ label: "Câmbio", current, variation: variationPercent }),
    fonteNome: "Banco Central do Brasil (SGS 1)",
    fonteLink: CAMBIO_URL,
    fonteCalculo: "Série 1 do SGS do Banco Central: taxa de câmbio livre - dólar americano (venda).",
    fonteTratamento:
      "O card usa a última cotação oficial disponível e calcula a variação percentual contra a leitura anterior.",
    detalhe:
      "Fonte oficial do Banco Central. O valor principal reflete a cotação de venda do dólar na série oficial.",
    atualizadoEm: toIsoTimestamp(),
  };
}

async function fetchDesemprego(): Promise<IndicatorPayload> {
  const response = await axios.get(DESEMPREGO_URL);
  const series = extractIbgeSeries(response.data);
  const graph = series.map((item) => item.valor);
  const current = getLastValue(graph) ?? 0;
  const variation = diffFromPrevious(graph);

  const impactoPositivo =
    "desemprego menor costuma significar mais renda, maior consumo e ambiente mais favorável para negócios.";
  const impactoNegativo =
    "desemprego alto reduz renda, enfraquece demanda e pressiona políticas públicas de proteção social.";

  return {
    label: "Desemprego",
    atual: formatPercent(current),
    ano: formatPercent(current),
    cinco: formatPercent(graph[0] ?? current),
    variacao: formatPontosPercentuais(variation),
    grafico: graph,
    explicacao:
      "A taxa de desemprego mostra a parcela da força de trabalho que está sem ocupação, segundo a PNAD Contínua.",
    impacto:
      "Ela é uma leitura importante da saúde do mercado de trabalho e do nível de renda das famílias.",
    previsao: "Revalidação automática a cada 3 horas",
    previsaoDetalhada: buildAnaliseAutomatica({
      label: "Desemprego",
      atual: formatPercent(current),
      variacao: formatPontosPercentuais(variation),
      explicacao:
        "O indicador acompanha a desocupação no Brasil a partir da pesquisa oficial do IBGE.",
      impactoPositivo,
      impactoNegativo,
    }),
    alerta: buildAlert({ label: "Desemprego", current, variation }),
    fonteNome: "IBGE SIDRA",
    fonteLink: DESEMPREGO_URL,
    fonteCalculo:
      "Variável 4099 da tabela 6381 do SIDRA: taxa de desocupação das pessoas de 14 anos ou mais.",
    fonteTratamento:
      "O card usa a leitura oficial mais recente e compara com o período imediatamente anterior da mesma série.",
    detalhe:
      "Fonte oficial do IBGE. O gráfico acompanha a sequência recente da taxa de desocupação divulgada pela PNAD Contínua.",
    atualizadoEm: toIsoTimestamp(),
  };
}

async function fetchPib(): Promise<IndicatorPayload> {
  const [variacaoResponse, valorResponse] = await Promise.all([
    axios.get<SidraValueRow[]>(PIB_VARIACAO_URL),
    axios.get<SidraValueRow[]>(PIB_VALOR_URL),
  ]);

  const growthRows = extractSidraRows(variacaoResponse.data);
  const valueRows = extractSidraRows(valorResponse.data);
  const graph = growthRows.map((row) => row.value);
  const currentGrowth = getLastValue(graph) ?? 0;
  const quarterValue = getLastValue(valueRows)?.value ?? 0;
  const variation = diffFromPrevious(graph);

  const impactoPositivo =
    "crescimento do PIB costuma sinalizar atividade mais forte, maior arrecadação e espaço para geração de renda e emprego.";
  const impactoNegativo =
    "PIB fraco indica perda de tração da economia e tende a afetar investimento, emprego e confiança.";

  return {
    label: "PIB",
    atual: formatTrillionBRLFromMillions(quarterValue),
    ano: formatPercent(currentGrowth),
    cinco: formatPercent(graph[0] ?? currentGrowth),
    variacao: formatPontosPercentuais(variation),
    grafico: graph,
    explicacao:
      "O PIB mede o valor de bens e serviços finais produzidos no país e é um retrato amplo da atividade econômica.",
    impacto:
      "Quando cresce com consistência, tende a favorecer emprego, renda e arrecadação. Quando perde ritmo, a economia fica mais vulnerável.",
    previsao: "Revalidação automática a cada 3 horas",
    previsaoDetalhada: buildAnaliseAutomatica({
      label: "PIB",
      atual: formatTrillionBRLFromMillions(quarterValue),
      variacao: formatPontosPercentuais(variation),
      explicacao:
        "O valor principal mostra o PIB trimestral a preços correntes e o gráfico acompanha a taxa acumulada oficial mais recente.",
      impactoPositivo,
      impactoNegativo,
    }),
    alerta: buildAlert({ label: "PIB", current: currentGrowth, variation }),
    fonteNome: "IBGE SIDRA",
    fonteLink: PIB_VALOR_URL,
    fonteCalculo:
      "Valor trimestral pela tabela 1846 e variação acumulada em quatro trimestres pela tabela 5932 do SIDRA.",
    fonteTratamento:
      "O card combina o valor corrente do PIB trimestral com a série oficial de variação acumulada para mostrar nível e ritmo.",
    detalhe:
      "Fonte oficial do IBGE. O número principal mostra o PIB trimestral mais recente e a variação acompanha o desempenho acumulado da economia.",
    atualizadoEm: toIsoTimestamp(),
  };
}

async function ensureIndicatorRows() {
  const labels = [
    ["IPCA", "📊"],
    ["PIB", "📈"],
    ["SELIC", "💰"],
    ["Câmbio", "💱"],
    ["Desemprego", "📉"],
  ] as const;

  if (!usePostgresProvider()) {
    throw new Error("Indicadores externos disponíveis apenas em DB_PROVIDER=postgres");
  }

  const pool = getPgPool();
  for (const [label, icone] of labels) {
    await pool.query(
      `
        INSERT INTO indicadores_economicos (label, icone, atualizado_em)
        VALUES ($1, $2, NULL)
        ON CONFLICT (label) DO NOTHING
      `,
      [label, icone],
    );
  }
}

async function upsertIndicator(payload: IndicatorPayload) {
  if (!usePostgresProvider()) {
    throw new Error("Indicadores externos disponíveis apenas em DB_PROVIDER=postgres");
  }

  const pool = getPgPool();
  await pool.query(
    `
      INSERT INTO indicadores_economicos (
        label,
        atual,
        ano,
        cinco,
        variacao,
        grafico,
        explicacao,
        impacto,
        previsao,
        previsao_detalhada,
        alerta,
        fonte_nome,
        fonte_link,
        fonte_calculo,
        fonte_tratamento,
        detalhe,
        atualizado_em
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14, $15,
        $16, $17::timestamptz
      )
      ON CONFLICT (label) DO UPDATE SET
        atual = EXCLUDED.atual,
        ano = EXCLUDED.ano,
        cinco = EXCLUDED.cinco,
        variacao = EXCLUDED.variacao,
        grafico = EXCLUDED.grafico,
        explicacao = EXCLUDED.explicacao,
        impacto = EXCLUDED.impacto,
        previsao = EXCLUDED.previsao,
        previsao_detalhada = EXCLUDED.previsao_detalhada,
        alerta = EXCLUDED.alerta,
        fonte_nome = EXCLUDED.fonte_nome,
        fonte_link = EXCLUDED.fonte_link,
        fonte_calculo = EXCLUDED.fonte_calculo,
        fonte_tratamento = EXCLUDED.fonte_tratamento,
        detalhe = EXCLUDED.detalhe,
        atualizado_em = EXCLUDED.atualizado_em
    `,
    [
      payload.label,
      payload.atual,
      payload.ano || null,
      payload.cinco || null,
      payload.variacao,
      JSON.stringify(payload.grafico),
      payload.explicacao,
      payload.impacto,
      payload.previsao,
      payload.previsaoDetalhada,
      payload.alerta,
      payload.fonteNome,
      payload.fonteLink,
      payload.fonteCalculo,
      payload.fonteTratamento,
      payload.detalhe,
      payload.atualizadoEm,
    ],
  );
}

async function fetchIndicatorSafely(
  label: string,
  fetcher: () => Promise<IndicatorPayload>,
) {
  try {
    return await fetcher();
  } catch (error) {
    console.error(`Erro ao atualizar ${label}:`, error);
    return null;
  }
}

async function getLatestUpdateTimestamp() {
  if (!usePostgresProvider()) {
    throw new Error("Indicadores externos disponíveis apenas em DB_PROVIDER=postgres");
  }

  const pool = getPgPool();
  const pgRow = (
    await pool.query<{ atualizado_em: string | null }>(
      `
        SELECT MAX(atualizado_em)::text as atualizado_em
        FROM indicadores_economicos
        WHERE atualizado_em IS NOT NULL
      `,
    )
  ).rows[0];

  const pgTs = pgRow?.atualizado_em ? Date.parse(pgRow.atualizado_em) : Number.NaN;
  return pgTs;
}

export async function indicatorsNeedRefresh() {
  const latestUpdate = await getLatestUpdateTimestamp();
  if (!Number.isFinite(latestUpdate)) return true;
  return Date.now() - latestUpdate >= REFRESH_INTERVAL_MS;
}

export async function atualizarIndicadoresExternos(force = false) {
  await ensureIndicatorRows();

  if (!force && !(await indicatorsNeedRefresh())) {
    return;
  }

  const payloads = await Promise.all([
    fetchIndicatorSafely("IPCA", fetchIpca),
    fetchIndicatorSafely("PIB", fetchPib),
    fetchIndicatorSafely("SELIC", fetchSelic),
    fetchIndicatorSafely("Câmbio", fetchCambio),
    fetchIndicatorSafely("Desemprego", fetchDesemprego),
  ]);

  for (const payload of payloads) {
    if (payload) {
      await upsertIndicator(payload);
    }
  }

  if (payloads.some((payload) => Boolean(payload))) {
    await bumpCacheNamespaceVersion("indicadores");
  }
}

export async function refreshIndicatorsIfNeeded(force = false) {
  if (!globalThis.__transBrasilIndicatorRefreshPromise) {
    globalThis.__transBrasilIndicatorRefreshPromise = atualizarIndicadoresExternos(force).finally(
      () => {
        globalThis.__transBrasilIndicatorRefreshPromise = undefined;
      },
    );
  }

  return globalThis.__transBrasilIndicatorRefreshPromise;
}

export function scheduleIndicatorRefresh() {
  if (globalThis.__transBrasilIndicatorInterval) {
    return;
  }

  globalThis.__transBrasilIndicatorInterval = setInterval(() => {
    refreshIndicatorsIfNeeded(true).catch((error) => {
      console.error("Erro na revalidação automática dos indicadores:", error);
    });
  }, REFRESH_INTERVAL_MS);
}
