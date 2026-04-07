import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { TrendingUp, TrendingDown, Minus, Search, Radio, Users, Vote, AlertTriangle, RefreshCw, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  if (!iso) return "";
  const delta = Date.now() - new Date(iso).getTime();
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
          href={indicator.fonte.link}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary transition-colors"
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
  const [indicators, setIndicators] = useState<EconomicIndicator[]>([]);
  const [loadingIndicators, setLoadingIndicators] = useState(true);
  const [matérias, setMatérias] = useState<LegislativeItem[]>([]);
  const [loadingMaterias, setLoadingMaterias] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingIndicators(true);
    fetch("/api/indicadores")
      .then((r) => r.ok ? r.json() : [])
      .then((data: EconomicIndicator[]) => {
        if (!active) return;
        setIndicators(Array.isArray(data) ? data : []);
        const latest = data.find((d) => d.atualizadoEm);
        if (latest?.atualizadoEm) setLastUpdated(latest.atualizadoEm);
      })
      .catch(() => {})
      .finally(() => { if (active) setLoadingIndicators(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingMaterias(true);
    fetch("/api/legislativo/materias?pageSize=6&sort=atividade")
      .then((r) => r.ok ? r.json() : { items: [] })
      .then((data: { items?: LegislativeItem[] }) => {
        if (!active) return;
        setMatérias(Array.isArray(data?.items) ? data.items.slice(0, 6) : []);
      })
      .catch(() => {})
      .finally(() => { if (active) setLoadingMaterias(false); });
    return () => { active = false; };
  }, []);

  const quickActions = [
    { href: "/verificador", icon: <Search className="h-7 w-7" aria-hidden />, label: "Verificar Informação", desc: "Valide afirmações com dados oficiais" },
    { href: "/radar-regional", icon: <Radio className="h-7 w-7" aria-hidden />, label: "Radar Regional", desc: "Monitore seu estado e município" },
    { href: "/politicos", icon: <Users className="h-7 w-7" aria-hidden />, label: "Buscar Político", desc: "Ficha completa com dados do TSE" },
    { href: "/votacoes", icon: <Vote className="h-7 w-7" aria-hidden />, label: "Votações", desc: "Câmara e Senado em tempo real" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main id="main-content" className="pt-24 md:pt-28">

        {/* Hero Section Premium */}
        <section className="relative overflow-hidden border-b border-white/5 bg-background py-20 lg:py-32" aria-labelledby="hero-heading">
          {/* Animated Background Blobs */}
          <div className="absolute top-0 -left-20 h-96 w-96 rounded-full bg-primary/20 blur-[120px] animate-pulse" />
          <div className="absolute bottom-0 -right-20 h-96 w-96 rounded-full bg-blue-600/10 blur-[120px]" />
          
          <div className="relative mx-auto max-w-7xl px-4 md:px-6">
            <div className="mx-auto max-w-4xl text-center">
              <Badge variant="outline" className="mb-6 border-primary/20 bg-primary/5 px-4 py-1 text-primary backdrop-blur-sm">
                <span className="mr-2 h-1.5 w-1.5 animate-pulse rounded-full bg-primary"></span>
                Dados Públicos em Tempo Real
              </Badge>
              <h1 id="hero-heading" className="mb-6 text-5xl font-extrabold tracking-tight sm:text-6xl md:text-7xl lg:text-8xl">
                O Brasil em <br />
                <span className="text-glow animate-text-shimmer bg-gradient-to-r from-emerald-400 via-primary to-emerald-500 bg-clip-text text-transparent">
                  Inteligência de Dados
                </span>
              </h1>
              <p className="mx-auto max-w-2xl text-lg leading-relaxed text-muted-foreground/80 md:text-xl">
                A plataforma definitiva de transparência. Monitore indicadores do BCB, IBGE, votações no Congresso e dossiês investigativos de políticos com fontes rastreáveis.
              </p>
              <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
                <Button asChild size="lg" className="h-12 px-8 bg-primary text-primary-foreground hover:shadow-lg hover:shadow-primary/20 transition-all duration-300">
                  <Link to="/explorar">Explorar o Radar</Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="h-12 px-8 border-white/10 bg-white/5 backdrop-blur-md hover:bg-white/10 transition-all">
                  <Link to="/politicos">Dossiês Investigativos</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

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
                    Atualizado {timeAgo(lastUpdated)} · BCB e IBGE
                  </p>
                ) : null}
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/economia">Ver análise completa</Link>
              </Button>
            </div>

            {loadingIndicators ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-44" />
                ))}
              </div>
            ) : indicators.length > 0 ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {indicators.map((ind) => (
                  <EcoCard key={ind.id} indicator={ind} />
                ))}
              </div>
            ) : (
              <Card className="border-amber-500/20 bg-amber-500/5 p-6 text-center text-sm text-muted-foreground">
                <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin opacity-50" aria-hidden />
                Indicadores em carregamento. Requer banco de dados PostgreSQL configurado.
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
                        {item.casa === "camara" ? "Câmara" : "Senado"}
                      </Badge>
                    </div>
                    <p className="line-clamp-3 text-sm leading-6">
                      {item.ementaOficial || "Ementa indisponível"}
                    </p>
                    {item.dataUltimaMovimentacao ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {timeAgo(item.dataUltimaMovimentacao)}
                      </p>
                    ) : null}
                  </Link>
                ))}
              </div>
            ) : (
              <Card className="border-border/40 p-6 text-center text-sm text-muted-foreground">
                Matérias legislativas indisponíveis. Verifique a integração com a API da Câmara e Senado.
              </Card>
            )}
          </div>
        </section>

        {/* Ações Rápidas Premium */}
        <section className="py-20 md:py-32" aria-labelledby="acoes-heading">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mb-12 text-center md:text-left">
              <h2 id="acoes-heading" className="text-3xl font-bold md:text-4xl">
                Inteligência e Transparência
              </h2>
              <p className="mt-2 text-muted-foreground">Ferramentas avançadas de controle social para cidadãos e investidores.</p>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {quickActions.map((action) => (
                <Link
                  key={action.href}
                  to={action.href}
                  className="glass-card group relative overflow-hidden rounded-2xl p-8 transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl hover:shadow-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label={action.label}
                >
                  <div className="absolute -right-4 -top-4 text-primary opacity-5 transition-all group-hover:scale-150">
                    {action.icon}
                  </div>
                  <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-all group-hover:bg-primary group-hover:text-primary-foreground">
                    {action.icon}
                  </div>
                  <div>
                    <p className="text-lg font-bold text-foreground">{action.label}</p>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground/80">{action.desc}</p>
                  </div>
                  <div className="mt-6 flex items-center text-xs font-semibold text-primary opacity-0 transition-all group-hover:opacity-100">
                    Acessar módulo <span className="ml-2">→</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-border/30 bg-secondary/20 py-10" role="contentinfo">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="grid gap-8 md:grid-cols-3">
              <div>
                <h3 className="mb-3 font-bold">TRANSPARÊNCIABR</h3>
                <p className="text-sm text-muted-foreground">
                  Plataforma de transparência política e econômica com dados públicos oficiais do Brasil.
                </p>
              </div>
              <div>
                <h3 className="mb-3 font-bold">Fontes de dados</h3>
                <ul className="space-y-1 text-sm text-muted-foreground" role="list">
                  <li>Banco Central do Brasil (BCB)</li>
                  <li>IBGE — SIDRA e PNAD</li>
                  <li>Câmara dos Deputados API</li>
                  <li>Senado Federal API</li>
                  <li>TSE — Tribunal Superior Eleitoral</li>
                </ul>
              </div>
              <div>
                <h3 className="mb-3 font-bold">Navegação</h3>
                <ul className="space-y-1 text-sm" role="list">
                  {[
                    { to: "/politicos", label: "Políticos" },
                    { to: "/votacoes", label: "Votações" },
                    { to: "/economia", label: "Economia" },
                    { to: "/radar-regional", label: "Radar Regional" },
                    { to: "/verificador", label: "Verificador" },
                  ].map((link) => (
                    <li key={link.to}>
                      <Link to={link.to} className="text-muted-foreground transition hover:text-primary">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-8 border-t border-border/30 pt-6 text-center text-xs text-muted-foreground">
              © {new Date().getFullYear()} TRANSPARÊNCIABR — Dados públicos, transparência e controle social.
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
