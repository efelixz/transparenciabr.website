import { formatDateTimeBR } from "@/lib/format";
import Header from "@/components/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  Building2,
  Database,
  FileText,
  Filter,
  Flame,
  Landmark,
  MapPinned,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
  Vote,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { rotuloContador, zeroSeriaEnganoso } from "@shared/estado-base";
import type {
  ExploreResponse,
  ExploreResult,
  ExploreResultType,
  ExploreSuggestionsResponse,
} from "@shared/api";

const PAGE_SIZE = 18;
const SESSION_HISTORY_KEY = "transbrasil-explore-history";

type TrendingTab = "politicos" | "regioes" | "partidos" | "materias" | "territorios";

const TRENDING_TABS: { id: TrendingTab; label: string; icon: React.ElementType }[] = [
  { id: "politicos",   label: "Políticos",             icon: Users     },
  { id: "regioes",     label: "Regiões",               icon: MapPinned },
  { id: "partidos",    label: "Partidos",              icon: Landmark  },
  { id: "materias",    label: "Matérias",              icon: FileText  },
  { id: "territorios", label: "Recortes territoriais", icon: Building2 },
];

function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  return fetch(url, { signal: AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]) }).then(async (r) => {
    if (!r.ok) { const p = await r.json().catch(() => null); throw new Error(p?.message || "Falha ao consultar fontes oficiais."); }
    return r.json();
  });
}

function iconForType(type: ExploreResultType) {
  switch (type) {
    case "politician": return Users;
    case "matter":     return FileText;
    case "voting":     return Vote;
    case "region":     return MapPinned;
    case "party":      return Landmark;
    case "committee":  return Building2;
    default:           return FileText;
  }
}

function labelForType(type: ExploreResultType | "all") {
  switch (type) {
    case "politician": return "Políticos";
    case "matter":     return "Matérias";
    case "voting":     return "Votações";
    case "region":     return "Regiões";
    case "party":      return "Partidos";
    case "committee":  return "Órgãos";
    default:           return "Tudo";
  }
}

function buildQuery(searchParams: URLSearchParams) {
  const next = new URLSearchParams(searchParams);
  next.set("pageSize", String(PAGE_SIZE));
  return next.toString();
}

function withExploreContext(href: string, query: string) {
  const sep = href.includes("?") ? "&" : "?";
  return `${href}${sep}from=explorar${query ? `&q=${encodeURIComponent(query)}` : ""}`;
}

function readHistory() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as string[]).filter(Boolean).slice(0, 6) : [];
  } catch { return []; }
}

function writeHistory(h: string[]) {
  window.sessionStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(h.slice(0, 6)));
}

function SourceMetaInline({ result }: { result: ExploreResult }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>Fonte: {result.fonte.nome}</span>
      <span>•</span>
      <span>{result.fonte.origem === "cache" ? `cache ${result.fonte.idadeCacheSegundos}s` : "origem direta"}</span>
      {result.camposAusentes.length > 0 && <><span>•</span><span>{result.camposAusentes.length} campo(s) ausente(s)</span></>}
    </div>
  );
}

