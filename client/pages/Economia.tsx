import { safeHref } from "@shared/safe-url";
import { formatDateTimeBR } from "@/lib/format";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  RefreshCw,
  ExternalLink,
  BookOpen,
  Lightbulb,
  CalendarClock,
} from "lucide-react";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  EconomyResponse,
  EconomySeries,
  EconomyReport,
  PolicyProposal,
} from "@shared/economy";
import { economyChange, formatEconomyValue } from "@shared/economy";
const frequency = {
  daily: "Diária · dias observados",
  monthly: "Mensal",
  quarterly: "Trimestral",
  "rolling-quarter": "Trimestre móvel",
};
const date = (value: string | null | undefined) =>
  value
    ? new Date(
        value.length === 10 ? `${value}T12:00:00` : value,
      ).toLocaleString("pt-BR", {
        dateStyle: "short",
        ...(value.length === 10 ? {} : { timeStyle: "short" }),
      })
    : "Não informada";
function Change({ series }: { series: EconomySeries }) {
  const change = economyChange(series);
  if (!change)
    return (
      <p className="text-sm text-muted-foreground">Comparação indisponível</p>
    );
  const Icon =
    change.value > 0 ? ArrowUpRight : change.value < 0 ? ArrowDownRight : Minus;
  return (
    <div>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {change.value > 0 ? "+" : ""}
        {change.value.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}{" "}
        {change.unit}
        <span className="sr-only"> contra a observação anterior</span>
      </p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        {series.id === "gdpValue"
          ? "Variação nominal contra o trimestre anterior; não é crescimento real."
          : "Contra a observação anterior da mesma série."}
      </p>
    </div>
  );
}
function IndicatorDetails({ series }: { series: EconomySeries }) {
  const points = series.points;
  const last = points[points.length - 1];
  return (
    <div className="space-y-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="border-border bg-secondary/30 p-5">
          <p className="text-sm text-muted-foreground">
            Última observação disponível
          </p>
          <p className="mt-2 text-3xl font-bold text-primary">
            {last
              ? formatEconomyValue(last.value, series.unit)
              : "Não disponível"}
          </p>
          <p className="mt-2 font-medium">
            {last?.label || "Sem período integrado"}
          </p>
        </Card>
        <Card className="space-y-3 border-border p-5">
          <p className="font-semibold">Comparação correta</p>
          <Change series={series} />
          <p className="text-sm leading-6 text-muted-foreground">
            {series.comparison}
          </p>
        </Card>
      </div>
      <section>
        <h3 className="text-lg font-semibold">O que mede</h3>
        <p className="mt-2 leading-7 text-muted-foreground">
          {series.description}
        </p>
      </section>
      <section>
        <h3 className="text-lg font-semibold">Como pode afetar o dia a dia</h3>
        <p className="mt-2 leading-7 text-muted-foreground">{series.impact}</p>
      </section>
      <section className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Histórico observado</h3>
          <span className="text-sm text-muted-foreground">
            {series.unit === "percent"
              ? "Percentual"
              : series.unit === "brl"
                ? "R$ por US$"
                : "R$ trilhões"}{" "}
            · {frequency[series.frequency]}
          </span>
        </div>
        {points.length > 0 ? (
          <div className="h-56 sm:h-64 min-w-0 rounded-2xl border border-border bg-secondary/15 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={points}
                margin={{ top: 16, right: 12, left: -8, bottom: 10 }}
              >
                <CartesianGrid
                  stroke="hsl(var(--border))"
                  strokeDasharray="4 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  minTickGap={55}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  width={55}
                  domain={[(min: number) => Math.min(0, min), "auto"]}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                  tickFormatter={(value: number) =>
                    (series.unit === "million-brl"
                      ? value / 1000000
                      : value
                    ).toLocaleString("pt-BR", { maximumFractionDigits: 2 })
                  }
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  labelStyle={{ color: "hsl(var(--foreground))" }}
                  contentStyle={{
                    background: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 12,
                    color: "hsl(var(--foreground))",
                  }}
                  formatter={(value: number) => [
                    formatEconomyValue(value, series.unit),
                    "Observado",
                  ]}
                />
                <Line
                  dataKey="value"
                  name="Observado"
                  stroke="hsl(var(--primary))"
                  strokeWidth={3}
                  dot={points.length < 15}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-border p-6">
            A série não pôde ser consultada. Não substituímos dados ausentes por
            zero.
          </p>
        )}
        <details className="mt-4 rounded-xl border border-border p-4">
          <summary className="cursor-pointer font-semibold">
            Ver valores e períodos em tabela
          </summary>
          <div className="mt-3 max-h-72 overflow-auto">
            <table className="w-full text-left text-base">
              <caption className="sr-only">
                Observações de {series.label}
              </caption>
              <thead>
                <tr className="border-b border-border">
                  <th className="py-3">Período</th>
                  <th className="py-3 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.period} className="border-b border-border/50">
                    <td className="py-3">{point.label}</td>
                    <td className="py-3 text-right font-medium">
                      {formatEconomyValue(point.value, series.unit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <section className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
        <h3 className="text-lg font-semibold">Limites da interpretação</h3>
        <p className="mt-2 leading-7 text-muted-foreground">{series.limits}</p>
        {series.id === "exchange" && (
          <p className="mt-3 text-sm font-medium leading-6 text-amber-200">
            Esta é a referência oficial do BCB, não uma cotação em tempo real.
            Uma cotação de mercado exibida por outro serviço pode variar por
            horário, provedor e tipo de preço.
          </p>
        )}
      </section>
      <section className="space-y-3 border-t border-border pt-5">
        <h3 className="text-lg font-semibold">Fonte, método e atualidade</h3>
        <p className="leading-7">{series.source.method}</p>
        <dl className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-2">
          <div>
            <dt>Última coleta bem-sucedida</dt>
            <dd className="mt-1 text-foreground">{date(series.collectedAt)}</dd>
          </div>
          <div>
            <dt>Última tentativa de consulta</dt>
            <dd className="mt-1 text-foreground">{date(series.checkedAt)}</dd>
          </div>
        </dl>
        <p className="text-sm leading-6 text-muted-foreground">
          A data de publicação não é fornecida por esta consulta. O período do
          dado é diferente da data da coleta. Séries mensais e trimestrais não
          ganham uma nova observação a cada dia.
        </p>
        {series.lastError && (
          <p role="status" className="text-sm text-amber-200">
            A consulta mais recente falhou; uma observação anterior pode ter
            sido preservada.
          </p>
        )}
        <a
          href={safeHref(series.source.url)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center gap-2 font-semibold text-primary underline underline-offset-4"
        >
          {series.source.name}
          <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      </section>
    </div>
  );
}
function Proposal({
  proposal,
  report,
}: {
  proposal: PolicyProposal;
  report: EconomyReport;
}) {
  const evidence = report.inputs.filter((series) =>
    proposal.evidenceIds.includes(series.id),
  );
  return (
    <Card className="min-w-0 space-y-5 border-border p-6">
      <div>
        <p className="text-sm font-semibold text-primary">
          Hipótese para avaliação
        </p>
        <h3 className="mt-2 text-xl font-bold leading-8">{proposal.title}</h3>
      </div>
      <div>
        <h4 className="font-semibold">O que fazer</h4>
        <p className="mt-2 leading-7 text-muted-foreground">
          {proposal.action}
        </p>
      </div>
      <div>
        <h4 className="font-semibold">Por que considerar</h4>
        <p className="mt-2 leading-7 text-muted-foreground">{proposal.why}</p>
      </div>
      <div className="space-y-2 rounded-xl bg-secondary/30 p-4">
        <h4 className="text-sm font-semibold">Dados usados nesta edição</h4>
        {evidence.map((series) => {
          const last = series.points[series.points.length - 1];
          return (
            <a
              key={series.id}
              href={safeHref(series.source.url)}
              target="_blank"
              rel="noopener noreferrer"
              className="block min-h-11 py-2 text-sm leading-6 text-primary underline underline-offset-4"
            >
              {series.shortLabel}:{" "}
              {last
                ? formatEconomyValue(last.value, series.unit)
                : "Não disponível"}{" "}
              · {last?.label}
            </a>
          );
        })}
      </div>
      <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer font-semibold leading-7">
          Custos, riscos, alternativas e avaliação
        </summary>
        <div className="mt-4 space-y-5 text-base leading-7">
          <div>
            <h4 className="font-semibold">
              Responsabilidade e horizonte a validar
            </h4>
            <p className="text-muted-foreground">
              {proposal.authority} {proposal.horizon}
            </p>
          </div>
          <div>
            <h4 className="font-semibold">Custo e financiamento</h4>
            <p className="text-muted-foreground">{proposal.cost}</p>
          </div>
          <div>
            <h4 className="font-semibold">Riscos</h4>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              {proposal.risks.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold">Alternativa</h4>
            <p className="text-muted-foreground">{proposal.alternative}</p>
          </div>
          <div>
            <h4 className="font-semibold">
              Quem ganha e quem pode arcar com custos
            </h4>
            <p className="text-muted-foreground">{proposal.distribution}</p>
          </div>
          <div>
            <h4 className="font-semibold">Como avaliar se funcionou</h4>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              {proposal.metrics.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold">O que ainda falta medir</h4>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              {proposal.missingEvidence.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>
    </Card>
  );
}
export default function Economia() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [group, setGroup] = useState("all");
  const [edition, setEdition] = useState("");
  const query = useQuery({
    queryKey: ["economy-dashboard-v2", edition],
    queryFn: async ({ signal }) => {
      const response = await fetch(
        `/api/economia${edition ? `?edition=${encodeURIComponent(edition)}` : ""}`,
        {
          signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        },
      );
      if (!response.ok)
        throw new Error("Não foi possível consultar a economia.");
      return response.json() as Promise<EconomyResponse>;
    },
    staleTime: 60000,
    refetchInterval: 60000,
    retry: false,
  });
  const newsQuery = useQuery({
    queryKey: ["economy-news-context"],
    queryFn: async () => {
      const response = await fetch("/api/economia/noticias");
      if (!response.ok) throw new Error("Notícias indisponíveis");
      return response.json() as Promise<{ items: Array<{ title: string; url: string; domain: string; publishedAt: string | null }> }>;
    },
    staleTime: 15 * 60 * 1000,
    retry: false,
  });
  const marketQuery = useQuery({
    queryKey: ["economy-market-dollar"],
    queryFn: async () => {
      const response = await fetch("/api/economia/mercado");
      if (!response.ok) throw new Error("Cotação indisponível");
      return response.json() as Promise<{ quote: { value: number; observedAt: string; source: string; delayed: boolean }; disclaimer: string }>;
    },
    staleTime: 60000,
    refetchInterval: 60000,
    retry: false,
  });
  const data = query.data;
  const selected =
    data?.series.find((series) => series.id === selectedId) || null;
  const report = data?.report;
  const filtered = (data?.series || []).filter(
    (series) =>
      group === "all" ||
      (group === "prices"
        ? ["ipca12", "ipcaMonth", "selic", "exchange"].includes(series.id)
        : ["gdpGrowth", "gdpValue", "unemployment"].includes(series.id)),
  );
  const available =
    data?.series.filter((series) => series.points.length && !series.isStale)
      .length || 0;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main
        id="main-content"
        className="mx-auto max-w-[1536px] space-y-12 px-4 pb-16 pt-28 md:px-6"
      >
        <section className="home-hero rounded-3xl border border-border p-4 sm:p-6 md:p-10">
          <div className="mb-5 flex items-center gap-2 text-primary">
            <Activity className="h-5 w-5" aria-hidden />
            Observatório econômico
          </div>
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,0.6fr)]">
            <div>
              <h1 className="max-w-3xl text-3xl font-extrabold leading-tight sm:text-4xl md:text-5xl">
                A economia brasileira,
                <br />
                <span className="text-primary">com dados e contexto.</span>
              </h1>
              <p className="mt-5 max-w-3xl text-lg leading-8 text-muted-foreground">
                Entenda os indicadores, confira as fontes e explore propostas de
                políticas públicas com razões, riscos e critérios de avaliação.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild>
                  <a href="#economy-indicators">
                    Ver indicadores
                    <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                  </a>
                </Button>
                <Button asChild variant="outline">
                  <a href="#economy-plans">Explorar propostas</a>
                </Button>
              </div>
            </div>
            <Card className="space-y-4 self-center border-primary/20 bg-card/70 p-6">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <CalendarClock className="h-4 w-4" aria-hidden />
                Cobertura desta consulta
              </div>
              <p className="text-3xl font-bold">
                {query.isPending
                  ? "Consultando…"
                  : query.isError
                    ? "Consulta indisponível"
                    : `${available} de ${data?.series.length || 0} séries`}
              </p>
              <p className="leading-7 text-muted-foreground">
                IBGE e Banco Central. Referências diárias, mensais e
                trimestrais, cada uma no seu período.
              </p>
              <p className="border-t border-border pt-3 text-sm leading-6 text-muted-foreground">
                Consulta das fontes a cada três horas, com o servidor ativo.
                Edição analítica diária, sem inventar novas observações.
              </p>
            </Card>
          </div>
        </section>
        {marketQuery.data?.quote && (
          <section className="rounded-2xl border border-amber-300/30 bg-amber-200/5 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Mercado agora · indicativo</p>
                <p className="mt-2 text-2xl font-bold sm:text-3xl">US$ 1 = R$ {marketQuery.data.quote.value.toFixed(4).replace(".", ",")}</p>
              </div>
              <span className="text-sm text-muted-foreground">{marketQuery.data.quote.source} · {formatDateTimeBR(marketQuery.data.quote.observedAt)}</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{marketQuery.data.disclaimer}</p>
          </section>
        )}
        {query.isError && (
          <Card role="alert" className="border-destructive/40 p-6">
            <h2 className="text-lg font-semibold">
              A consulta está indisponível
            </h2>
            <p className="mt-2 leading-7 text-muted-foreground">
              Não substituímos falhas por números de demonstração.
            </p>
            <Button className="mt-4" onClick={() => void query.refetch()}>
              Tentar novamente
            </Button>
          </Card>
        )}
        <section
          id="economy-indicators"
          aria-labelledby="economy-heading"
          className="scroll-mt-28 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-primary">
                Observações oficiais
              </p>
              <h2 id="economy-heading" className="mt-2 text-3xl font-bold">
                Indicadores do Brasil
              </h2>
              <p className="mt-3 leading-7 text-muted-foreground">
                A direção de uma taxa não significa, sozinha, melhora ou piora
                para toda a economia.
              </p>
            </div>
            <Button
              variant="outline"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw
                className={
                  query.isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"
                }
                aria-hidden
              />
              Consultar painel
            </Button>
          </div>
          <div
            className="flex flex-wrap gap-3"
            role="group"
            aria-label="Grupo de indicadores"
          >
            {[
              { id: "all", label: "Todos" },
              { id: "prices", label: "Preços, juros e câmbio" },
              { id: "activity", label: "Atividade e trabalho" },
            ].map((item) => (
              <Button
                key={item.id}
                variant={group === item.id ? "default" : "outline"}
                aria-pressed={group === item.id}
                onClick={() => setGroup(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {query.isPending
              ? Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-64 rounded-2xl" />
                ))
              : filtered.map((series) => {
                  const last = series.points[series.points.length - 1];
                  return (
                    <button
                      key={series.id}
                      type="button"
                      aria-label={`Ver detalhes de ${series.shortLabel}`}
                      onClick={() => setSelectedId(series.id)}
                      className="group min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6 text-left transition hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-lg font-semibold leading-7">
                          {series.shortLabel}
                        </h3>
                        <ArrowUpRight
                          className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary"
                          aria-hidden
                        />
                      </div>
                      <p className="mt-5 text-3xl font-bold tracking-tight">
                        {last
                          ? formatEconomyValue(last.value, series.unit)
                          : "Não disponível"}
                      </p>
                      <p className="mt-2 font-medium text-primary">
                        Referência:{" "}
                        {series.frequency === "rolling-quarter" && last
                          ? "trimestre encerrado em "
                          : ""}
                        {last?.label || "Sem dado integrado"}
                      </p>
                      <div className="mt-4">
                        <Change series={series} />
                      </div>
                      <p className="mt-3 text-sm leading-6 text-muted-foreground">
                        {frequency[series.frequency]}
                        {series.id === "selic" ? " · taxa ao ano" : ""}
                        {series.id === "gdpValue" ? " · valor nominal" : ""}
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-sm">
                        <span className="text-muted-foreground">
                          {series.source.name.split(" · ")[0]}
                        </span>
                        <span
                          className={
                            series.lastError || series.isStale
                              ? "text-amber-200"
                              : "text-foreground"
                          }
                        >
                          {series.lastError
                            ? "Falha na última consulta"
                            : series.isStale
                              ? "Consulta desatualizada"
                              : "Fonte consultada"}
                        </span>
                      </div>
                      <p className="mt-3 text-sm font-semibold text-primary">
                        Entender o indicador e conferir a fonte
                      </p>
                    </button>
                  );
                })}
          </div>
        </section>
        <section
          id="economy-analysis"
          aria-labelledby="daily-heading"
          className="scroll-mt-28 space-y-5"
        >
          <div className="flex items-center gap-3">
            <BookOpen className="h-6 w-6 text-primary" aria-hidden />
            <h2 id="daily-heading" className="text-3xl font-bold">
              Leitura do dia
            </h2>
          </div>
          {(data?.editionDates?.length || 0) > 0 && (
            <label className="block max-w-sm space-y-2 font-medium">
              Edição da análise
              <select
                aria-label="Edição da análise"
                value={edition}
                onChange={(event) => setEdition(event.target.value)}
                className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base"
              >
                <option value="">Última edição disponível</option>
                {data?.editionDates?.map((day) => (
                  <option key={day} value={day}>
                    {date(day)}
                  </option>
                ))}
              </select>
              <span className="block text-sm font-normal text-muted-foreground">
                Últimas trinta edições armazenadas, com o retrato de dados usado
                em cada uma.
              </span>
            </label>
          )}
          {report ? (
            <Card className="space-y-5 border-border p-4 sm:p-6 md:p-8">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="outline" className="px-3 py-2 text-sm">
                  Edição {date(report.date)}
                </Badge>
                <Badge className="px-3 py-2 text-sm" variant="secondary">
                  {report.mode === "generative"
                    ? "Propostas com IA generativa"
                    : "Análise automatizada por regras"}
                </Badge>
              </div>
              <p className="text-lg leading-8">{report.summary}</p>
              <p className="text-sm text-muted-foreground">
                O resumo acima é calculado por regras a partir dos indicadores
                {report.mode === "generative"
                  ? "; só o texto das propostas abaixo foi redigido por IA e validado estruturalmente."
                  : ", assim como as propostas abaixo."}
              </p>
              {report.mode === "rules" && (
                <p className="rounded-xl border border-border bg-secondary/30 p-4 text-base leading-7 text-muted-foreground">
                  {report.providerStatus.includes("credencial recusada") ? (
                    <>
                      A credencial do provedor de IA foi recusada nesta edição.
                      As propostas abaixo vêm de regras e critérios explícitos,
                      sem simular uma resposta de modelo. Depois de corrigir a
                      chave privada do servidor, execute{" "}
                      <code className="break-all rounded bg-background px-1.5 py-0.5 text-sm">
                        pnpm economy:refresh --force-ai
                      </code>
                      .
                    </>
                  ) : report.providerStatus.includes("não configurada") ? (
                    <>
                      A IA generativa não está configurada no servidor nesta
                      edição. As propostas abaixo vêm de regras e critérios
                      explícitos, sem simular uma resposta de modelo. Para
                      ativar, a equipe define{" "}
                      <code className="break-all rounded bg-background px-1.5 py-0.5 text-sm">
                        OPENROUTER_API_KEY
                      </code>{" "}
                      ou{" "}
                      <code className="break-all rounded bg-background px-1.5 py-0.5 text-sm">
                        GOOGLE_GEMINI_API_KEY
                      </code>{" "}
                      nas variáveis de ambiente do servidor e regenera a edição.
                    </>
                  ) : (
                    <>
                      A IA generativa não respondeu nesta edição
                      {report.providerStatus ? ` (${report.providerStatus})` : ""}.
                      As propostas abaixo vêm de regras e critérios explícitos,
                      sem simular uma resposta de modelo.
                    </>
                  )}
                </p>
              )}
              {data?.reportInputsChanged && (
                <p className="text-sm leading-7 text-amber-200">
                  Os indicadores receberam uma nova consulta após esta edição.
                  Cada proposta mantém os dados usados na geração para permitir
                  conferência.
                </p>
              )}
              <details className="rounded-xl border border-border p-4">
                <summary className="cursor-pointer py-1 font-semibold">
                  Como esta leitura foi produzida
                </summary>
                <div className="mt-4 space-y-3 leading-7 text-muted-foreground">
                  <p>
                    Geração: {date(report.generatedAt)}.{" "}
                    {report.model
                      ? `Modelo: ${report.model}.`
                      : "Sem modelo generativo nesta edição."}{" "}
                    Método: {report.methodVersion}.
                  </p>
                  <p>
                    A edição diária usa um retrato das observações disponíveis.
                    A geração automática depende de o servidor estar ativo; a
                    última edição permanece identificada pela data.
                  </p>
                  <ul className="list-disc space-y-2 pl-5">
                    {report.limitations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  {report.references.map((source) => (
                    <a
                      key={source.url}
                      className="block min-h-11 py-2 text-primary underline"
                      href={safeHref(source.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {source.title}
                    </a>
                  ))}
                </div>
              </details>
            </Card>
          ) : (
            <Card className="p-6 leading-7 text-muted-foreground">
              {query.isPending || data?.refreshing
                ? "Preparando a edição com as observações disponíveis…"
                : "Não há edição analítica disponível. A geração exige dados oficiais consultáveis."}
            </Card>
          )}
        </section>
        <section
          id="economy-plans"
          aria-labelledby="plans-heading"
          className="scroll-mt-28 space-y-6"
        >
          <div>
            <div className="mb-3 flex items-center gap-2 text-primary">
              <Lightbulb className="h-5 w-5" aria-hidden />
              Laboratório de políticas públicas
            </div>
            <h2 id="plans-heading" className="text-3xl font-bold">
              Propostas para avaliar, com as razões à vista
            </h2>
            <p className="mt-4 max-w-4xl text-lg leading-8 text-muted-foreground">
              Um ponto de partida para discutir caminhos de governo. Cada
              hipótese precisa de diagnóstico, orçamento, avaliação de
              alternativas e medição de resultados antes de virar um programa.
            </p>
          </div>
          <div className="grid gap-5 xl:grid-cols-3">
            {report?.proposals.map((proposal) => (
              <Proposal key={proposal.id} proposal={proposal} report={report} />
            ))}
          </div>
          {!report?.proposals.length && (
            <Card className="p-6 text-muted-foreground">
              Ainda não há base suficiente para apresentar propostas nesta
              edição.
            </Card>
          )}
        </section>
        <section className="space-y-5">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Contexto jornalístico</p>
            <h2 className="mt-2 text-3xl font-bold">O que está sendo noticiado</h2>
            <p className="mt-3 max-w-3xl text-base leading-7 text-muted-foreground">Notícias ajudam a explicar o ambiente, mas não substituem os indicadores oficiais.</p>
          </div>
          {newsQuery.data?.items?.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {newsQuery.data.items.map((item) => (
                <a key={item.url} href={safeHref(item.url)} target="_blank" rel="noreferrer" className="group rounded-2xl border border-border bg-card p-5 transition hover:border-primary">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {item.domain}
                    {item.publishedAt ? ` · ${formatDateTimeBR(item.publishedAt)}` : " · data não informada pela fonte"}
                  </p>
                  <h3 className="mt-3 line-clamp-4 text-lg font-semibold leading-7 group-hover:text-primary">{item.title}</h3>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm text-primary">Abrir fonte <ExternalLink className="h-4 w-4" /></span>
                </a>
              ))}
            </div>
          ) : (
            <Card className="p-5 text-muted-foreground">
              {newsQuery.isPending
                ? "Consultando o contexto jornalístico…"
                : newsQuery.isError
                  ? "Não foi possível consultar as notícias agora. Isso não afeta os indicadores oficiais acima."
                  : "Nenhuma notícia retornada pela fonte nesta consulta. Não preenchemos o espaço com conteúdo inventado."}
            </Card>
          )}
        </section>
        <footer className="border-t border-border pt-6 text-sm leading-7 text-muted-foreground">
          Fontes primárias: IBGE e Banco Central. Dados sujeitos às revisões da
          fonte. As propostas são exploratórias e não representam plano oficial
          de governo.
        </footer>
      </main>
      <Dialog
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-4xl flex-col gap-0 overflow-hidden border-border bg-background p-0">
          <DialogHeader className="shrink-0 border-b border-border bg-secondary/30 p-5 pr-14 text-left md:p-6 md:pr-14">
            <DialogTitle className="text-2xl leading-8">
              {selected?.label || "Indicador"}
            </DialogTitle>
            <DialogDescription className="mt-2 text-base leading-7">
              Definição, série observada, comparação e limites da informação.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-5 md:p-6">
            {selected && <IndicatorDetails series={selected} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
