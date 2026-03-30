import { useEffect, useMemo, useState } from "react";
import Header from "@/components/Header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { EconomicIndicator } from "@shared/api";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const REFRESH_INTERVAL_MS = 3 * 60 * 60 * 1000;

type Panorama = {
  titulo: string;
  status: "positivo" | "atencao";
  resumo: string;
  pontosFortes: string[];
  pontosAtencao: string[];
  recomendacao: string;
};

function getIndicatorFrequency(label: string) {
  const frequencies: Record<string, string> = {
    IPCA: "anualizado",
    "IPCA mensal": "mensal",
    "Tendência da inflação": "mensal",
    PIB: "trimestral",
    "PIB crescimento": "trimestral",
    "Ritmo do PIB": "trimestral",
    SELIC: "diario",
    "Juro real estimado": "composto",
    "Câmbio": "diario",
    "Tendência do dólar": "diario",
    Desemprego: "mensal",
    "Tendência do desemprego": "mensal",
  };

  return frequencies[label] ?? "oficial";
}

function formatNumber(value: number, digits = 2) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatPercent(value: number, digits = 2) {
  return `${formatNumber(value, digits)}%`;
}

function formatSignedPercent(value: number, digits = 2) {
  const signal = value > 0 ? "+" : "";
  return `${signal}${formatNumber(value, digits)}%`;
}

function formatPontosPercentuais(value: number, digits = 2) {
  const signal = value > 0 ? "+" : "";
  return `${signal}${formatNumber(value, digits)} p.p.`;
}