function ResultCard({ result, query }: { result: ExploreResult; query: string }) {
  const Icon = iconForType(result.tipo);
  return (
    <Link to={withExploreContext(result.href, query)} className="group block rounded-3xl border border-border/70 bg-card/85 p-5 transition hover:border-primary/40 hover:bg-card">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border/70 bg-secondary/60">
            <Icon className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold leading-6 text-foreground transition group-hover:text-primary">{result.titulo}</h3>
              {result.completude !== "completo" && <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-100">dado parcial</Badge>}
            </div>
            {result.subtitulo && <p className="text-sm font-medium text-muted-foreground">{result.subtitulo}</p>}
            {result.descricao && <p className="line-clamp-3 text-sm leading-6 text-muted-foreground">{result.descricao}</p>}
            <div className="flex flex-wrap gap-2">
              {result.tags.slice(0, 4).map((tag) => <Badge key={tag.label} variant="secondary" className="px-2.5 py-1 text-xs">{tag.label}</Badge>)}
            </div>
            <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
              {result.metadata.slice(0, 4).map((item) => <div key={`${result.id}-${item.label}`} className="min-w-0 break-words"><span className="font-medium text-foreground">{item.label}:</span> {item.value}</div>)}
            </div>
          </div>
        </div>
        <ArrowRight className="mt-1 h-4 w-4 flex-shrink-0 text-muted-foreground transition group-hover:text-primary" />
      </div>
      <div className="mt-4 border-t border-border/60 pt-4"><SourceMetaInline result={result} /></div>
    </Link>
  );
}

// ─── Seção "Em Alta" ──────────────────────────────────────────────────────────
function TrendingSection({ data, setParam }: { data: ExploreResponse | undefined; setParam: (k: string, v: string) => void }) {
  const [activeTab, setActiveTab] = useState<TrendingTab>("politicos");

  const trendingByTab = useMemo(() => {
    if (!data) return {} as Record<TrendingTab, ExploreResult[]>;
    const byType = (type: ExploreResultType) => data.groups.find((g) => g.tipo === type)?.items.slice(0, 6) ?? [];
    return {
      politicos:   byType("politician"),
      regioes:     byType("region"),
      partidos:    byType("party"),
      materias:    byType("matter"),
      territorios: byType("region"),
    } satisfies Record<TrendingTab, ExploreResult[]>;
  }, [data]);

  const activeItems = trendingByTab[activeTab] ?? [];

  return (
    <section className="border-b border-border/30 bg-secondary/10">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
            <Flame className="h-4 w-4 text-primary" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Seleção no recorte atual</div>
            <h2 className="text-xl font-semibold">Descubra na base</h2>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          {TRENDING_TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setActiveTab(id)}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${activeTab === id ? "border-primary bg-primary/10 text-primary" : "border-border/60 bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"}`}>
              <Icon className="h-3.5 w-3.5" />{label}
            </button>
          ))}
        </div>

        {!data ? (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-border/60 bg-card/60 p-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
                </div>
              </div>
            ))}
          </div>
        ) : activeItems.length === 0 ? (
          <div className="rounded-2xl border border-border/60 bg-background/60 p-6 text-center text-sm text-muted-foreground">
            {zeroSeriaEnganoso(data.cobertura)
              ? data.cobertura.explicacao
              : "Nenhum item desta categoria no recorte atual — isso é o filtro/recorte, não ausência na base inteira. Troque de categoria ou limpe a busca."}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {activeItems.map((item, index) => {
              const Icon = iconForType(item.tipo);
              return (
                <Link key={item.id} to={withExploreContext(item.href, "")}
                  className="group flex items-center gap-3 rounded-2xl border border-border/60 bg-card/70 p-4 transition hover:border-primary/40 hover:bg-card">
                  <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl text-sm font-bold ${index === 0 ? "bg-amber-500/20 text-amber-400" : index === 1 ? "bg-slate-400/20 text-slate-300" : index === 2 ? "bg-orange-600/20 text-orange-400" : "bg-secondary/60 text-muted-foreground"}`}>
                    {index + 1}
                  </div>
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-border/70 bg-secondary/60">
                    <Icon className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground transition group-hover:text-primary">{item.titulo}</div>
                    {item.subtitulo && <div className="truncate text-xs text-muted-foreground">{item.subtitulo}</div>}
                    {item.tags[0] && <div className="mt-1"><Badge variant="secondary" className="px-2 py-0.5 text-xs">{item.tags[0].label}</Badge></div>}
                  </div>
                  <TrendingUp className="h-4 w-4 flex-shrink-0 text-primary/40 transition group-hover:text-primary" />
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function Explore() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [draft, setDraft] = useState(searchParams.get("q") || "");
  const [debouncedDraft, setDebouncedDraft] = useState(draft);
  const [history, setHistory] = useState<string[]>([]);
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);

  useEffect(() => { setHistory(readHistory()); }, []);
  useEffect(() => { setDraft(searchParams.get("q") || ""); }, [searchParams]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedDraft(draft.trim());
      if (draft.trim() === (searchParams.get("q") || "")) return;
      const next = new URLSearchParams(searchParams);
      if (draft.trim()) next.set("q", draft.trim()); else next.delete("q");
      next.set("page", "1");
      setSearchParams(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(t);
  }, [draft, searchParams, setSearchParams]);

  const queryString = useMemo(() => buildQuery(searchParams), [searchParams]);
  const filtersActive = useMemo(() =>
    ["entity","house","party","state","region","status","topic","organ","matterType"].some((k) => Boolean(searchParams.get(k))),
    [searchParams]);

  const resultsQuery = useQuery({
    queryKey: ["explore-results", queryString],
    queryFn: ({ signal }) => fetchJson<ExploreResponse>(`/api/explore?${queryString}`, signal),
    staleTime: 30_000,
    retry: false,
  });

  const suggestionsQuery = useQuery({
    queryKey: ["explore-suggestions", debouncedDraft, queryString],
    queryFn: ({ signal }) => {
      const next = new URLSearchParams(searchParams);
      if (debouncedDraft) next.set("q", debouncedDraft); else next.delete("q");
      next.set("pageSize", "10");
      return fetchJson<ExploreSuggestionsResponse>(`/api/explore/suggestions?${next.toString()}`, signal);
    },
    enabled: autocompleteOpen && debouncedDraft.length >= 2 && draft.trim() === debouncedDraft,
    staleTime: 30_000,
    retry: false,
  });

  useEffect(() => {
    const value = searchParams.get("q")?.trim();
    if (!value) return;
    const next = [value, ...history.filter((i) => i !== value)].slice(0, 6);
    setHistory(next); writeHistory(next);
  }, [searchParams.get("q")]);

  const data = resultsQuery.data;
  const query = searchParams.get("q") || "";
  const hasActiveSearch = Boolean(query || filtersActive);
  const cobertura = data?.cobertura;
  const fontesAcionadas = data?.sync?.sources?.filter((source) => source.acionada) ?? [];
  const fontesAtivas = fontesAcionadas.filter((source) => source.active).length;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value); else next.delete(key);
    next.set("page", "1"); setSearchParams(next);
  };

  const clearFilters = () => {
    setDraft(""); setSearchParams(new URLSearchParams({ page: "1", pageSize: String(PAGE_SIZE) }));
  };

  const selectSuggestion = (label: string, href?: string | null) => {
    const next = [label, ...history.filter((i) => i !== label)].slice(0, 6);
    setHistory(next); writeHistory(next); setAutocompleteOpen(false);
    if (href) { navigate(withExploreContext(href, label)); return; }
    setDraft(label);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="pt-24 md:pt-28">

        {/* Hero */}
        <section className="border-b border-border/50 bg-secondary/20">
          <div className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
            <div className="grid gap-8 xl:grid-cols-[1.12fr_0.88fr]">
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs uppercase tracking-[0.22em] text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Hub de descoberta cívica
                </div>
                <div className="space-y-3">
                  <h1 className="max-w-4xl text-2xl font-semibold tracking-tight sm:text-4xl md:text-5xl">
                    Explore pessoas, matérias, votações, regiões, partidos e órgãos públicos
                  </h1>
                  <p className="max-w-3xl text-base leading-7 text-muted-foreground">
                    Busca unificada com dados públicos oficiais, agrupamento por entidade e navegação contextual para as áreas centrais da plataforma.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Card className="border-border/70 bg-card/80 p-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Resultados no recorte</div>
                    <div className="mt-2 text-3xl font-semibold">{resultsQuery.isLoading ? "…" : resultsQuery.isError ? "Indisponível" : data ? rotuloContador(cobertura, data.total) : "—"}</div>
                    {cobertura && zeroSeriaEnganoso(cobertura) ? (
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{cobertura.explicacao}</p>
                    ) : cobertura?.estado === "filtro_sem_resultado" ? (
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">Zero só neste filtro — a base respondeu, o recorte é que não casou.</p>
                    ) : null}
                  </Card>
                  <Card className="border-border/70 bg-card/80 p-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Fontes ativas</div>
                    <div className="mt-2 text-3xl font-semibold">{resultsQuery.isLoading ? "…" : data ? `${fontesAtivas} de ${fontesAcionadas.length}` : "—"}</div>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">Só fontes acionadas para este filtro; fonte não acionada não é falha nem zero.</p>
                  </Card>
                  <Card className="border-border/70 bg-card/80 p-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Última atualização</div>
                    <div className="mt-2 text-sm font-medium">
                      {data?.sync?.updatedAt ? formatDateTimeBR(data.sync.updatedAt) : resultsQuery.isLoading ? "consultando…" : "sem coleta registrada nesta consulta"}
                    </div>
                  </Card>
                </div>
              </div>
              <Card className="border-border/70 bg-card/80 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Sincronização</div>
                    <div className="mt-1 text-lg font-semibold">Fontes oficiais conectadas</div>
                  </div>
                  <Database className="h-5 w-5 text-primary" />
                </div>
                <div className="space-y-3">
                  {(data?.sync?.sources ?? []).map((source) => (
                    <div key={source.id} className="rounded-2xl border border-border/70 bg-background/70 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                        <div className="min-w-0">
                          <div className="font-medium">{source.label}</div>
                          <div className="text-sm text-muted-foreground">{source.detail}</div>
                        </div>
                        <Badge variant="outline" className={!source.acionada ? "border-border/60 bg-secondary/40 text-muted-foreground" : source.active ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100" : "border-rose-500/30 bg-rose-500/10 text-rose-100"}>
                          {!source.acionada ? "Não acionada neste filtro" : source.active ? "Ativa" : "Indisponível"}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Em Alta */}
        <TrendingSection data={data} setParam={setParam} />

        {/* Barra de busca/filtros — inline na página */}
        <section className="border-b border-border/50 bg-background/95">
          <div className="mx-auto max-w-7xl px-4 py-5 md:px-6">
            <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
              <div className="relative">
                <label htmlFor="explorar-busca" className="mb-1 block text-sm font-medium">Buscar</label>
                <Search className="pointer-events-none absolute left-4 top-[calc(50%+0.75rem)] h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="explorar-busca"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onFocus={() => setAutocompleteOpen(true)}
                  placeholder="Buscar por político, partido, número de matéria, ementa, comissão, cidade, UF ou tema"
                  className="h-12 rounded-2xl pl-12 pr-4 text-base"
                />
                {autocompleteOpen && draft.trim().length >= 2 ? (
                  <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 rounded-2xl border border-border/70 bg-popover shadow-2xl">
                    {suggestionsQuery.isLoading ? (
                      <div className="space-y-3 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}</div>
                    ) : suggestionsQuery.data?.suggestions?.length ? (
                      <div className="max-h-[26rem] overflow-auto p-2">
                        {suggestionsQuery.data.suggestions.map((s) => (
                          <button key={s.id} type="button" onClick={() => selectSuggestion(s.label, s.href)}
                            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-secondary">
                            <div className="min-w-0">
                              <div className="break-words font-medium">{s.label}</div>
                              <div className="text-sm text-muted-foreground">{labelForType(s.tipo)}{s.subtitulo ? ` • ${s.subtitulo}` : ""}</div>
                            </div>
                            <div className="shrink-0 text-xs text-muted-foreground">{s.fonte.nome}</div>
                          </button>
                        ))}
                      </div>
                    ) : <div className="p-4 text-sm text-muted-foreground">Sem sugestões oficiais para o termo atual.</div>}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button variant="outline" onClick={() => resultsQuery.refetch()}><RefreshCw className="mr-2 h-4 w-4" /> Atualizar</Button>
                <Button variant="outline" onClick={clearFilters}>Limpar</Button>
              </div>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              <label className="block text-sm font-medium" htmlFor="explorar-entity">Tipo<select id="explorar-entity" value={searchParams.get("entity") || "all"} onChange={(e) => setParam("entity", e.target.value === "all" ? "" : e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-input bg-background px-3 text-sm" aria-label="Filtrar por tipo">
                <option value="all">Tudo</option>
                {(data?.facets?.resultTypes ?? []).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select></label>
              <label className="block text-sm font-medium" htmlFor="explorar-house">Casa<select id="explorar-house" value={searchParams.get("house") || ""} onChange={(e) => setParam("house", e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-input bg-background px-3 text-sm" aria-label="Filtrar por casa">
                <option value="">Todas as casas</option>
                {(data?.facets?.houses ?? []).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select></label>
              <label className="block text-sm font-medium" htmlFor="explorar-party">Partido<select id="explorar-party" value={searchParams.get("party") || ""} onChange={(e) => setParam("party", e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-input bg-background px-3 text-sm" aria-label="Filtrar por partido">
                <option value="">Todos os partidos</option>
                {(data?.facets?.parties ?? []).slice(0, 80).map((p) => <option key={p} value={p}>{p}</option>)}
              </select></label>
              <label className="block text-sm font-medium" htmlFor="explorar-state">UF<select id="explorar-state" value={searchParams.get("state") || ""} onChange={(e) => setParam("state", e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-input bg-background px-3 text-sm" aria-label="Filtrar por UF">
                <option value="">Todas as UFs</option>
                {(data?.facets?.states ?? []).map((s) => <option key={s} value={s}>{s}</option>)}
              </select></label>
              <label className="block text-sm font-medium" htmlFor="explorar-organ">Órgão<select id="explorar-organ" value={searchParams.get("organ") || ""} onChange={(e) => setParam("organ", e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-input bg-background px-3 text-sm" aria-label="Filtrar por órgão">
                <option value="">Todos os órgãos</option>
                {(data?.facets?.organs ?? []).slice(0, 80).map((o) => <option key={o} value={o}>{o}</option>)}
              </select></label>
              <label className="block text-sm font-medium" htmlFor="explorar-sort">Ordenar<select id="explorar-sort" value={searchParams.get("sort") || "relevance"} onChange={(e) => setParam("sort", e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-input bg-background px-3 text-sm" aria-label="Ordenar">
                <option value="relevance">Relevância</option>
                <option value="updated">Atualização</option>
                <option value="activity">Atividade recente</option>
              </select></label>
            </div>
          </div>
        </section>

        {/* Resultados */}
        <section className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-10">
          <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-muted-foreground">
                    {query ? `Busca atual: "${query}"` : "Resultados com dados oficiais carregados para descoberta."}
                  </div>
                  <div role="status" aria-live="polite" className="mt-1 text-lg font-semibold">
                    {resultsQuery.isLoading
                      ? "Consultando fontes..."
                      : resultsQuery.isError
                        ? "Consulta indisponível — contagem desconhecida, não zero"
                        : cobertura?.estado === "base_vazia"
                          ? "Base sem registros coletados ainda — nenhum contador zerado é exibido como dado"
                          : cobertura?.estado === "coleta_indisponivel" || cobertura?.estado === "coletando"
                            ? "Coleta indisponível — contagem desconhecida, não zero"
                            : cobertura?.estado === "coleta_parcial" && (data?.total ?? 0) === 0
                              ? "Coleta parcial sem registros — não dá para concluir ausência"
                              : `${data?.total ?? 0} resultado(s) neste recorte${cobertura?.estado === "filtro_sem_resultado" ? " (zero do filtro, não da base)" : ""}`}
                  </div>
                </div>
                {(filtersActive || query) && (
                  <div className="flex flex-wrap gap-2">
                    {["entity","house","party","state","organ"].map((key) => searchParams.get(key) ? (
                      <Badge key={key} variant="secondary" className="px-3 py-1.5">
                        <Filter className="mr-2 h-3.5 w-3.5" />{key}: {searchParams.get(key)}
                      </Badge>
                    ) : null)}
                  </div>
                )}
              </div>

              {!hasActiveSearch && (
                <Card className="border-border/70 bg-card/80 p-5">
                  <div className="mb-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Exploração rápida</div>
                    <div className="mt-1 text-lg font-semibold">Navegue por categoria</div>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {(data?.shortcuts ?? []).map((s) => (
                      <button key={s.id} type="button" onClick={() => setParam("entity", s.id === "matter" ? "matter" : s.id)}
                        className="rounded-2xl border border-border/70 bg-background/70 p-4 text-left transition hover:border-primary/40">
                        <div className="font-medium">{s.label}</div>
                        <div className="mt-1 text-sm text-muted-foreground">{s.description}</div>
                        <div className="mt-3 text-xs text-muted-foreground">{s.count !== null ? `${s.count} no recorte atual` : "contagem indisponível"}</div>
                      </button>
                    ))}
                  </div>
                </Card>
              )}

              {resultsQuery.isLoading ? (
                <div className="grid gap-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Card key={i} className="border-border/70 bg-card/70 p-5">
                      <Skeleton className="h-6 w-48" /><Skeleton className="mt-4 h-4 w-full" /><Skeleton className="mt-2 h-4 w-3/4" />
                    </Card>
                  ))}
                </div>
              ) : resultsQuery.isError ? (
                <Card className="border-rose-500/30 bg-rose-500/10 p-6">
                  <div role="alert" className="text-lg font-semibold text-rose-100">Falha ao carregar a experiência Explorar</div>
                  <p className="mt-2 text-sm text-rose-50/90">{(resultsQuery.error as Error).message}</p>
                </Card>
              ) : !data?.groups.length ? (
                <Card className="border-border/70 bg-card/80 p-6">
                  <div className="text-lg font-semibold">
                    {cobertura?.estado === "base_vazia"
                      ? "Base ainda sem registros coletados"
                      : cobertura?.estado === "coleta_indisponivel" || cobertura?.estado === "coletando"
                        ? "Coleta indisponível nesta consulta"
                        : cobertura?.estado === "coleta_parcial"
                          ? "Coleta parcial: ausência não concluída"
                          : "Nenhum resultado oficial para o recorte atual"}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {cobertura?.explicacao ?? "Ajuste a busca, mude os filtros ou limpe o recorte."}
                  </p>
                  {cobertura?.estado === "filtro_sem_resultado" || hasActiveSearch ? (
                    <Button className="mt-4" variant="outline" onClick={clearFilters}>Limpar busca e filtros</Button>
                  ) : null}
                </Card>
              ) : (
                <div className="space-y-6">
                  {data.groups.map((group) => (
                    <section key={group.tipo} className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="text-xl font-semibold sm:text-2xl">{group.titulo}</h2>
                          <p className="text-sm text-muted-foreground">{group.total} item(ns) nesta página</p>
                        </div>
                        <Button variant="outline" onClick={() => setParam("entity", group.tipo)}>Ver só {labelForType(group.tipo).toLowerCase()}</Button>
                      </div>
                      <div className="grid gap-4">
                        {group.items.map((result) => <ResultCard key={result.id} result={result} query={query} />)}
                      </div>
                    </section>
                  ))}
                </div>
              )}

              {data && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-muted-foreground">Página {data.page} de {data.totalPages}</div>
                  <div className="flex gap-2">
                    <Button variant="outline" disabled={data.page <= 1} onClick={() => setParam("page", String(data.page - 1))}>Anterior</Button>
                    <Button variant="outline" disabled={data.page >= data.totalPages} onClick={() => setParam("page", String(data.page + 1))}>Próxima</Button>
                  </div>
                </div>
              )}
            </div>

            <aside className="space-y-6">
              {history.length > 0 && (
                <Card className="border-border/70 bg-card/80 p-5">
                  <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Sessão atual</div>
                  <div className="mt-1 text-lg font-semibold">Buscas recentes</div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {history.map((item) => (
                      <button key={item} type="button" onClick={() => setDraft(item)}
                        className="inline-flex min-h-11 items-center rounded-full border border-border/70 px-3.5 py-2 text-sm transition hover:border-primary/40 hover:text-primary">
                        {item}
                      </button>
                    ))}
                  </div>
                </Card>
              )}

              <Card className="border-border/70 bg-card/80 p-5">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Temas e filtros úteis</div>
                <div className="mt-1 text-lg font-semibold">Sugestões derivadas do recorte atual</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(data?.facets?.topics?.slice(0, 12) ?? []).map((topic) => (
                    <button key={topic} type="button" onClick={() => setParam("topic", topic)}
                      className="inline-flex min-h-11 items-center rounded-full border border-border/70 bg-background/70 px-3.5 py-2 text-sm transition hover:border-primary/40 hover:text-primary">
                      {topic}
                    </button>
                  ))}
                </div>
              </Card>

              {(data?.highlights ?? []).map((section) => (
                <Card key={section.id} className="border-border/70 bg-card/80 p-5">
                  <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Descoberta</div>
                  <div className="mt-1 text-lg font-semibold">{section.titulo}</div>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{section.descricao}</p>
                  <div className="mt-4 space-y-3">
                    {section.items.map((item) => (
                      <Link key={item.id} to={withExploreContext(item.href, query)}
                        className="block rounded-2xl border border-border/70 bg-background/70 p-4 transition hover:border-primary/40">
                        <div className="font-medium">{item.titulo}</div>
                        {item.subtitulo && <div className="mt-1 text-sm text-muted-foreground">{item.subtitulo}</div>}
                        <div className="mt-3 text-xs text-muted-foreground">{item.fonte.nome}</div>
                      </Link>
                    ))}
                  </div>
                </Card>
              ))}

              <Card className="border-border/70 bg-card/80 p-5">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Transparência</div>
                <div className="mt-1 text-lg font-semibold">Como esta página funciona</div>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">
                  A busca usa apenas dados oficiais ou derivações transparentes de dados oficiais já integrados no portal.
                </p>
                <div className="mt-4 space-y-3 text-sm text-muted-foreground">
                  <div>Políticos: Câmara, Senado e TSE integrados no portal.</div>
                  <div>Matérias e votações: Câmara dos Deputados e Senado Federal.</div>
                  <div>Regiões: IBGE Localidades.</div>
                  <div>Partidos e órgãos: derivados do conjunto oficial retornado.</div>
                </div>
              </Card>
            </aside>
          </div>
        </section>
      </main>
    </div>
  );
}
