import Header from "@/components/Header";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Star } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PoliticianListItem, PoliticianListMeta } from "@shared/api";
import {
  fetchPoliticiansList,
  PoliticianListResponse,
  prefetchPoliticianDetail,
  prefetchPoliticianPhoto,
  prefetchPoliticiansList,
} from "@/lib/politicians-client";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

function politicianImageSrc(slug: string, fotoUrl: string | null, updatedAt: string) {
  return `/api/politicos/${slug}/foto?v=${encodeURIComponent(updatedAt)}`;
}

function politicianPlaceholder(name: string) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="20" fill="#1d4ed8"/><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="44" font-weight="700">${name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase()}</text></svg>`,
  )}`;
}

type SortBy = "nome" | "risco" | "cargo";

function buildPages(current: number, total: number) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, total, current, current - 1, current + 1]);
  return [...pages]
    .filter((page) => page >= 1 && page <= total)
    .sort((left, right) => left - right);
}

export default function Politicos() {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [selectedParty, setSelectedParty] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [selectedHouse, setSelectedHouse] = useState<string | null>(null);
  const [activeOnly, setActiveOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("nome");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PoliticianListItem[]>([]);
  const [meta, setMeta] = useState<PoliticianListMeta>({
    page: 1,
    pageSize: 24,
    total: 0,
    totalPages: 1,
  });
  const [facets, setFacets] = useState<PoliticianListResponse["facets"]>({
    parties: [],
    states: [],
  });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function buildCurrentParams(targetPage = page) {
    const params = new URLSearchParams();
    if (debouncedSearchQuery) params.set("search", debouncedSearchQuery);
    if (selectedParty) params.set("party", selectedParty);
    if (selectedState) params.set("state", selectedState);
    if (selectedHouse) params.set("house", selectedHouse);
    if (activeOnly) params.set("activeOnly", "true");
    params.set("page", String(targetPage));
    params.set("pageSize", "24");
    return params;
  }

  function buildFallbackAllParams(targetPage = page) {
    const params = buildCurrentParams(targetPage);
    params.delete("activeOnly");
    return params;
  }

  function prefetchPoliticianCard(politician: PoliticianListItem) {
    prefetchPoliticianPhoto(politician.slug, politician.fotoUrl, politician.updatedAt);
    prefetchPoliticianDetail(politician.slug);
  }

  useEffect(() => {
    setPage(1);
  }, [debouncedSearchQuery, selectedParty, selectedState, selectedHouse, activeOnly]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [searchQuery]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const hasVisibleItems = items.length > 0;
        setLoading(!hasVisibleItems);
        setIsRefreshing(hasVisibleItems);
        let data = await fetchPoliticiansList(buildCurrentParams(), controller.signal);
        if (
          activeOnly &&
          debouncedSearchQuery.trim().length >= 2 &&
          (data.items?.length ?? 0) === 0
        ) {
          data = await fetchPoliticiansList(buildFallbackAllParams(), controller.signal);
        }
        if (active) {
          setItems(data.items ?? []);
          setMeta(
            data.meta ?? {
              page: 1,
              pageSize: 24,
              total: 0,
              totalPages: 1,
            },
          );
          setFacets(data.facets ?? { parties: [], states: [] });
          setError(null);
        }
      } catch (_error) {
        if (active && !controller.signal.aborted) {
          try {
            const fallback = await fetchPoliticiansList(buildFallbackAllParams(), controller.signal);
            if (active) {
              setItems(fallback.items ?? []);
              setMeta(
                fallback.meta ?? {
                  page: 1,
                  pageSize: 24,
                  total: 0,
                  totalPages: 1,
                },
              );
              setFacets(fallback.facets ?? { parties: [], states: [] });
              setError(null);
              return;
            }
          } catch {
            // mantém a falha original abaixo
          }

          setError("Nao foi possivel carregar os politicos agora.");
        }
      } finally {
        if (active) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [page, debouncedSearchQuery, selectedParty, selectedState, selectedHouse, activeOnly]);



  useEffect(() => {
    if (items.length === 0) {
      return;
    }

    if (meta.page < meta.totalPages) {
      prefetchPoliticiansList(buildCurrentParams(meta.page + 1));
    }

    for (const politician of items.slice(0, 8)) {
      prefetchPoliticianCard(politician);
    }
  }, [items, meta.page, meta.totalPages]);

  const sortedPoliticians = [...items].sort((a, b) => {
    switch (sortBy) {
      case "risco":
        return b.scoreRisco - a.scoreRisco;
      case "cargo":
        return a.cargo.localeCompare(b.cargo);
      case "nome":
      default:
        return a.nome.localeCompare(b.nome);
    }
  });

  const pages = buildPages(meta.page, meta.totalPages);
  const showInitialSkeleton = loading && items.length === 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28">

        {/* Hero + Busca */}
        <section className="border-b border-border/30 bg-secondary/30 py-8 md:py-12">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <h1 className="mb-2 text-3xl font-bold text-foreground md:text-4xl">Políticos</h1>
            <p className="mb-6 text-muted-foreground">
              Índice com dados públicos sincronizados da Câmara, Senado e TSE.
            </p>

            {/* Busca por nome */}
            <div className="relative mb-6 max-w-2xl">
              <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Busque por nome, partido ou cargo"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-border bg-input py-3 pl-12 pr-4 text-base text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            {/* Filtros inline */}
            <div className="grid gap-4 md:grid-cols-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Partido</label>
                <select value={selectedParty || ""} onChange={(e) => setSelectedParty(e.target.value || null)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary">
                  <option value="">Todos</option>
                  {facets.parties.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Estado</label>
                <select value={selectedState || ""} onChange={(e) => setSelectedState(e.target.value || null)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary">
                  <option value="">Todos</option>
                  {facets.states.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Origem</label>
                <select value={selectedHouse || ""} onChange={(e) => setSelectedHouse(e.target.value || null)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary">
                  <option value="">Todas</option>
                  <option value="camara">Câmara</option>
                  <option value="senado">Senado</option>
                  <option value="tse">TSE / histórico eleitoral</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mandato</label>
                <select value={activeOnly ? "ativos" : "todos"} onChange={(e) => setActiveOnly(e.target.value === "ativos")}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary">
                  <option value="todos">Todos</option>
                  <option value="ativos">Somente em exercício</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ordenar por</label>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary">
                  <option value="nome">Nome</option>
                  <option value="risco">Score de confiabilidade</option>
                  <option value="cargo">Cargo</option>
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>
                {showInitialSkeleton ? "Carregando..." : `${meta.total.toLocaleString("pt-BR")} político(s) encontrado(s)`}
              </span>
              {isRefreshing && (
                <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  Atualizando resultados...
                </span>
              )}
            </div>
          </div>
        </section>

        <section className="py-8 md:py-12">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            {error ? (
              <div className="rounded-lg border border-destructive/40 bg-card p-6 text-destructive">
                {error}
              </div>
            ) : null}

            {!showInitialSkeleton && sortedPoliticians.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-lg text-muted-foreground">Nenhum politico encontrado.</p>
              </div>
            ) : null}

            {showInitialSkeleton ? (
              <div className="space-y-4">
                {Array.from({ length: 6 }, (_, index) => (
                  <div
                    key={`politician-list-skeleton-${index}`}
                    className="rounded-lg border border-border bg-card p-6"
                  >
                    <div className="flex gap-6">
                      <Skeleton className="h-20 w-20 rounded-lg md:h-24 md:w-24" />
                      <div className="min-w-0 flex-1 space-y-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-2">
                            <Skeleton className="h-3 w-28" />
                            <Skeleton className="h-7 w-56" />
                            <div className="flex gap-2">
                              <Skeleton className="h-6 w-16 rounded-full" />
                              <Skeleton className="h-6 w-12 rounded-full" />
                              <Skeleton className="h-6 w-20 rounded-full" />
                            </div>
                          </div>
                          <Skeleton className="h-8 w-24 rounded-full" />
                        </div>
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-10/12" />
                        <div className="grid grid-cols-3 gap-4 md:gap-6">
                          <Skeleton className="h-16 w-full rounded-lg" />
                          <Skeleton className="h-16 w-full rounded-lg" />
                          <Skeleton className="h-16 w-full rounded-lg" />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {sortedPoliticians.map((politician) => (
                  <Link
                    key={politician.id}
                    to={`/politicos/${politician.slug}`}
                    className="group block rounded-lg border border-border bg-card p-6 transition hover:border-primary/50"
                    onMouseEnter={() => prefetchPoliticianCard(politician)}
                    onFocus={() => prefetchPoliticianCard(politician)}
                  >
                    <div className="flex gap-6">
                      <div className="flex-shrink-0">
                        {politician.fotoUrl || politician.slug ? (
                          <img
                            src={politicianImageSrc(politician.slug, politician.fotoUrl, politician.updatedAt)}
                            alt={politician.nome}
                            className="h-20 w-20 rounded-lg object-cover md:h-24 md:w-24"
                            loading="lazy"
                            onError={(event) => {
                              const target = event.currentTarget;
                              if (target.dataset.failed === "1") {
                                target.src = politicianPlaceholder(politician.nome);
                                return;
                              }
                              target.dataset.failed = "1";
                              target.src = `/api/politicos/${politician.slug}/foto?v=${encodeURIComponent(politician.updatedAt)}`;
                            }}
                          />
                        ) : (
                          <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 text-3xl md:h-24 md:w-24">
                            PF
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex items-start justify-between gap-4">
                          <div>
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">
                              {politician.cargo}
                            </p>
                            <h3 className="text-lg font-bold text-foreground transition group-hover:text-primary md:text-xl">
                              {politician.nome}
                            </h3>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {politician.partido ? (
                                <span className="rounded border border-blue-500/30 bg-blue-900/20 px-2 py-1 text-sm font-semibold text-blue-300">
                                  {politician.partido}
                                </span>
                              ) : null}
                              {politician.estado ? (
                                <span className="text-xs text-muted-foreground">
                                  {politician.estado}
                                </span>
                              ) : null}
                              <span className="text-xs text-muted-foreground">
                                {politician.casa}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 rounded-full bg-yellow-900/20 px-3 py-1 text-yellow-400">
                            <Star className="h-3 w-3 fill-current" />
                            <span className="text-xs font-semibold">
                              {politician.ideologiaEstimada}
                            </span>
                          </div>
                        </div>

                        <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
                          {politician.resumo}
                        </p>

                        <div className="grid grid-cols-3 gap-4 text-sm md:gap-6">
                          <div>
                            <p className="text-xs uppercase text-muted-foreground">
                              Score de confiabilidade
                            </p>
                            <p className="mt-1 text-2xl font-bold text-foreground">
                              {politician.scoreRisco}
                              <span className="ml-1 text-lg text-muted-foreground">/100</span>
                            </p>
                          </div>
                          <div>
                            <p className="text-xs uppercase text-muted-foreground">Nivel</p>
                            <p className="mt-1 text-lg font-bold text-foreground">
                              {politician.nivelRisco}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs uppercase text-muted-foreground">Status</p>
                            <p className="mt-1 text-lg font-bold text-foreground">
                              {politician.statusAtual ?? "N/D"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {meta.totalPages > 1 ? (
              <div className="mt-10">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        href="#"
                        onClick={(event) => {
                          event.preventDefault();
                          if (meta.page > 1) {
                            setPage(meta.page - 1);
                          }
                        }}
                      />
                    </PaginationItem>

                    {pages.map((pageNumber, index) => {
                      const previous = pages[index - 1];
                      const needsEllipsis = previous && pageNumber - previous > 1;

                      return (
                        <div key={pageNumber} className="contents">
                          {needsEllipsis ? (
                            <PaginationItem>
                              <PaginationEllipsis />
                            </PaginationItem>
                          ) : null}
                          <PaginationItem>
                            <PaginationLink
                              href="#"
                              isActive={pageNumber === meta.page}
                              onClick={(event) => {
                                event.preventDefault();
                                setPage(pageNumber);
                              }}
                            >
                              {pageNumber}
                            </PaginationLink>
                          </PaginationItem>
                        </div>
                      );
                    })}

                    <PaginationItem>
                      <PaginationNext
                        href="#"
                        onClick={(event) => {
                          event.preventDefault();
                          if (meta.page < meta.totalPages) {
                            setPage(meta.page + 1);
                          }
                        }}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
