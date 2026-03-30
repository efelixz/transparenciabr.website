import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  Database,
  LayoutGrid,
  ListFilter,
  RefreshCw,
  Search,
  Table2,
} from "lucide-react";
import Header from "@/components/Header";
import SourceTransparencyCard from "@/components/SourceTransparencyCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
            {item.casa === "camara" ? "Câmara" : "Senado"}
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
          <div>Última movimentação: {item.dataUltimaMovimentacao ? new Date(item.dataUltimaMovimentacao).toLocaleString("pt-BR") : "indisponível"}</div>
          <div>Autores: {item.autores.length ? item.autores.map((author) => author.nome).join(", ") : "indisponível"}</div>
          <div>Resultado: {item.resultadoVotacao || "indisponível"}</div>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          Fonte: {item.fonte.nome} • coleta {new Date(item.coletadoEm).toLocaleString("pt-BR")}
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
  const [viewMode, setViewMode] = useState(searchParams.get("view") || "cards");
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28">
        <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
          <div className="grid gap-8 xl:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-5">
              <div className="space-y-3">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Painel legislativo oficial</div>
                <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">Votações e matérias legislativas</h1>
                <p className="max-w-3xl text-base leading-7 text-muted-foreground">
                  Acompanhe matérias, tramitações, pautas, sessões e votações da Câmara e do Senado com base exclusiva em fontes oficiais verificáveis.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>
                  Registros retornados: <strong className="text-foreground">{listData?.total ?? "—"}</strong>
                </span>
                <span>
                  Última atualização:{" "}
                  <strong className="text-foreground">
                    {listData?.syncStatus.ultimaAtualizacao
                      ? new Date(listData.syncStatus.ultimaAtualizacao).toLocaleString("pt-BR")
                      : "indisponível"}
                  </strong>
                </span>
                <span>
                  Fontes ativas:{" "}
                  <strong className="text-foreground">
                    {listData?.syncStatus.fontesAtivas.filter((source) => source.ativo).length ?? 0}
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
                {(listData?.syncStatus.fontesAtivas || []).map((source) => (
                  <div key={source.nome} className="rounded-2xl border border-border/60 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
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

          <div className="sticky top-20 z-20 mt-8 space-y-4 rounded-3xl border border-border/70 bg-background/95 p-4 backdrop-blur">
            <div className="grid gap-3 lg:grid-cols-[1.3fr_repeat(4,0.7fr)_auto]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                  className="pl-9"
                  placeholder="Buscar por código, ementa, tema, autor, relator, partido ou comissão"
                  aria-label="Buscar matérias legislativas"
                />
              </div>

              <select
                value={filters.house}
                onChange={(event) => applyParam("house", event.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                aria-label="Filtrar por casa legislativa"
              >
                <option value="">Todas as casas</option>
                <option value="camara">Câmara</option>
                <option value="senado">Senado</option>
              </select>

              <Input
                value={filters.type}
                onChange={(event) => applyParam("type", event.target.value.toUpperCase())}
                placeholder="Tipo"
                aria-label="Filtrar por tipo de matéria"
              />

              <Input
                value={filters.status}
                onChange={(event) => applyParam("status", event.target.value)}
                placeholder="Situação"
                aria-label="Filtrar por situação"
              />

              <select
                value={filters.sort}
                onChange={(event) => applyParam("sort", event.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                aria-label="Ordenar resultados"
              >
                <option value="atividade">Atividade recente</option>
                <option value="atualizacao">Última atualização</option>
                <option value="data">Data de apresentação</option>
              </select>

              <div className="flex items-center justify-end gap-2">
                <Button variant="outline" onClick={() => listQuery.refetch()} aria-label="Atualizar dados">
                  <RefreshCw className="h-4 w-4" />
                </Button>
                <Button variant="outline" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "Pautadas", key: "pautadas", value: String(listData?.aggregates.pautadas ?? 0) },
                  { label: "Em tramitação", key: "emTramitacao", value: String(listData?.aggregates.emTramitacao ?? 0) },
                  { label: "Com votação", key: "comVotacao", value: String(listData?.aggregates.comVotacao ?? 0) },
                  { label: "Atualizadas recentemente", key: "atualizadas", value: String(listData?.aggregates.atualizadasRecentemente ?? 0) },
                ].map((pill) => (
                  <Badge key={pill.key} variant="secondary" className="px-3 py-1.5 text-xs">
                    {pill.label}: {pill.value}
                  </Badge>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant={viewMode === "cards" ? "default" : "outline"}
                  onClick={() => setViewMode("cards")}
                >
                  <LayoutGrid className="mr-2 h-4 w-4" />
                  Cards
                </Button>
                <Button
                  variant={viewMode === "table" ? "default" : "outline"}
                  onClick={() => setViewMode("table")}
                >
                  <Table2 className="mr-2 h-4 w-4" />
                  Tabela
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {(listData?.aggregates.distribuicaoPorCasa || []).map((item) => (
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
              ) : viewMode === "cards" ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {listData.items.map((item) => (
                    <MatterCard key={item.id} item={item} />
                  ))}
                </div>
              ) : (
                <Card className="border-border/70 bg-card/70 p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Matéria</TableHead>
                        <TableHead>Casa</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead>Órgão</TableHead>
                        <TableHead>Atualização</TableHead>
                        <TableHead>Resultado</TableHead>
                        <TableHead>Fonte</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {listData.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <Link to={`/votacoes/${item.id}`} className="font-medium hover:text-primary">
                              {item.codigoExibivel}
                            </Link>
                            <div className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                              {item.ementaOficial || "Ementa indisponível"}
                            </div>
                          </TableCell>
                          <TableCell>{item.casa === "camara" ? "Câmara" : "Senado"}</TableCell>
                          <TableCell>{item.tipoMateria || "indisponível"}</TableCell>
                          <TableCell>{item.situacaoAtual || "indisponível"}</TableCell>
                          <TableCell>{item.orgaoAtual || "indisponível"}</TableCell>
                          <TableCell>
                            {item.dataUltimaMovimentacao
                              ? new Date(item.dataUltimaMovimentacao).toLocaleString("pt-BR")
                              : "indisponível"}
                          </TableCell>
                          <TableCell>{item.resultadoVotacao || "indisponível"}</TableCell>
                          <TableCell>{item.fonte.nome}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              )}

              {listData ? (
                <div className="flex items-center justify-between gap-3">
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
                ) : agendaData?.items.length ? (
                  <div className="space-y-3">
                    {agendaData.items.map((event) => (
                      <Card key={event.id} className="border-border/60 bg-background/60 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <Badge variant="outline">{event.casa === "camara" ? "Câmara" : "Senado"}</Badge>
                          <span className="text-xs text-muted-foreground">
                            {event.dataHoraInicio
                              ? new Date(event.dataHoraInicio).toLocaleString("pt-BR")
                              : "indisponível"}
                          </span>
                        </div>
                        <div className="mt-3 font-medium">{event.tipo}</div>
                        <div className="mt-1 text-sm leading-6 text-muted-foreground">{event.descricao}</div>
                        <div className="mt-3 text-xs text-muted-foreground">
                          Órgão: {event.orgao || "indisponível"} • Situação: {event.situacao || "indisponível"}
                        </div>
                        {event.linksOficiais[0] ? (
                          <a
                            href={event.linksOficiais[0].url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-3 inline-flex text-sm font-medium text-primary hover:underline"
                          >
                            Abrir fonte oficial
                          </a>
                        ) : null}
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-border/60 bg-background/60 p-4 text-sm text-muted-foreground">
                    Nenhuma agenda oficial disponível para o recorte atual. Não exibimos eventos fictícios.
                  </div>
                )}
              </Card>

              {listData?.aggregates.ultimasAtualizacoes[0] ? (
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
                  {(listData?.aggregates.ultimasAtualizacoes || []).map((item) => (
                    <div key={item.id} className="rounded-2xl border border-border/60 p-3">
                      <Link to={`/votacoes/${item.id}`} className="font-medium hover:text-primary">
                        {item.codigoExibivel}
                      </Link>
                      <div className="mt-1 text-sm text-muted-foreground">
                        {item.dataUltimaMovimentacao
                          ? new Date(item.dataUltimaMovimentacao).toLocaleString("pt-BR")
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
