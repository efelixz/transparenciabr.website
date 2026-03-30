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
  Landmark,
  MapPinned,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Vote,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type {
  ExploreResponse,
  ExploreResult,
  ExploreResultType,
  ExploreSuggestionsResponse,
} from "@shared/api";

const PAGE_SIZE = 18;
const SESSION_HISTORY_KEY = "transbrasil-explore-history";

function fetchJson<T>(url: string): Promise<T> {
  return fetch(url).then(async (response) => {
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.message || "Falha ao consultar fontes oficiais.");
    }
    return response.json();
  });
}

function iconForType(type: ExploreResultType) {
  switch (type) {
    case "politician":
      return Users;
    case "matter":
      return FileText;
    case "voting":
      return Vote;
    case "region":
      return MapPinned;
    case "party":
      return Landmark;
    case "committee":
      return Building2;
    default:
      return FileText;
  }
}

function labelForType(type: ExploreResultType | "all") {
  switch (type) {
    case "politician":
      return "Políticos";
    case "matter":
      return "Matérias";
    case "voting":
      return "Votações";
    case "region":
      return "Regiões";
    case "party":
      return "Partidos";
    case "committee":
      return "Órgãos";
    default:
      return "Tudo";
  }
}

function buildQuery(searchParams: URLSearchParams) {
  const next = new URLSearchParams(searchParams);
  next.set("pageSize", String(PAGE_SIZE));
  return next.toString();
}