function parseNumericValue(value: string | null | undefined) {
  if (!value) return 0;

  const sanitized = value
    .replace(/[R$\s]/g, "")
    .replace("tri", "")
    .replace(/\./g, "")
    .replace(",", ".")
    .replace(/[^\d.-]/g, "");

  const parsed = Number.parseFloat(sanitized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getLastValue(values: number[]) {
  return values[values.length - 1] ?? 0;
}

function getPreviousValue(values: number[]) {
  return values.length > 1 ? values[values.length - 2] : getLastValue(values);
}

function getFirstValue(values: number[]) {
  return values[0] ?? 0;
}

function buildChartData(values: number[]) {
  return values.map((value, index) => ({
    periodo: index === 0 ? "Mais antiga" : index === values.length - 1 ? "Mais recente" : "",
    valor: value,
  }));
}

function buildDerivedIndicators(baseIndicators: EconomicIndicator[]) {
  const byLabel = Object.fromEntries(baseIndicators.map((item) => [item.label, item]));
  const ipca = byLabel["IPCA"];
  const pib = byLabel["PIB"];
  const selic = byLabel["SELIC"];
  const cambio = byLabel["Câmbio"];
  const desemprego = byLabel["Desemprego"];

  const derived: EconomicIndicator[] = [];

  if (ipca) {
    const currentMonthly = getLastValue(ipca.grafico);
    const prevMonthly = getPreviousValue(ipca.grafico);
    const trend = currentMonthly - getFirstValue(ipca.grafico);

    derived.push({
      id: 1001,
      label: "IPCA mensal",
      icone: "🧺",
      atual: formatPercent(currentMonthly),
      ano: ipca.atual,
      cinco: null,
      variacao: formatPontosPercentuais(currentMonthly - prevMonthly),
      grafico: ipca.grafico,
      explicacao:
        "Mostra a inflação do último mês. Ele ajuda a ver pressões de preços mais imediatas do que o acumulado de 12 meses.",
      impacto:
        "Quando sobe rápido, o custo de vida piora logo. Quando desacelera, o orçamento das famílias ganha algum fôlego.",
      previsao: "Derivado da série oficial do IBGE",
      previsaoDetalhada:
        "Leitura automática do mês mais recente da série oficial do IBGE. Este card ajuda a enxergar o pulso curto da inflação.",
      alerta: currentMonthly >= 0.6 ? "Pressão mensal elevada" : null,
      detalhe:
        "Card derivado da mesma série oficial do IBGE usada no indicador principal de inflação.",
      atualizadoEm: ipca.atualizadoEm,
      fonte: ipca.fonte,
      analiseIA: {
        resumo:
          `A inflação do mês mais recente ficou em ${formatPercent(currentMonthly)}. ` +
          "Isso mostra se a pressão de preços está acelerando ou perdendo força agora, sem esperar o acumulado anual.",
        positivo:
          "Quando a leitura mensal vem mais baixa, aumenta a chance de alívio no custo de vida e melhora a previsibilidade para consumo e investimento.",
        negativo:
          "Quando a leitura mensal sobe demais, a percepção é de pressão imediata em alimentos, serviços e outros itens essenciais.",
      },
    });

    derived.push({
      id: 1002,
      label: "Tendência da inflação",
      icone: "🌡️",
      atual: formatPontosPercentuais(trend),
      ano: ipca.atual,
      cinco: null,
      variacao: ipca.variacao,
      grafico: ipca.grafico,
      explicacao:
        "Compara a leitura mais recente da inflação mensal com a mais antiga do gráfico exibido para mostrar a direção recente.",
      impacto:
        "Ajuda a perceber se a inflação está ganhando tração ou desacelerando ao longo das últimas divulgações.",
      previsao: "Derivado da série oficial do IBGE",
      previsaoDetalhada:
        "Leitura automática da direção recente da inflação, comparando o começo e o fim da série oficial mostrada no gráfico.",
      alerta: trend > 0 ? "Inflação recente acelerou" : null,
      detalhe:
        "A direção da inflação foi calculada a partir das últimas leituras oficiais do IBGE já exibidas no card principal.",
      atualizadoEm: ipca.atualizadoEm,
      fonte: ipca.fonte,
      analiseIA: {
        resumo:
          `Nas leituras recentes, a inflação mensal variou ${formatPontosPercentuais(trend)} entre o início e o fim da série mostrada. ` +
          "Isso ajuda a perceber a direção do custo de vida no curtíssimo prazo.",
        positivo:
          "Quando essa tendência cede, o país ganha um ambiente melhor para renda real, planejamento e possível queda de juros no futuro.",
        negativo:
          "Quando a tendência sobe, cresce o risco de repasse para preços e de manutenção de juros altos por mais tempo.",
      },
    });
  }

  if (pib) {
    const growth = parseNumericValue(pib.ano);
    const trend = getLastValue(pib.grafico) - getFirstValue(pib.grafico);

    derived.push({
      id: 1003,
      label: "PIB crescimento",
      icone: "🏗️",
      atual: formatPercent(growth),
      ano: pib.atual,
      cinco: null,
      variacao: pib.variacao,
      grafico: pib.grafico,
      explicacao:
        "Mostra o ritmo de crescimento acumulado do PIB. É uma leitura mais direta do fôlego da atividade econômica.",
      impacto:
        "Crescimento sustentado tende a ajudar emprego, arrecadação e investimento. Ritmo fraco indica menor tração da economia.",
      previsao: "Derivado da série oficial do IBGE",
      previsaoDetalhada:
        "Leitura automática do crescimento acumulado do PIB a partir da base oficial do IBGE usada no card principal.",
      alerta: growth < 1.5 ? "Crescimento moderado" : null,
      detalhe:
        "Card derivado do campo de crescimento oficial já trazido pelo indicador principal de PIB.",
      atualizadoEm: pib.atualizadoEm,
      fonte: pib.fonte,
      analiseIA: {
        resumo:
          `O crescimento acumulado mais recente do PIB está em ${formatPercent(growth)}. ` +
          "Esse número mostra se a economia está conseguindo expandir produção, renda e arrecadação de forma consistente.",
        positivo:
          "Quando o crescimento é sólido, há mais espaço para geração de empregos, aumento de renda e melhoria da confiança empresarial.",
        negativo:
          "Quando o ritmo perde força, a economia tende a girar mais devagar e isso pode aparecer em investimento menor e consumo mais fraco.",
      },
    });

    derived.push({
      id: 1004,
      label: "Ritmo do PIB",
      icone: "📉",
      atual: formatPontosPercentuais(trend),
      ano: pib.atual,
      cinco: null,
      variacao: pib.variacao,
      grafico: pib.grafico,
      explicacao:
        "Compara o início e o fim da série recente do PIB para mostrar se a atividade vem acelerando ou desacelerando.",
      impacto:
        "Ajuda a enxergar a direção do crescimento, e não apenas o valor pontual mais recente.",
      previsao: "Derivado da série oficial do IBGE",
      previsaoDetalhada:
        "Leitura automática da direção recente do PIB com base nas últimas leituras oficiais da série mostrada no gráfico.",
      alerta: trend < 0 ? "Atividade perdeu ritmo" : null,
      detalhe:
        "O cálculo usa as leituras oficiais mais recentes do gráfico de PIB para mostrar a direção da atividade econômica.",
      atualizadoEm: pib.atualizadoEm,
      fonte: pib.fonte,
      analiseIA: {
        resumo:
          `O ritmo recente do PIB mudou ${formatPontosPercentuais(trend)} entre o início e o fim da série exibida. ` +
          "Isso ajuda a ver se a economia está ganhando ou perdendo tração.",
        positivo:
          "Quando o ritmo melhora, o país tende a entrar em um ciclo melhor para emprego, renda e investimento privado.",
        negativo:
          "Quando o ritmo enfraquece, cresce a chance de a economia continuar andando de lado mesmo com números absolutos altos.",
      },
    });
  }

  if (selic && ipca) {
    const jurosNominais = parseNumericValue(selic.atual);
    const inflacao12m = parseNumericValue(ipca.atual);
    const jurosReais = jurosNominais - inflacao12m;

    derived.push({
      id: 1005,
      label: "Juro real estimado",
      icone: "🏦",
      atual: formatPercent(jurosReais),
      ano: selic.atual,
      cinco: ipca.atual,
      variacao: formatPontosPercentuais(jurosReais),
      grafico: [],
      explicacao:
        "É uma conta simples entre Selic e inflação em 12 meses. Ajuda a entender quão apertada está a política monetária.",
      impacto:
        "Juro real muito alto ajuda a conter inflação, mas pesa no crédito e na atividade. Juro real mais baixo tende a aliviar a economia.",
      previsao: "Derivado de Banco Central + IBGE",
      previsaoDetalhada:
        "Leitura automática construída a partir de dois dados oficiais: Selic do Banco Central e IPCA em 12 meses do IBGE.",
      alerta: jurosReais >= 8 ? "Aperto monetário forte" : null,
      detalhe:
        "Este card cruza duas fontes oficiais para mostrar o tamanho aproximado do juro acima da inflação.",
      atualizadoEm: selic.atualizadoEm ?? ipca.atualizadoEm,
      fonte: selic.fonte,
      analiseIA: {
        resumo:
          `O juro real estimado está em ${formatPercent(jurosReais)}, resultado da diferença entre a Selic e a inflação acumulada em 12 meses. ` +
          "Ele é uma boa referência para saber se a economia está sob aperto monetário forte.",
        positivo:
          "Quando esse juro está alto, ele pode ajudar a frear a inflação e dar mais segurança para quem investe em renda fixa.",
        negativo:
          "Quando sobe demais, ele encarece o crédito, segura investimentos e pode deixar a economia travada por mais tempo.",
      },
    });
  }

  if (cambio) {
    const change = getLastValue(cambio.grafico) - getFirstValue(cambio.grafico);
    const first = getFirstValue(cambio.grafico);
    const changePercent = first === 0 ? 0 : (change / first) * 100;

    derived.push({
      id: 1006,
      label: "Tendência do dólar",
      icone: "💵",
      atual: formatSignedPercent(changePercent),
      ano: cambio.atual,
      cinco: null,
      variacao: cambio.variacao,
      grafico: cambio.grafico,
      explicacao:
        "Resume a direção recente do dólar a partir das últimas leituras oficiais do Banco Central mostradas no gráfico.",
      impacto:
        "Movimentos persistentes do dólar afetam inflação, custo de insumos, viagens e confiança do mercado.",
      previsao: "Derivado da série oficial do Banco Central",
      previsaoDetalhada:
        "Leitura automática da tendência cambial recente usando a própria série oficial exibida no indicador de câmbio.",
      alerta: changePercent >= 2 ? "Dólar ganhou força" : null,
      detalhe:
        "A tendência compara o começo e o fim da série cambial oficial mostrada no card principal.",
      atualizadoEm: cambio.atualizadoEm,
      fonte: cambio.fonte,
      analiseIA: {
        resumo:
          `Nas leituras recentes, o dólar variou ${formatSignedPercent(changePercent)} entre o início e o fim da série exibida. ` +
          "Isso ajuda a ver se há pressão cambial acumulando no curto prazo.",
        positivo:
          "Quando o dólar perde força, a inflação tende a encontrar menos pressão em itens importados e combustíveis.",
        negativo:
          "Quando o dólar sobe em sequência, o custo da economia aumenta e a percepção de risco costuma piorar.",
      },
    });
  }

  if (desemprego) {
    const change = getLastValue(desemprego.grafico) - getFirstValue(desemprego.grafico);

    derived.push({
      id: 1007,
      label: "Tendência do desemprego",
      icone: "👷",
      atual: formatPontosPercentuais(change),
      ano: desemprego.atual,
      cinco: null,
      variacao: desemprego.variacao,
      grafico: desemprego.grafico,
      explicacao:
        "Compara o início e o fim da série recente do desemprego para mostrar se o mercado de trabalho está melhorando ou piorando.",
      impacto:
        "É uma leitura rápida para entender se a renda das famílias pode ganhar fôlego ou perder tração nos próximos meses.",
      previsao: "Derivado da série oficial do IBGE",
      previsaoDetalhada:
        "Leitura automática da direção recente da desocupação usando a própria série oficial mostrada no indicador principal.",
      alerta: change > 0 ? "Mercado de trabalho perdeu força" : null,
      detalhe:
        "O cálculo usa a série oficial do IBGE já exibida no card de desemprego para indicar a direção recente.",
      atualizadoEm: desemprego.atualizadoEm,
      fonte: desemprego.fonte,
      analiseIA: {
        resumo:
          `A série recente do desemprego mudou ${formatPontosPercentuais(change)} entre o começo e o fim das leituras mostradas. ` +
          "Isso ajuda a entender se o mercado de trabalho está melhorando ou perdendo fôlego.",
        positivo:
          "Quando a tendência cai, aumenta a chance de mais renda circulando na economia e melhora do consumo das famílias.",
        negativo:
          "Quando a tendência sobe, a demanda tende a perder força e o humor econômico das famílias costuma piorar.",
      },
    });
  }

  return derived;
}

function buildPanorama(indicadores: EconomicIndicator[]): Panorama | null {
  if (indicadores.length === 0) return null;

  const byLabel = Object.fromEntries(indicadores.map((item) => [item.label, item]));
  const ipca = parseNumericValue(byLabel["IPCA"]?.atual);
  const pibCrescimento = parseNumericValue(byLabel["PIB crescimento"]?.atual || byLabel["PIB"]?.ano);
  const selic = parseNumericValue(byLabel["SELIC"]?.atual);
  const cambio = parseNumericValue(byLabel["Câmbio"]?.atual);
  const desemprego = parseNumericValue(byLabel["Desemprego"]?.atual);
  const ritmoPib = parseNumericValue(byLabel["Ritmo do PIB"]?.atual);
  const tendenciaDesemprego = parseNumericValue(byLabel["Tendência do desemprego"]?.atual);

  const pontosFortes: string[] = [];
  const pontosAtencao: string[] = [];

  if (ipca <= 4.5) {
    pontosFortes.push("A inflação acumulada está em nível mais administrável.");
  } else {
    pontosAtencao.push("A inflação segue acima de uma zona confortável.");
  }

  if (pibCrescimento >= 2) {
    pontosFortes.push("O PIB ainda mostra crescimento relevante.");
  } else {
    pontosAtencao.push("O crescimento do PIB está fraco ou moderado.");
  }

  if (desemprego <= 7) {
    pontosFortes.push("O mercado de trabalho segue relativamente resiliente.");
  } else {
    pontosAtencao.push("O desemprego segue alto para a realidade brasileira.");
  }

  if (selic >= 12) {
    pontosAtencao.push("Os juros continuam muito altos e seguram a economia.");
  } else {
    pontosFortes.push("Os juros já pesam menos sobre crédito e investimento.");
  }

  if (cambio >= 5.4) {
    pontosAtencao.push("O câmbio segue pressionado e pode contaminar preços.");
  } else {
    pontosFortes.push("O câmbio está sob controle relativo no curto prazo.");
  }

  if (ritmoPib < 0) {
    pontosAtencao.push("O ritmo recente do PIB perdeu força.");
  }

  if (tendenciaDesemprego > 0) {
    pontosAtencao.push("A tendência recente do desemprego piorou.");
  }

  const status = pontosAtencao.length > pontosFortes.length ? "atencao" : "positivo";
  const titulo =
    status === "positivo"
      ? "O Brasil mostra sinais mistos, mas ainda está em trajetória administrável."
      : "O Brasil precisa de atenção extra porque o cenário ainda está apertado.";

  const resumo =
    status === "positivo"
      ? "O quadro geral combina inflação mais comportada e mercado de trabalho ainda firme, mas com juros altos e perda de ritmo na atividade."
      : "O quadro geral mistura crescimento perdendo força, juros muito altos e risco de desaceleração, mesmo com alguns pontos de resiliência.";

  const recomendacao =
    status === "positivo"
      ? "O país parece no caminho certo em alguns fundamentos, mas precisa continuar reduzindo pressões inflacionárias e criar espaço para juros menores sem perder credibilidade."
      : "O país precisa ganhar tração em atividade e renda sem reacender inflação. Para o cidadão, isso significa acompanhar emprego, preços e custo do crédito com atenção.";

  return {
    titulo,
    status,
    resumo,
    pontosFortes,
    pontosAtencao,
    recomendacao,
  };
}

export default function Economia() {
  const [indicadoresBase, setIndicadoresBase] = useState<EconomicIndicator[]>([]);
  const [selected, setSelected] = useState<EconomicIndicator | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadIndicadores() {
      try {
        const response = await fetch("/api/indicadores");
        if (!response.ok) {
          throw new Error("Nao foi possivel carregar os indicadores.");
        }

        const data = (await response.json()) as EconomicIndicator[];
        if (active) {
          setIndicadoresBase(Array.isArray(data) ? data : []);
          setError(null);
        }
      } catch (_error) {
        if (active) {
          setIndicadoresBase([]);
          setError("Nao foi possivel carregar os indicadores oficiais agora.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadIndicadores();
    const intervalId = window.setInterval(() => {
      void loadIndicadores();
    }, REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const indicadores = useMemo(() => {
    const derivados = buildDerivedIndicators(indicadoresBase);
    return [...indicadoresBase, ...derivados];
  }, [indicadoresBase]);

  const panorama = useMemo(() => buildPanorama(indicadores), [indicadores]);
  const chartData = useMemo(
    () => (selected ? buildChartData(selected.grafico) : []),
    [selected],
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28">
        <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
          <div className="mb-8 max-w-3xl">
            <h1 className="mb-4 text-4xl font-bold md:text-5xl">Economia</h1>
            <p className="text-lg text-muted-foreground">
              Indicadores oficiais do IBGE e do Banco Central, revalidados a cada 3
              horas, com leitura automatica para ajudar a entender o que esta bom,
              ruim e para onde o Brasil parece estar indo.
            </p>
          </div>

          {panorama ? (
            <Card
              className={`mb-8 border-2 p-6 ${
                panorama.status === "positivo"
                  ? "border-emerald-500/40 bg-emerald-50 text-slate-950 dark:bg-emerald-950/20 dark:text-slate-50"
                  : "border-amber-500/40 bg-amber-50 text-slate-950 dark:bg-amber-950/20 dark:text-slate-50"
              }`}
            >
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold uppercase tracking-[0.25em]">
                    Visao geral do Brasil
                  </div>
                  <h2 className="mt-2 text-2xl font-bold">{panorama.titulo}</h2>
                </div>
                <Badge
                  className={
                    panorama.status === "positivo"
                      ? "bg-emerald-700 text-white hover:bg-emerald-700"
                      : "bg-amber-700 text-white hover:bg-amber-700"
                  }
                >
                  {panorama.status === "positivo" ? "Trajetoria mista" : "Pede atencao"}
                </Badge>
              </div>

              <p className="mb-5 text-base leading-7">{panorama.resumo}</p>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-emerald-600/20 bg-white/75 p-4 dark:bg-black/20">
                  <h3 className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-emerald-800 dark:text-emerald-300">
                    Pontos fortes
                  </h3>
                  <div className="space-y-2 text-sm leading-6 text-slate-900 dark:text-slate-100">
                    {panorama.pontosFortes.map((item) => (
                      <p key={item}>{item}</p>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-600/20 bg-white/75 p-4 dark:bg-black/20">
                  <h3 className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-amber-800 dark:text-amber-300">
                    Pontos de atencao
                  </h3>
                  <div className="space-y-2 text-sm leading-6 text-slate-900 dark:text-slate-100">
                    {panorama.pontosAtencao.map((item) => (
                      <p key={item}>{item}</p>
                    ))}
                  </div>
                </div>
              </div>

              <Separator className="my-5 bg-black/10 dark:bg-white/10" />

              <p className="text-sm leading-7 text-slate-900 dark:text-slate-100">
                <strong>Leitura automatica:</strong> {panorama.recomendacao}
              </p>
            </Card>
          ) : null}

          {loading ? (
            <Card className="mb-8 p-6 text-sm text-muted-foreground">
              Carregando indicadores oficiais...
            </Card>
          ) : null}

          {error ? (
            <Card className="mb-8 border-destructive/40 p-6 text-sm text-destructive">
              {error}
            </Card>
          ) : null}

          <div className="mb-12 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {indicadores.map((ind) => (
              <Card
                key={ind.id}
                className="cursor-pointer border-border/60 p-6 transition hover:border-primary/40 hover:bg-muted/30"
                onClick={() => {
                  setSelected(ind);
                  setOpen(true);
                }}
              >
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-3xl">{ind.icone}</div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold">{ind.label}</h2>
                      <Badge variant="outline" className="text-[10px] uppercase tracking-[0.2em]">
                        {getIndicatorFrequency(ind.label)}
                      </Badge>
                    </div>
                  </div>
                  {ind.alerta ? <Badge variant="destructive">{ind.alerta}</Badge> : null}
                </div>

                <div className="mb-2 text-3xl font-bold">{ind.atual ?? "N/D"}</div>
                <div className="mb-4 text-sm text-muted-foreground">
                  Variacao recente: {ind.variacao ?? "N/D"}
                </div>
                <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
                  {ind.explicacao}
                </p>

                <div className="flex flex-wrap gap-2">
                  {ind.previsao ? <Badge variant="outline">{ind.previsao}</Badge> : null}
                  {ind.fonte ? <Badge variant="secondary">{ind.fonte.nome}</Badge> : null}
                </div>

                {ind.atualizadoEm ? (
                  <div className="mt-4 text-xs text-muted-foreground">
                    Atualizado em{" "}
                    {new Date(ind.atualizadoEm).toLocaleString("pt-BR")}
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        </section>
      </main>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-3 text-2xl">
                  <span className="text-3xl">{selected.icone}</span>
                  <span>{selected.label}</span>
                  <Badge variant="outline" className="text-[10px] uppercase tracking-[0.2em]">
                    {getIndicatorFrequency(selected.label)}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-sm leading-relaxed">
                  {selected.detalhe ?? selected.explicacao}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 md:grid-cols-2">
                <Card className="p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                    Valor atual
                  </div>
                  <div className="mt-2 text-3xl font-bold">{selected.atual ?? "N/D"}</div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                    Variacao recente
                  </div>
                  <div className="mt-2 text-3xl font-bold">
                    {selected.variacao ?? "N/D"}
                  </div>
                </Card>
              </div>

              {chartData.length > 0 ? (
                <Card className="p-4">
                  <div className="mb-4 text-sm font-medium text-foreground">
                    Serie recente oficial
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <XAxis dataKey="periodo" tickLine={false} axisLine={false} />
                        <YAxis tickLine={false} axisLine={false} width={48} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="valor"
                          stroke="hsl(var(--primary))"
                          strokeWidth={3}
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    O gráfico vai da leitura mais antiga para a mais recente. Os pontos
                    intermediarios foram simplificados para melhorar a leitura.
                  </p>
                </Card>
              ) : null}

              <Card className="border-2 border-slate-300 bg-slate-50 p-5 text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50">
                <h3 className="mb-3 text-lg font-semibold">Leitura automatica</h3>
                <p className="whitespace-pre-line text-sm leading-7">
                  {selected.analiseIA.resumo}
                </p>
              </Card>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border-2 border-emerald-500/50 bg-emerald-100 p-5 text-slate-950 dark:bg-emerald-950/30 dark:text-slate-50">
                  <div className="mb-2 text-base font-bold text-emerald-900 dark:text-emerald-300">
                    Impacto positivo
                  </div>
                  <p className="text-sm leading-7">{selected.analiseIA.positivo}</p>
                </div>
                <div className="rounded-xl border-2 border-rose-500/50 bg-rose-100 p-5 text-slate-950 dark:bg-rose-950/30 dark:text-slate-50">
                  <div className="mb-2 text-base font-bold text-rose-900 dark:text-rose-300">
                    Impacto negativo
                  </div>
                  <p className="text-sm leading-7">{selected.analiseIA.negativo}</p>
                </div>
              </div>

              <Card className="p-5">
                <h3 className="mb-3 text-lg font-semibold">Fonte oficial</h3>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>
                    <strong className="text-foreground">Origem:</strong>{" "}
                    {selected.fonte?.nome ?? "Nao informada"}
                  </p>
                  {selected.fonte?.link ? (
                    <p>
                      <strong className="text-foreground">Link:</strong>{" "}
                      <a
                        className="underline underline-offset-4"
                        href={selected.fonte.link}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir consulta oficial
                      </a>
                    </p>
                  ) : null}
                  {selected.fonte?.calculo ? (
                    <p>
                      <strong className="text-foreground">Calculo:</strong>{" "}
                      {selected.fonte.calculo}
                    </p>
                  ) : null}
                  {selected.fonte?.tratamento ? (
                    <p>
                      <strong className="text-foreground">Tratamento:</strong>{" "}
                      {selected.fonte.tratamento}
                    </p>
                  ) : null}
                  {selected.atualizadoEm ? (
                    <p>
                      <strong className="text-foreground">Ultima atualizacao:</strong>{" "}
                      {new Date(selected.atualizadoEm).toLocaleString("pt-BR")}
                    </p>
                  ) : null}
                </div>
              </Card>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <footer className="mt-12 border-t border-border/30 bg-background py-12 text-center text-xs text-muted-foreground md:py-16">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <p>© 2024 TRANSPARENCIA BRASIL. O PODER DO CONTROLE SOCIAL.</p>
        </div>
      </footer>
    </div>
  );
}
