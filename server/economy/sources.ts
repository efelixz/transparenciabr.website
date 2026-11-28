import type { EconomySeries, EconomyPoint } from "../../shared/economy";
export const REFRESH_MS = 3 * 60 * 60 * 1000;
export type SeriesDefinition = Omit<
  EconomySeries,
  | "points"
  | "collectedAt"
  | "checkedAt"
  | "lastError"
  | "isStale"
  | "publicationDate"
> & { legacy: string; kind: "ibge" | "bcb" | "sidra" };
const ibge = (table: string, variable: string) =>
  `https://servicodados.ibge.gov.br/api/v3/agregados/${table}/periodos/-12/variaveis/${variable}?localidades=N1[all]`;
const sidra = (table: string, variable: string) =>
  `https://apisidra.ibge.gov.br/values/t/${table}/n1/1/v/${variable}/p/last%208/c11255/90707?formato=json`;
export const DEFINITIONS: SeriesDefinition[] = [
  {
    id: "ipca12",
    legacy: "IPCA",
    label: "Inflação · IPCA em 12 meses",
    shortLabel: "IPCA · 12 meses",
    unit: "percent",
    frequency: "monthly",
    kind: "ibge",
    staleAfterHours: 72,
    source: {
      name: "IBGE · SIDRA 1737 / 2265",
      url: ibge("1737", "2265"),
      method:
        "Variação acumulada em doze meses, publicada pelo IBGE. Variação entre pontos em pontos percentuais.",
    },
    description:
      "Quanto a cesta média de consumo encareceu em doze meses. Não é o aumento de todos os preços nem a inflação específica de cada família.",
    impact:
      "Afeta o poder de compra e o planejamento. O efeito muda com a cesta de consumo e a evolução da renda.",
    limits:
      "O índice agregado não identifica sozinho as causas da inflação. Não misturar com o IPCA mensal nem somar taxas mensais para obter o acumulado.",
    comparison:
      "Acumulados em doze meses consecutivos, com janelas sobrepostas.",
  },
  {
    id: "ipcaMonth",
    legacy: "IPCA mensal",
    label: "Inflação · IPCA mensal",
    shortLabel: "IPCA · mês",
    unit: "percent",
    frequency: "monthly",
    kind: "ibge",
    staleAfterHours: 72,
    source: {
      name: "IBGE · SIDRA 1737 / 63",
      url: ibge("1737", "63"),
      method:
        "Variação percentual no mês. Diferença entre taxas mensais em pontos percentuais.",
    },
    description:
      "Variação média da cesta de consumo durante o mês de referência.",
    impact:
      "Ajuda a acompanhar pressões recentes sobre os preços. Uma leitura isolada pode refletir fatores sazonais.",
    limits:
      "Não é acumulado anual nem previsão. Uma taxa menor ainda pode significar preços subindo, apenas mais devagar.",
    comparison: "Mês de referência contra o mês imediatamente anterior.",
  },
  {
    id: "selic",
    legacy: "SELIC",
    label: "Meta Selic",
    shortLabel: "Selic · meta",
    unit: "percent",
    frequency: "daily",
    kind: "bcb",
    staleAfterHours: 120,
    source: {
      name: "Banco Central · SGS 432",
      url: "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/20?formato=json",
      method:
        "Meta da taxa Selic definida pelo Copom, em percentual ao ano. Não é rentabilidade líquida de uma aplicação.",
    },
    description:
      "Taxa básica de referência definida pelo Copom para a política monetária.",
    impact:
      "Influencia condições de crédito, atividade, inflação e custo de financiamento, com defasagens e efeitos distintos.",
    limits:
      "Não equivale à taxa cobrada em cada empréstimo. O governo não determina unilateralmente as decisões do Copom.",
    comparison:
      "Observações diárias consecutivas; a taxa pode permanecer igual entre decisões.",
  },
  {
    id: "exchange",
    legacy: "Câmbio",
    label: "Dólar · venda na série do BCB",
    shortLabel: "Dólar · BCB",
    unit: "brl",
    frequency: "daily",
    kind: "bcb",
    staleAfterHours: 120,
    source: {
      name: "Banco Central · SGS 1",
      url: "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/20?formato=json",
      method:
        "Reais por dólar dos Estados Unidos, cotação de venda da série SGS 1. Variação percentual contra a observação anterior.",
    },
    description:
      "Quantidade de reais por dólar na cotação oficial desta série.",
    impact:
      "Influencia custos de importação, receitas de exportadores e preços de bens com componentes externos.",
    limits:
      "Não é cotação em tempo real, preço de turismo, taxa contratada ou previsão. Variação cambial não tem efeito idêntico para todos os setores.",
    comparison:
      "Dias observados consecutivos, sem preencher fins de semana ou datas ausentes.",
  },
  {
    id: "unemployment",
    legacy: "Desemprego",
    label: "Desocupação · trimestre móvel",
    shortLabel: "Desocupação",
    unit: "percent",
    frequency: "rolling-quarter",
    kind: "ibge",
    staleAfterHours: 72,
    source: {
      name: "IBGE · PNAD Contínua / SIDRA 6381 / 4099",
      url: ibge("6381", "4099"),
      method:
        "Taxa de desocupação de pessoas de quatorze anos ou mais no trimestre móvel terminado no período indicado.",
    },
    description:
      "Parcela da força de trabalho que estava sem trabalho, procurou e estava disponível, conforme a PNAD Contínua.",
    impact:
      "Ajuda a acompanhar o mercado de trabalho. Deve ser lida junto de participação, renda, informalidade e subutilização.",
    limits:
      "Não é o percentual de toda a população sem emprego. Trimestres móveis consecutivos compartilham meses; a diferença não comprova efeito de uma política.",
    comparison: "Trimestres móveis consecutivos, com sobreposição de meses.",
  },
  {
    id: "gdpValue",
    legacy: "PIB",
    label: "PIB trimestral · preços correntes",
    shortLabel: "PIB · valor nominal",
    unit: "million-brl",
    frequency: "quarterly",
    kind: "sidra",
    staleAfterHours: 72,
    source: {
      name: "IBGE · SIDRA 1846 / 585",
      url: sidra("1846", "585"),
      method:
        "PIB trimestral a preços correntes, em milhões de reais na origem. Exibição em trilhões de reais divide o valor por um milhão.",
    },
    description:
      "Valor da produção de bens e serviços finais em um trimestre, medido a preços correntes.",
    impact:
      "Mostra o tamanho monetário da atividade. Variações de preços também alteram esse valor.",
    limits:
      "Crescimento do valor nominal não é crescimento real. Não comparar um trimestre com um valor anual nem interpretar a diferença como crescimento ajustado por inflação.",
    comparison:
      "Trimestres consecutivos em valores nominais, sem ajuste sazonal.",
  },
  {
    id: "gdpGrowth",
    legacy: "PIB crescimento em quatro trimestres",
    label: "PIB real · crescimento em quatro trimestres",
    shortLabel: "PIB · crescimento real",
    unit: "percent",
    frequency: "quarterly",
    kind: "sidra",
    staleAfterHours: 72,
    source: {
      name: "IBGE · SIDRA 5932 / 6562",
      url: sidra("5932", "6562"),
      method:
        "Taxa acumulada do índice de volume em quatro trimestres em relação aos quatro anteriores, para PIB a preços de mercado.",
    },
    description:
      "Variação do volume de produção em quatro trimestres, descontado o efeito dos preços na metodologia das Contas Nacionais.",
    impact:
      "Ajuda a acompanhar expansão ou contração real. O crescimento pode se distribuir de forma desigual entre setores e famílias.",
    limits:
      "Não é a taxa do trimestre contra o trimestre anterior. A série pode ser revisada pelo IBGE; não permite atribuir causalidade a um governo.",
    comparison:
      "Taxas acumuladas em quatro trimestres, com janelas sobrepostas.",
  },
];
function number(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number")
    throw new Error("Valor oficial ausente");
  const raw = String(value).trim();
  if (!/^-?\d+(?:[.,]\d+)?$/.test(raw))
    throw new Error("Valor oficial não numérico");
  const parsed = Number(raw.replace(",", "."));
  if (!Number.isFinite(parsed)) throw new Error("Valor oficial não finito");
  return parsed;
}
export function parseOfficialPoints(
  def: SeriesDefinition,
  payload: unknown,
  now = new Date(),
): EconomyPoint[] {
  const data = payload as any;
  let points: EconomyPoint[] = [];
  if (def.kind === "ibge") {
    const block = data?.[0];
    if (!block?.id || !def.source.url.includes(`/variaveis/${block.id}?`))
      throw new Error("Variável IBGE divergente");
    const series = block.resultados?.[0]?.series?.find(
      (item: any) => item.localidade?.id === "1",
    )?.serie;
    if (!series || typeof series !== "object")
      throw new Error("Série nacional IBGE ausente");
    points = Object.entries(series)
      .filter(([, value]) => !["..", "...", "-", "X"].includes(String(value)))
      .map(([period, value]) => {
        if (
          !/^\d{6}$/.test(period) ||
          Number(period.slice(4)) < 1 ||
          Number(period.slice(4)) > 12
        )
          throw new Error("Período mensal inválido");
        return {
          period,
          label: new Intl.DateTimeFormat("pt-BR", {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }).format(
            new Date(`${period.slice(0, 4)}-${period.slice(4)}-15T12:00:00Z`),
          ),
          value: number(value),
        };
      });
  } else if (def.kind === "bcb") {
    if (!Array.isArray(data)) throw new Error("Série BCB inválida");
    points = data.map((item) => {
      const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(item.data || "");
      if (!match) throw new Error("Data BCB inválida");
      const period = `${match[3]}-${match[2]}-${match[1]}`;
      const date = new Date(`${period}T12:00:00Z`);
      if (
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== period
      )
        throw new Error("Data BCB fora do calendário");
      return { period, label: item.data, value: number(item.valor) };
    });
  } else {
    if (!Array.isArray(data) || data.length < 2)
      throw new Error("SIDRA sem observações");
    points = data.slice(1).map((row) => {
      if (
        row.D1C !== "1" ||
        row.D4C !== "90707" ||
        !def.source.url.includes(`/v/${row.D2C}/`)
      )
        throw new Error("Recorte SIDRA divergente");
      const period = String(row.D3C);
      if (!/^\d{4}0[1-4]$/.test(period))
        throw new Error("Trimestre SIDRA inválido");
      return { period, label: String(row.D3N), value: number(row.V) };
    });
  }
  points = observedPoints(def, points, now);
  if (
    !points.length ||
    new Set(points.map((point) => point.period)).size !== points.length
  )
    throw new Error("Série vazia ou com períodos duplicados");
  return points.sort((a, b) => a.period.localeCompare(b.period));
}

export function observedPoints(
  def: SeriesDefinition,
  points: EconomyPoint[],
  now = new Date(),
) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const month = today.slice(0, 7).replace("-", "");
  const quarter = `${today.slice(0, 4)}0${Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1}`;
  return points.filter((point) =>
    def.kind === "bcb"
      ? point.period <= today
      : def.frequency === "quarterly"
        ? point.period < quarter
        : point.period < month,
  );
}
export function sourceUrlFor(def: SeriesDefinition, now = new Date()) {
  if (def.kind !== "bcb") return def.source.url;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const end = new Date(`${today}T12:00:00Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 45);
  end.setUTCDate(end.getUTCDate() + 1);
  const format = (date: Date) =>
    `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
  const url = new URL(def.source.url);
  url.pathname = url.pathname.replace(/\/ultimos\/\d+$/, "");
  url.search = "";
  url.searchParams.set("formato", "json");
  url.searchParams.set("dataInicial", format(start));
  url.searchParams.set("dataFinal", format(end));
  return url.href;
}
