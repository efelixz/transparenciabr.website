import { safeHref } from "@shared/safe-url";
import { formatDateBR, labelCasa, parseDateBR } from "@/lib/format";
import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { TrendingUp, TrendingDown, Minus, Search, Radio, Users, Vote, AlertTriangle, RefreshCw, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BOOTSTRAP_CACHE_KEYS, readBootstrapCache } from "@/lib/bootstrap-cache";
// Lista 5, Rodada 1 (item 1): explorador pesado (select/sheet/table/tabs do
// Radix) fora da carga inicial da home; carrega logo em seguida, com espaço
// reservado para não deslocar o conteúdo abaixo.
const ScandalHomeExplorer = lazy(() => import("@/components/ScandalHomeExplorer"));
import type { EconomicIndicator } from "@shared/api";

// ─── Types ───────────────────────────────────────────────────────────────────

interface LegislativeItem {
  id: string | number;
  codigoExibivel: string;
  ementaOficial: string | null;
  situacaoAtual: string | null;
  casa: string;
  dataUltimaMovimentacao: string | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function variationIcon(variacao: string | null) {
  if (!variacao) return <Minus className="h-4 w-4 text-muted-foreground" aria-hidden />;
  const isPositive = variacao.startsWith("+");
  const isNegative = variacao.startsWith("-");
  if (isPositive) return <TrendingUp className="h-4 w-4 text-emerald-400" aria-hidden />;
  if (isNegative) return <TrendingDown className="h-4 w-4 text-rose-400" aria-hidden />;
  return <Minus className="h-4 w-4 text-muted-foreground" aria-hidden />;
}

function variationColor(variacao: string | null) {
  if (!variacao) return "text-muted-foreground";
  if (variacao.startsWith("+")) return "text-emerald-400";
  if (variacao.startsWith("-")) return "text-rose-400";
  return "text-muted-foreground";
}

function situacaoBadgeClass(status: string | null) {
  const text = (status || "").toLowerCase();
  if (text.includes("aprov")) return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  if (text.includes("reje")) return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  if (text.includes("tramit")) return "border-sky-500/30 bg-sky-500/10 text-sky-300";
  return "border-border bg-secondary/40";
}

function timeAgo(iso: string | null) {
  const date = parseDateBR(iso);
  if (!date) return "data não informada";
  const delta = Date.now() - date.getTime();
  if (delta < 0) return formatDateBR(date);
  const h = Math.floor(delta / 3600000);
  if (h < 1) return "agora mesmo";
  if (h < 24) return `há ${h}h`;
  const d = Math.floor(h / 24);
  return `há ${d}d`;
}

// ─── Skeleton ────────────────────────────────────────────────────────────────

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-secondary/60 ${className}`} />;
}

// ─── Economic Card ────────────────────────────────────────────────────────────

function EcoCard({ indicator }: { indicator: EconomicIndicator }) {
  return (
    <Card
      className="flex flex-col justify-between gap-3 border-border/60 bg-card/80 p-4 sm:p-5"
      role="region"
      aria-label={`Indicador ${indicator.label}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {indicator.label}
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {indicator.atual ?? "—"}
          </p>
        </div>
        {indicator.icone ? (
          <span className="text-2xl" role="img" aria-label={indicator.label}>
            {indicator.icone}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {variationIcon(indicator.variacao)}
        <span className={`text-sm font-medium ${variationColor(indicator.variacao)}`}>
          {indicator.variacao ?? "—"}
        </span>
        <span className="text-xs text-muted-foreground">vs anterior</span>
      </div>
      {indicator.alerta ? (
        <p className="flex items-center gap-1 rounded bg-amber-500/10 px-2 py-1 text-xs text-amber-300">
          <AlertTriangle className="h-3 w-3 flex-none" aria-hidden />
          {indicator.alerta}
        </p>
      ) : null}
      <p className="text-xs leading-5 text-muted-foreground line-clamp-2">
        {indicator.explicacao ?? ""}
      </p>
      {indicator.fonte?.link ? (
        <a
          href={safeHref(indicator.fonte.link)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={`Ver fonte do indicador ${indicator.label}`}
        >
          <ExternalLink className="h-3 w-3" aria-hidden />
          {indicator.fonte.nome}
        </a>
      ) : null}
    </Card>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

export default function Index() {
  const cachedIndicators = readBootstrapCache<EconomicIndicator[]>(BOOTSTRAP_CACHE_KEYS.indicadores);
  const cachedMateriasEnvelope = readBootstrapCache<{ items?: LegislativeItem[] }>(BOOTSTRAP_CACHE_KEYS.materias);
  const cachedMaterias = Array.isArray(cachedMateriasEnvelope?.items) ? cachedMateriasEnvelope.items.slice(0, 6) : [];

  const [indicators, setIndicators] = useState<EconomicIndicator[]>(cachedIndicators ?? []);
  const [loadingIndicators, setLoadingIndicators] = useState(!cachedIndicators || cachedIndicators.length === 0);
  const [matérias, setMatérias] = useState<LegislativeItem[]>(cachedMaterias);
  const [loadingMaterias, setLoadingMaterias] = useState(cachedMaterias.length === 0);
  const [errorIndicators, setErrorIndicators] = useState(false);
  const [errorMaterias, setErrorMaterias] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<string | null>(() => {
    const latest = (cachedIndicators ?? []).find((d) => d.atualizadoEm);
    return latest?.atualizadoEm ?? null;
  });

  useEffect(() => {
    let active = true;
    setLoadingIndicators(true);
    setErrorIndicators(false);
    fetch("/api/indicadores")
      .then((r) => { if (r.ok === false) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data: EconomicIndicator[]) => {
        if (!active) return;
        setIndicators(Array.isArray(data) ? data : []);
        try {
          sessionStorage.setItem(
            BOOTSTRAP_CACHE_KEYS.indicadores,
            JSON.stringify({ data: Array.isArray(data) ? data : [], cachedAt: new Date().toISOString() }),
          );
        } catch {
          // no-op
        }
        const latest = data.find((d) => d.atualizadoEm);
        if (latest?.atualizadoEm) setLastUpdated(latest.atualizadoEm);
      })
      .catch(() => { if (active && !cachedIndicators?.length) setErrorIndicators(true); })
      .finally(() => { if (active) setLoadingIndicators(false); });
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    setLoadingMaterias(true);
    setErrorMaterias(false);
    fetch("/api/legislativo/materias?pageSize=6&sort=atividade")
      .then((r) => { if (r.ok === false) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data: { items?: LegislativeItem[] }) => {
        if (!active) return;
        const items = Array.isArray(data?.items) ? data.items.slice(0, 6) : [];
        setMatérias(items);
        try {
          sessionStorage.setItem(
            BOOTSTRAP_CACHE_KEYS.materias,
            JSON.stringify({ data: { items }, cachedAt: new Date().toISOString() }),
          );
        } catch {
          // no-op
        }
      })
      .catch(() => { if (active && cachedMaterias.length === 0) setErrorMaterias(true); })
      .finally(() => { if (active) setLoadingMaterias(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const quickActions = [
    { href: "/verificador", icon: <Search className="h-7 w-7" aria-hidden />, label: "Verificar Informação", desc: "Valide afirmações com dados oficiais" },
    { href: "/radar-regional", icon: <Radio className="h-7 w-7" aria-hidden />, label: "Radar Regional", desc: "Dados do seu estado e município, quando disponíveis" },
    { href: "/politicos", icon: <Users className="h-7 w-7" aria-hidden />, label: "Buscar Político", desc: "Ficha completa com dados do TSE" },
    { href: "/votacoes", icon: <Vote className="h-7 w-7" aria-hidden />, label: "Votações", desc: "Matérias e votos da Câmara e do Senado" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main id="main-content" className="pt-24 md:pt-28">

        <Suspense fallback={<div aria-busy="true" className="min-h-[32rem] border-b border-border/30"><h1 className="sr-only">Entenda os dados. Acompanhe o poder público.</h1></div>}>
          <ScandalHomeExplorer />
        </Suspense>

        {/* Indicadores Econômicos */}
        <section className="border-b border-border/30 py-12 md:py-16" aria-labelledby="indicadores-heading">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 id="indicadores-heading" className="text-2xl font-bold sm:text-3xl">
                  Indicadores Econômicos
                </h2>
                {lastUpdated ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Atualizado em {formatDateBR(lastUpdated)} ({timeAgo(lastUpdated)}) · BCB e IBGE
                  </p>
                ) : null}
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/economia">Ver análise completa</Link>
              </Button>
            </div>

            {loadingIndicators ? (
              <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-44" />
                ))}
              </div>
            ) : indicators.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                {indicators.map((ind) => (
                  <EcoCard key={ind.id} indicator={ind} />
                ))}
              </div>
            ) : (
              <Card className="border-amber-500/20 bg-amber-500/5 p-6 text-center text-sm text-muted-foreground" role="status">
                <AlertTriangle className="mx-auto mb-2 h-5 w-5 opacity-70" aria-hidden />
                <p>{errorIndicators
                  ? "Não foi possível carregar os indicadores agora. Isso não significa que eles estejam zerados."
                  : "Nenhum indicador foi retornado pela fonte nesta consulta."}</p>
                <Button type="button" variant="outline" className="mt-4" onClick={() => setReloadKey((key) => key + 1)}>
                  <RefreshCw className="mr-2 h-4 w-4" aria-hidden /> Tentar novamente
                </Button>
              </Card>
            )}
          </div>
        </section>

        {/* Últimas Matérias Legislativas */}
        <section className="border-b border-border/30 py-12 md:py-16" aria-labelledby="materias-heading">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 id="materias-heading" className="text-2xl font-bold sm:text-3xl">
                  Atividade Legislativa Recente
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Câmara dos Deputados e Senado Federal
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/votacoes">Ver todas as matérias</Link>
              </Button>
            </div>

            {loadingMaterias ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-40" />
                ))}
              </div>
            ) : matérias.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {matérias.map((item) => (
                  <Link
                    key={item.id}
                    to={`/votacoes/${item.id}`}
                    className="block rounded-xl border border-border/60 bg-card/80 p-4 transition hover:border-primary/40 hover:bg-secondary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={`Ver matéria ${item.codigoExibivel}`}
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">
                        {item.codigoExibivel}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-xs ${situacaoBadgeClass(item.situacaoAtual)}`}
                      >
                        {item.situacaoAtual || "—"}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {labelCasa(item.casa)}
                      </Badge>
                    </div>
                    <p className="line-clamp-3 text-sm leading-6">
                      {item.ementaOficial || "Ementa indisponível"}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Última movimentação: {item.dataUltimaMovimentacao ? `${formatDateBR(item.dataUltimaMovimentacao)} (${timeAgo(item.dataUltimaMovimentacao)})` : "data não informada"}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <Card className="border-border/40 p-6 text-center text-sm text-muted-foreground" role="status">
                <p>{errorMaterias
                  ? "Não foi possível carregar as matérias legislativas agora. A ausência aqui é falha de consulta, não ausência de atividade no Congresso."
                  : "Nenhuma matéria foi retornada nesta consulta."}</p>
                <Button type="button" variant="outline" className="mt-4" onClick={() => setReloadKey((key) => key + 1)}>
                  <RefreshCw className="mr-2 h-4 w-4" aria-hidden /> Tentar novamente
                </Button>
              </Card>
            )}
          </div>
        </section>

        {/* Ações Rápidas Premium */}
        <section className="py-12 md:py-24" aria-labelledby="acoes-heading">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mb-8 text-center sm:mb-12 md:text-left">
              <h2 id="acoes-heading" className="text-2xl font-bold sm:text-3xl md:text-4xl">
                Inteligência e Transparência
              </h2>
              <p className="mt-2 text-muted-foreground">Ferramentas avançadas de controle social para cidadãos e investidores.</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
              {quickActions.map((action) => (
                <Link
                  key={action.href}
                  to={action.href}
                  className="glass-card group relative overflow-hidden rounded-2xl p-5 sm:p-7 lg:p-8 transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl hover:shadow-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label={action.label}
                >
                  <div className="absolute -right-4 -top-4 text-primary opacity-5 transition-all group-hover:scale-150">
                    {action.icon}
                  </div>
                  <div className="mb-4 sm:mb-6 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-all group-hover:bg-primary group-hover:text-primary-foreground">
                    {action.icon}
                  </div>
                  <div>
                    <p className="text-lg font-bold text-foreground">{action.label}</p>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground/80">{action.desc}</p>
                  </div>
                  <div className="mt-4 sm:mt-6 flex items-center text-xs font-semibold text-primary opacity-100 transition-all sm:opacity-0 sm:group-hover:opacity-100">
                    Acessar módulo <span className="ml-2">→</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