function withExploreContext(href: string, query: string) {
  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}from=explorar${query ? `&q=${encodeURIComponent(query)}` : ""}`;
}

function readHistory() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(SESSION_HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return parsed.filter(Boolean).slice(0, 6);
  } catch (_error) {
    return [];
  }
}

function writeHistory(nextHistory: string[]) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(nextHistory.slice(0, 6)));
}

function SourceMetaInline({ result }: { result: ExploreResult }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>Fonte: {result.fonte.nome}</span>
      <span>•</span>
      <span>{result.fonte.origem === "cache" ? `cache ${result.fonte.idadeCacheSegundos}s` : "origem direta"}</span>
      {result.camposAusentes.length > 0 ? (
        <>
          <span>•</span>
          <span>{result.camposAusentes.length} campo(s) ausente(s)</span>
        </>
      ) : null}
    </div>
  );
}

function ResultCard({ result, query }: { result: ExploreResult; query: string }) {
  const Icon = iconForType(result.tipo);

  return (
    <Link
      to={withExploreContext(result.href, query)}
      className="group block rounded-3xl border border-border/70 bg-card/85 p-5 transition hover:border-primary/40 hover:bg-card"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border/70 bg-secondary/60">
            <Icon className="h-5 w-5 text-primary" />
          </div>

          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold leading-6 text-foreground transition group-hover:text-primary">
                {result.titulo}
              </h3>
              {result.completude !== "completo" ? (
                <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-100">
                  dado parcial
                </Badge>
              ) : null}
            </div>

            {result.subtitulo ? (
              <p className="text-sm font-medium text-muted-foreground">{result.subtitulo}</p>
            ) : null}
            {result.descricao ? (
              <p className="line-clamp-3 text-sm leading-6 text-muted-foreground">{result.descricao}</p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {result.tags.slice(0, 4).map((tag) => (
                <Badge key={tag.label} variant="secondary" className="px-2.5 py-1 text-[11px]">
                  {tag.label}
                </Badge>
              ))}
            </div>

            <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
              {result.metadata.slice(0, 4).map((item) => (
                <div key={`${result.id}-${item.label}`}>
                  <span className="font-medium text-foreground">{item.label}:</span> {item.value}
                </div>
              ))}
            </div>
          </div>
        </div>

        <ArrowRight className="mt-1 h-4 w-4 flex-shrink-0 text-muted-foreground transition group-hover:text-primary" />
      </div>

      <div className="mt-4 border-t border-border/60 pt-4">
        <SourceMetaInline result={result} />
      </div>
    </Link>
  );
}

export default function Explore() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [draft, setDraft] = useState(searchParams.get("q") || "");
  const [history, setHistory] = useState<string[]>([]);
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);

  useEffect(() => {
    setHistory(readHistory());
  }, []);

  useEffect(() => {
    setDraft(searchParams.get("q") || "");
  }, [searchParams]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (draft.trim()) next.set("q", draft.trim());
      else next.delete("q");
      next.set("page", "1");
      setSearchParams(next, { replace: true });
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [draft]);

  const queryString = useMemo(() => buildQuery(searchParams), [searchParams]);
  const filtersActive = useMemo(() => {
    return ["entity", "house", "party", "state", "region", "status", "topic", "organ", "matterType"]
      .some((key) => Boolean(searchParams.get(key)));
  }, [searchParams]);

  const resultsQuery = useQuery({
    queryKey: ["explore-results", queryString],
    queryFn: () => fetchJson<ExploreResponse>(`/api/explore?${queryString}`),
  });

  const suggestionsQuery = useQuery({
    queryKey: ["explore-suggestions", draft, queryString],
    queryFn: () => {
      const next = new URLSearchParams(searchParams);
      if (draft.trim()) next.set("q", draft.trim());
      else next.delete("q");
      next.set("pageSize", "10");
      return fetchJson<ExploreSuggestionsResponse>(`/api/explore/suggestions?${next.toString()}`);
    },
    enabled: draft.trim().length >= 2,
  });

  useEffect(() => {
    const value = searchParams.get("q")?.trim();
    if (!value) return;
    const nextHistory = [value, ...history.filter((item) => item !== value)].slice(0, 6);
    setHistory(nextHistory);
    writeHistory(nextHistory);
  }, [searchParams.get("q")]);

  const data = resultsQuery.data;
  const query = searchParams.get("q") || "";

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.set("page", "1");
    setSearchParams(next);
  };

  const clearFilters = () => {
    setDraft("");
    setSearchParams(new URLSearchParams({ page: "1", pageSize: String(PAGE_SIZE) }));
  };

  const selectSuggestion = (label: string, href?: string | null) => {
    const nextHistory = [label, ...history.filter((item) => item !== label)].slice(0, 6);
    setHistory(nextHistory);
    writeHistory(nextHistory);
    setAutocompleteOpen(false);
    if (href) {
      navigate(withExploreContext(href, label));
      return;
    }
    setDraft(label);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="pt-24 md:pt-28">
        <section className="border-b border-border/50 bg-secondary/20">
          <div className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
            <div className="grid gap-8 xl:grid-cols-[1.12fr_0.88fr]">
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs uppercase tracking-[0.22em] text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Hub de descoberta cívica
                </div>

                <div className="space-y-3">
                  <h1 className="max-w-4xl text-4xl font-semibold tracking-tight md:text-5xl">
                    Explore pessoas, matérias, votações, regiões, partidos e órgãos públicos
                  </h1>
                  <p className="max-w-3xl text-base leading-7 text-muted-foreground">
                    Busca unificada com dados públicos oficiais, agrupamento por entidade, filtros reais e navegação contextual para as áreas centrais da plataforma.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <Card className="border-border/70 bg-card/80 p-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Resultados no recorte</div>
                    <div className="mt-2 text-3xl font-semibold">{data?.total ?? "—"}</div>
                  </Card>
                  <Card className="border-border/70 bg-card/80 p-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Fontes ativas</div>
                    <div className="mt-2 text-3xl font-semibold">
                      {data?.sync.sources.filter((source) => source.active).length ?? 0}
                    </div>
                  </Card>
                  <Card className="border-border/70 bg-card/80 p-4">
                    <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Última atualização</div>
                    <div className="mt-2 text-sm font-medium">
                      {data?.sync.updatedAt
                        ? new Date(data.sync.updatedAt).toLocaleString("pt-BR")
                        : "indisponível"}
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
                  {(data?.sync.sources ?? []).map((source) => (
                    <div key={source.id} className="rounded-2xl border border-border/70 bg-background/70 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-medium">{source.label}</div>
                          <div className="text-sm text-muted-foreground">{source.detail}</div>
                        </div>
                        <Badge
                          variant="outline"
                          className={
                            source.active
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100"
                              : "border-rose-500/30 bg-rose-500/10 text-rose-100"
                          }
                        >
                          {source.active ? "Ativa" : "Indisponível"}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </section>

        <section className="sticky top-20 z-30 border-b border-border/50 bg-background/95 backdrop-blur">
          <div className="mx-auto max-w-7xl px-4 py-4 md:px-6">
            <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onFocus={() => setAutocompleteOpen(true)}
                  placeholder="Buscar por político, partido, número de matéria, ementa, comissão, cidade, UF ou tema"
                  className="h-12 rounded-2xl pl-12 pr-4 text-base"
                  aria-label="Buscar na experiência Explorar"
                />

                {autocompleteOpen && draft.trim().length >= 2 ? (
                  <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] rounded-2xl border border-border/70 bg-popover shadow-2xl">
                    {suggestionsQuery.isLoading ? (
                      <div className="space-y-3 p-4">
                        {Array.from({ length: 4 }).map((_, index) => (
                          <Skeleton key={index} className="h-10 w-full rounded-xl" />
                        ))}
                      </div>
                    ) : suggestionsQuery.data?.suggestions.length ? (
                      <div className="max-h-[26rem] overflow-auto p-2">
                        {suggestionsQuery.data.suggestions.map((suggestion) => (
                          <button
                            key={suggestion.id}
                            type="button"
                            onClick={() => selectSuggestion(suggestion.label, suggestion.href)}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left transition hover:bg-secondary"
                          >
                            <div>
                              <div className="font-medium">{suggestion.label}</div>
                              <div className="text-sm text-muted-foreground">
                                {labelForType(suggestion.tipo)}{suggestion.subtitulo ? ` • ${suggestion.subtitulo}` : ""}
                              </div>
                            </div>
                            <div className="text-xs text-muted-foreground">{suggestion.fonte.nome}</div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 text-sm text-muted-foreground">
                        Sem sugestões oficiais para o termo atual.
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button variant="outline" onClick={() => resultsQuery.refetch()}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Atualizar
                </Button>
                <Button variant="outline" onClick={clearFilters}>
                  Limpar
                </Button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              <select
                value={searchParams.get("entity") || "all"}
                onChange={(event) => setParam("entity", event.target.value === "all" ? "" : event.target.value)}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm"
                aria-label="Filtrar por tipo de entidade"
              >
                <option value="all">Tudo</option>
                {data?.facets.resultTypes.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              <select
                value={searchParams.get("house") || ""}
                onChange={(event) => setParam("house", event.target.value)}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm"
                aria-label="Filtrar por casa legislativa"
              >
                <option value="">Todas as casas</option>
                {data?.facets.houses.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              <select
                value={searchParams.get("party") || ""}
                onChange={(event) => setParam("party", event.target.value)}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm"
                aria-label="Filtrar por partido"
              >
                <option value="">Todos os partidos</option>
                {data?.facets.parties.slice(0, 80).map((party) => (
                  <option key={party} value={party}>
                    {party}
                  </option>
                ))}
              </select>

              <select
                value={searchParams.get("state") || ""}
                onChange={(event) => setParam("state", event.target.value)}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm"
                aria-label="Filtrar por UF"
              >
                <option value="">Todas as UFs</option>
                {data?.facets.states.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>

              <select
                value={searchParams.get("organ") || ""}
                onChange={(event) => setParam("organ", event.target.value)}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm"
                aria-label="Filtrar por órgão"
              >
                <option value="">Todos os órgãos</option>
                {data?.facets.organs.slice(0, 80).map((organ) => (
                  <option key={organ} value={organ}>
                    {organ}
                  </option>
                ))}
              </select>

              <select
                value={searchParams.get("sort") || "relevance"}
                onChange={(event) => setParam("sort", event.target.value)}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm"
                aria-label="Ordenar resultados"
              >
                <option value="relevance">Relevância</option>
                <option value="updated">Atualização</option>
                <option value="activity">Atividade recente</option>
              </select>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-10">
          <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-muted-foreground">
                    {query
                      ? `Busca atual: "${query}"`
                      : "Estado inicial com dados oficiais carregados para descoberta."}
                  </div>
                  <div className="mt-1 text-lg font-semibold">
                    {resultsQuery.isLoading ? "Consultando fontes..." : `${data?.total ?? 0} resultado(s) neste recorte`}
                  </div>
                </div>

                {filtersActive || query ? (
                  <div className="flex flex-wrap gap-2">
                    {["entity", "house", "party", "state", "organ"].map((key) =>
                      searchParams.get(key) ? (
                        <Badge key={key} variant="secondary" className="px-3 py-1.5">
                          <Filter className="mr-2 h-3.5 w-3.5" />
                          {key}: {searchParams.get(key)}
                        </Badge>
                      ) : null,
                    )}
                  </div>
                ) : null}
              </div>

              <Card className="border-border/70 bg-card/80 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Exploração rápida</div>
                    <div className="mt-1 text-lg font-semibold">Navegue por categoria</div>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {(data?.shortcuts ?? []).map((shortcut) => (
                    <button
                      key={shortcut.id}
                      type="button"
                      onClick={() => setParam("entity", shortcut.id === "matter" ? "matter" : shortcut.id)}
                      className="rounded-2xl border border-border/70 bg-background/70 p-4 text-left transition hover:border-primary/40"
                    >
                      <div className="font-medium">{shortcut.label}</div>
                      <div className="mt-1 text-sm text-muted-foreground">{shortcut.description}</div>
                      <div className="mt-3 text-xs text-muted-foreground">
                        {shortcut.count !== null ? `${shortcut.count} no recorte atual` : "contagem indisponível"}
                      </div>
                    </button>
                  ))}
                </div>
              </Card>

              {resultsQuery.isLoading ? (
                <div className="grid gap-4">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Card key={index} className="border-border/70 bg-card/70 p-5">
                      <Skeleton className="h-6 w-48" />
                      <Skeleton className="mt-4 h-4 w-full" />
                      <Skeleton className="mt-2 h-4 w-3/4" />
                      <Skeleton className="mt-4 h-16 w-full" />
                    </Card>
                  ))}
                </div>
              ) : resultsQuery.isError ? (
                <Card className="border-rose-500/30 bg-rose-500/10 p-6">
                  <div className="text-lg font-semibold text-rose-100">Falha ao carregar a experiência Explorar</div>
                  <p className="mt-2 text-sm text-rose-50/90">
                    {(resultsQuery.error as Error).message}. Nenhum conteúdo fictício foi inserido para mascarar a indisponibilidade das fontes.
                  </p>
                </Card>
              ) : !data?.groups.length ? (
                <Card className="border-border/70 bg-card/80 p-6">
                  <div className="text-lg font-semibold">Nenhum resultado oficial para o recorte atual</div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Ajuste a busca, mude os filtros ou limpe o recorte para consultar outras entidades públicas.
                  </p>
                  <Button className="mt-4" variant="outline" onClick={clearFilters}>
                    Limpar busca e filtros
                  </Button>
                </Card>
              ) : (
                <div className="space-y-6">
                  {data.groups.map((group) => (
                    <section key={group.tipo} className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h2 className="text-2xl font-semibold">{group.titulo}</h2>
                          <p className="text-sm text-muted-foreground">{group.total} item(ns) nesta página</p>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => setParam("entity", group.tipo)}
                        >
                          Ver só {labelForType(group.tipo).toLowerCase()}
                        </Button>
                      </div>

                      <div className="grid gap-4">
                        {group.items.map((result) => (
                          <ResultCard key={result.id} result={result} query={query} />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}

              {data ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm text-muted-foreground">
                    Página {data.page} de {data.totalPages}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={data.page <= 1}
                      onClick={() => setParam("page", String(data.page - 1))}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="outline"
                      disabled={data.page >= data.totalPages}
                      onClick={() => setParam("page", String(data.page + 1))}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            <aside className="space-y-6">
              {history.length > 0 ? (
                <Card className="border-border/70 bg-card/80 p-5">
                  <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Sessão atual</div>
                  <div className="mt-1 text-lg font-semibold">Buscas recentes</div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {history.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setDraft(item)}
                        className="rounded-full border border-border/70 px-3 py-1.5 text-sm transition hover:border-primary/40 hover:text-primary"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </Card>
              ) : null}

              <Card className="border-border/70 bg-card/80 p-5">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Temas e filtros úteis</div>
                <div className="mt-1 text-lg font-semibold">Sugestões derivadas do recorte atual</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(data?.facets.topics.slice(0, 12) ?? []).map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setParam("topic", topic)}
                      className="rounded-full border border-border/70 bg-background/70 px-3 py-1.5 text-sm transition hover:border-primary/40 hover:text-primary"
                    >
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
                      <Link
                        key={item.id}
                        to={withExploreContext(item.href, query)}
                        className="block rounded-2xl border border-border/70 bg-background/70 p-4 transition hover:border-primary/40"
                      >
                        <div className="font-medium">{item.titulo}</div>
                        {item.subtitulo ? (
                          <div className="mt-1 text-sm text-muted-foreground">{item.subtitulo}</div>
                        ) : null}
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
                  A busca usa apenas dados oficiais ou derivações transparentes de dados oficiais já integrados no portal. Quando um campo não existe na origem, ele aparece como indisponível ou é omitido com clareza.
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
