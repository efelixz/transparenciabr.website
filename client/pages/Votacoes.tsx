import { safeHref } from "@shared/safe-url";
import {formatDateBR, formatDateTimeBR, labelCasa } from "@/lib/format";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  Database,
  ListFilter,
  RefreshCw,
  Search,
} from "lucide-react";
import Header from "@/components/Header";
import SourceTransparencyCard from "@/components/SourceTransparencyCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { LegislativeAgendaResponse, LegislativeListResponse, LegislativeMatterListItem } from "@shared/api";

const PAGE_SIZE = 18;

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    if (payload?.code === "DATABASE_UNAVAILABLE") throw new Error("Banco de dados temporariamente indisponível. Tente novamente em instantes.");
    throw new Error(payload?.message || "Falha ao consultar fonte oficial.");
  }
  return response.json();
}

function statusVariant(value: string | null) {
  const text = (value || "").toLowerCase();
  if (text.includes("aprov")) return "border-emerald-500/30 bg-emerald-500/10 text-emerald-100";
  if (text.includes("reje")) return "border-rose-500/30 bg-rose-500/10 text-rose-100";
  if (text.includes("tramit")) return "border-sky-500/30 bg-sky-500/10 text-sky-100";
  return "border-border bg-secondary/40 text-foreground";
}

function buildQueryString(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  next.set("pageSize", String(PAGE_SIZE));
  return next.toString();
}

function MatterCard({ item }: { item: LegislativeMatterListItem }) {
  return (
    <Card className="flex h-full flex-col justify-between border-border/70 bg-card/80 p-5">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold">
            {item.codigoExibivel}
          </span>
          <Badge variant="outline" className={statusVariant(item.situacaoAtual)}>
            {item.situacaoAtual || "indisponível"}
          </Badge>
          <Badge variant="outline">
            {labelCasa(item.casa)}
          </Badge>
          {item.completude !== "completo" ? (
            <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-100">
              dado incompleto
            </Badge>
          ) : null}
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-semibold leading-6">{item.ementaOficial || "Ementa indisponível"}</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            {item.resumoFiel || "Resumo indisponível na fonte oficial."}
          </p>
        </div>

        <div className="grid gap-2 text-sm text-muted-foreground">
          <div>Órgão atual: {item.orgaoAtual || "indisponível"}</div>
          <div>Última movimentação: {item.dataUltimaMovimentacao ? formatDateTimeBR(item.dataUltimaMovimentacao) : "indisponível"}</div>
          <div>Autores: {item.autores.length ? item.autores.map((a) => a.nome).join(", ") : "indisponível"}</div>
          <div>Resultado da última votação importada: {item.resultadoVotacao || "não informado ou ainda não coletado"}</div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          Fonte: {item.fonte.nome} • coleta {formatDateTimeBR(item.coletadoEm)}
        </span>
        <Button asChild size="sm">
          <Link to={`/votacoes/${item.id}`}>Ver detalhes</Link>
        </Button>
      </div>
    </Card>
  );
}

export default function Votacoes() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchDraft, setSearchDraft] = useState(searchParams.get("search") || "");

  useEffect(() => {
    const handler = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (searchDraft) next.set("search", searchDraft);
      else next.delete("search");
      next.set("page", "1");
      setSearchParams(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(handler);
  }, [searchDraft]);

  const queryString = useMemo(() => buildQueryString(searchParams), [searchParams]);
  const filters = useMemo(
    () => ({
      house: searchParams.get("house") || "",
      type: searchParams.get("type") || "",
      status: searchParams.get("status") || "",
      sort: searchParams.get("sort") || "atividade",
      page: Number(searchParams.get("page") || "1"),
    }),
    [searchParams],
  );

  const listQuery = useQuery({
    queryKey: ["legislative-list", queryString],
    queryFn: () => fetchJson<LegislativeListResponse>(`/api/legislativo/materias?${queryString}`),
  });

  const agendaQuery = useQuery({
    queryKey: ["legislative-agenda", searchParams.get("house") || "all"],
    queryFn: () =>
      fetchJson<LegislativeAgendaResponse>(
        `/api/legislativo/agenda${searchParams.get("house") ? `?house=${searchParams.get("house")}` : ""}`,
      ),
  });

  const applyParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.set("page", "1");
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchDraft("");
    setSearchParams(new URLSearchParams({ page: "1", pageSize: String(PAGE_SIZE), sort: "atividade" }));
  };

  const listData = listQuery.data;
  const agendaData = agendaQuery.data;
  const AGENDA_PAGE_SIZE = 4;
  const [agendaPage, setAgendaPage] = useState(1);
  const agendaItems = agendaData?.items ?? [];
  const agendaPages = Math.max(1, Math.ceil(agendaItems.length / AGENDA_PAGE_SIZE));
  const currentAgendaPage = Math.min(agendaPage, agendaPages);
  const agendaPageItems = agendaItems.slice((currentAgendaPage - 1) * AGENDA_PAGE_SIZE, currentAgendaPage * AGENDA_PAGE_SIZE);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="pt-24 md:pt-28">

        {/* Cabeçalho da página */}
        <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
          <div className="grid gap-8 xl:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-5">
              <div className="space-y-3">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Painel legislativo oficial</div>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl md:text-5xl">Votações e matérias legislativas</h1>
                <p className="max-w-3xl text-base leading-7 text-muted-foreground">
                  Acompanhe matérias, tramitações, pautas, sessões e votações da Câmara e do Senado com base exclusivamente em fontes oficiais verificáveis.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>
                  Registros retornados: <strong className="text-foreground">{listData?.total ?? "—"}</strong>
                </span>
                <span>
                  Última atualização:{" "}
                  <strong className="text-foreground">
                    {listData?.syncStatus?.ultimaAtualizacao
                      ? formatDateTimeBR(listData.syncStatus.ultimaAtualizacao)
                      : "indisponível"}
                  </strong>
                </span>
                <span>
                  Fontes ativas:{" "}
                  <strong className="text-foreground">
                    {listData?.syncStatus?.fontesAtivas?.filter((s) => s.ativo).length ?? "—"}
                  </strong>
                </span>
              </div>
            </div>

            <Card className="border-border/70 bg-card/70 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Sincronização</div>
                  <div className="mt-1 text-lg font-semibold">Fontes oficiais conectadas</div>
                </div>
                <Database className="h-5 w-5 text-primary" />
              </div>
              <div className="space-y-3">
                {(listData?.syncStatus?.fontesAtivas || []).map((source) => (
                  <div key={source.nome} className="rounded-2xl border border-border/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <div className="font-medium">{source.nome}</div>
                        <div className="text-sm text-muted-foreground">{source.detalhe}</div>
                      </div>
                      <Badge variant="outline" className={source.ativo ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100" : "border-rose-500/30 bg-rose-500/10 text-rose-100"}>
                        {source.ativo ? "Ativa" : "Falha"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>

        {/* Filtros inline */}
        <section className="border-b border-border/70 bg-background/95">
          <div className="mx-auto max-w-7xl px-4 py-4 md:px-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.3fr_repeat(4,0.7fr)_auto]">
              <div className="sm:col-span-2 lg:col-span-3 xl:col-span-1">
                <label htmlFor="votacoes-busca" className="mb-1 block text-sm font-medium">Buscar matérias</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="votacoes-busca" value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} className="pl-9" placeholder="Buscar por código, ementa, tema, autor, relator, partido ou comissão" />
                </div>
              </div>
              <label className="block text-sm font-medium" htmlFor="votacoes-casa">Casa
                <select id="votacoes-casa" value={filters.house} onChange={(e) => applyParam("house", e.target.value)} className="mt-1 block h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">Todas as casas</option>
                  <option value="camara">Câmara</option>
                  <option value="senado">Senado</option>
                </select>
              </label>
              <label className="block text-sm font-medium" htmlFor="votacoes-tipo">Tipo
                <Input id="votacoes-tipo" value={filters.type} onChange={(e) => applyParam("type", e.target.value.toUpperCase())} placeholder="Tipo" className="mt-1" />
              </label>
              <label className="block text-sm font-medium" htmlFor="votacoes-situacao">Situação
                <Input id="votacoes-situacao" value={filters.status} onChange={(e) => applyParam("status", e.target.value)} placeholder="Situação" className="mt-1" />
              </label>
              <label className="block text-sm font-medium" htmlFor="votacoes-ordenar">Ordenar
                <select id="votacoes-ordenar" value={filters.sort} onChange={(e) => applyParam("sort", e.target.value)} className="mt-1 block h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="atividade">Atividade recente</option>
                  <option value="atualizacao">Última atualização</option>
                  <option value="data">Data de apresentação</option>
                </select>
              </label>
              <div className="flex flex-wrap items-end justify-end gap-2 sm:col-span-2 lg:col-span-1">
                <Button variant="outline" onClick={() => listQuery.refetch()} aria-label="Atualizar"><RefreshCw className="h-4 w-4" /></Button>
                <Button variant="outline" onClick={clearFilters}>Limpar filtros</Button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { label: "Pautadas", value: listData?.aggregates?.pautadas != null ? String(listData.aggregates.pautadas) : "—" },
                { label: "Em tramitação", value: listData?.aggregates?.emTramitacao != null ? String(listData.aggregates.emTramitacao) : "—" },
                { label: "Com votação", value: listData?.aggregates?.comVotacao != null ? String(listData.aggregates.comVotacao) : "—" },
                { label: "Atualizadas recentemente", value: listData?.aggregates?.atualizadasRecentemente != null ? String(listData.aggregates.atualizadasRecentemente) : "—" },
              ].map((pill) => (
                <Badge key={pill.label} variant="secondary" className="px-3 py-1.5 text-xs">{pill.label}: {pill.value}</Badge>
              ))}
              <Button size="sm" variant={searchParams.get("comVotacao") === "true" ? "default" : "outline"}
                onClick={() => applyParam("comVotacao", searchParams.get("comVotacao") === "true" ? "" : "true")}>
                Só com voto nominal importado
              </Button>
              <Button size="sm" variant={searchParams.get("approved") === "true" ? "default" : "outline"}
                onClick={() => applyParam("approved", searchParams.get("approved") === "true" ? "" : "true")}>
                Aprovadas (resultado importado)
              </Button>
              <Button size="sm" variant={searchParams.get("rejected") === "true" ? "default" : "outline"}
                onClick={() => applyParam("rejected", searchParams.get("rejected") === "true" ? "" : "true")}>
                Rejeitadas (resultado importado)
              </Button>
            </div>
            {listData?.aggregates?.coberturaVotosNominais ? (
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Cobertura de votos nominais: {listData.aggregates.coberturaVotosNominais.totalVotos} votos em{" "}
                {listData.aggregates.coberturaVotosNominais.totalVotacoes} votações de{" "}
                {listData.aggregates.coberturaVotosNominais.materiasComVotos} matérias
                {listData.aggregates.coberturaVotosNominais.periodoInicio
                  ? `, de ${formatDateBR(listData.aggregates.coberturaVotosNominais.periodoInicio)} a ${formatDateBR(listData.aggregates.coberturaVotosNominais.periodoFim)}`
                  : ""}
                {listData.aggregates.coberturaVotosNominais.ultimaColeta
                  ? ` • última coleta ${formatDateTimeBR(listData.aggregates.coberturaVotosNominais.ultimaColeta)}`
                  : ""}
                . {listData.aggregates.coberturaVotosNominais.observacao}
              </p>
            ) : null}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-12">
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr] 2xl:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {(listData?.aggregates?.distribuicaoPorCasa || []).map((item) => (
                  <Card key={item.label} className="border-border/70 bg-card/70 p-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">{item.label}</div>
                    <div className="mt-3 text-3xl font-semibold">{item.total}</div>
                  </Card>
                ))}
              </div>

              {listQuery.isLoading ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Card key={index} className="h-64 animate-pulse border-border/70 bg-card/60" />
                  ))}
                </div>
              ) : listQuery.isError ? (
                <Card className="border-rose-500/30 bg-rose-500/10 p-6">
                  <div className="text-lg font-semibold text-rose-100">Falha ao carregar matérias oficiais</div>
                  <p className="mt-2 text-sm text-rose-50/90">
                    {(listQuery.error as Error).message}. A página não exibirá conteúdo fictício enquanto a integração oficial estiver indisponível.
                  </p>
                  <Button className="mt-4" variant="outline" onClick={() => listQuery.refetch()} disabled={listQuery.isFetching}>
                    {listQuery.isFetching ? "Tentando novamente..." : "Tentar novamente"}
                  </Button>
                </Card>
              ) : !listData?.items.length ? (
                <Card className="border-border/70 bg-card/70 p-6">
                  <div className="text-lg font-semibold">Nenhum resultado para os filtros atuais</div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Ajuste a busca ou limpe os filtros para consultar outras matérias oficiais.
                  </p>
                  <Button className="mt-4" variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {listData.items.map((item) => (
                    <MatterCard key={item.id} item={item} />
                  ))}
                </div>
              )}

              {listData ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-muted-foreground">
                    Página {listData.page} de {listData.totalPages}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={listData.page <= 1}
                      onClick={() => applyParam("page", String(listData.page - 1))}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="outline"
                      disabled={listData.page >= listData.totalPages}
                      onClick={() => applyParam("page", String(listData.page + 1))}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            <aside className="space-y-6">
              <Card className="border-border/70 bg-card/70 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Agenda legislativa</div>
                    <div className="mt-1 text-lg font-semibold">Sessões e reuniões oficiais</div>
                  </div>
                  <CalendarDays className="h-5 w-5 text-primary" />
                </div>

                {agendaQuery.isLoading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="h-24 animate-pulse rounded-2xl bg-secondary/60" />
                    ))}
                  </div>
                ) : agendaQuery.isError ? (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-100">
                    {(agendaQuery.error as Error).message}
                  </div>
                ) : agendaItems.length ? (
                  <div className="space-y-3">
                    {agendaPageItems.map((event) => (
                      <Card key={event.id} className="border-border/60 bg-background/60 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                          <Badge variant="outline">{labelCasa(event.casa)}</Badge>
                          <span className="text-xs text-muted-foreground">
                            {event.dataHoraInicio
                              ? formatDateTimeBR(event.dataHoraInicio)
                              : "indisponível"}
                          </span>
                        </div>
                        <div className="mt-3 font-medium">{event.tipo}</div>
                        <div className="mt-1 line-clamp-5 whitespace-pre-line break-words text-sm leading-6 text-muted-foreground">{event.descricao}</div>
                        <div className="mt-3 text-xs text-muted-foreground">
                          Órgão: {event.orgao || "indisponível"} • Situação: {event.situacao || "indisponível"}
                        </div>
                        {event.linksOficiais[0] ? (
                          <a
                            href={safeHref(event.linksOficiais[0].url)}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
                          >
                            Abrir fonte oficial
                          </a>
                        ) : null}
                      </Card>
                    ))}
                    {agendaPages > 1 ? (
                      <nav aria-label="Páginas da agenda" className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <Button variant="outline" size="sm" disabled={currentAgendaPage <= 1} onClick={() => setAgendaPage(currentAgendaPage - 1)}>
                          Anterior
                        </Button>
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          {Array.from({ length: agendaPages }).map((_, index) => {
                            const page = index + 1;
                            return (
                              <Button
                                key={page}
                                variant={page === currentAgendaPage ? "default" : "ghost"}
                                size="sm"
                                aria-current={page === currentAgendaPage ? "page" : undefined}
                                onClick={() => setAgendaPage(page)}
                              >
                                {page}
                              </Button>
                            );
                          })}
                        </div>
                        <Button variant="outline" size="sm" disabled={currentAgendaPage >= agendaPages} onClick={() => setAgendaPage(currentAgendaPage + 1)}>
                          Próxima
                        </Button>
                      </nav>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-border/60 bg-background/60 p-4 text-sm text-muted-foreground">
                    Nenhuma agenda oficial disponível para o recorte atual. Não exibimos eventos fictícios.
                  </div>
                )}
              </Card>

              {listData?.aggregates?.ultimasAtualizacoes?.[0] ? (
                <SourceTransparencyCard
                  source={listData.aggregates.ultimasAtualizacoes[0].fonte}
                  missingFields={listData.aggregates.ultimasAtualizacoes[0].camposAusentes}
                  links={listData.aggregates.ultimasAtualizacoes[0].linksOficiais}
                />
              ) : null}

              <Card className="border-border/70 bg-card/70 p-5">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <ListFilter className="h-4 w-4 text-primary" />
                  Últimas atualizações oficiais
                </div>
                <div className="space-y-3">
                  {(listData?.aggregates?.ultimasAtualizacoes || []).map((item) => (
                    <div key={item.id} className="rounded-2xl border border-border/60 p-3">
                      <Link to={`/votacoes/${item.id}`} className="font-medium hover:text-primary">
                        {item.codigoExibivel}
                      </Link>
                      <div className="mt-1 text-sm text-muted-foreground">
                        {item.dataUltimaMovimentacao
                          ? formatDateTimeBR(item.dataUltimaMovimentacao)
                          : "indisponível"}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </aside>
          </div>
        </section>
      </main>
    </div>
  );
}
