import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search, Users, RefreshCw, Info } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { PoliticianListItem } from "@shared/api";
import type { PoliticianListResponse } from "@/lib/politicians-client";

const PAGE_SIZE = 12;
const SOURCES: Record<string, string> = { camara: "Câmara dos Deputados", senado: "Senado Federal", tse: "TSE · cadastro eleitoral", assembleia: "Assembleia Legislativa", executivo_federal: "Executivo Federal · Planalto", judiciario: "Judiciário · STF", ministerio_publico: "Ministério Público Federal", banco_central: "Banco Central do Brasil" };
function initials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
function Photo({ person }: { person: PoliticianListItem }) {
  const [failed, setFailed] = useState(false);
  return person.fotoUrl && !failed ? <img src={`/api/politicos/${encodeURIComponent(person.slug)}/foto?v=${encodeURIComponent(person.updatedAt)}`} alt="" width={80} height={80} loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-16 w-16 shrink-0 rounded-2xl object-cover sm:h-20 sm:w-20" /> : <div aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-xl font-bold text-primary sm:h-20 sm:w-20 sm:text-2xl">{initials(person.nome)}</div>;
}
function date(value: string) { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? "não informada" : parsed.toLocaleDateString("pt-BR"); }
export default function Politicos() {
  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const [draft, setDraft] = useState(search);
  const state = params.get("state") || "";
  const party = params.get("party") || "";
  const house = params.get("house") || "";
  const activeOnly = params.get("activeOnly") === "true";
  const sort = ["name", "office"].includes(params.get("sort") || "") ? params.get("sort")! : "relevance";
  const page = Math.max(1, Math.min(10000, Math.floor(Number(params.get("page")) || 1)));
  useEffect(() => { setDraft(search); }, [search]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (draft.trim() === search) return;
      const next = new URLSearchParams(params);
      if (draft.trim()) next.set("search", draft.trim()); else next.delete("search");
      next.set("page", "1"); setParams(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, search, params, setParams]);
  const queryParams = new URLSearchParams({ search, state, party, house, activeOnly: String(activeOnly), sort, page: String(page), pageSize: String(PAGE_SIZE) });
  const query = useQuery({ queryKey: ["politicians-directory", queryParams.toString()], queryFn: async ({ signal }) => {
    const response = await fetch(`/api/politicos?${queryParams}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
    if (!response.ok) throw new Error("Não foi possível carregar os registros. Tente novamente.");
    return response.json() as Promise<PoliticianListResponse>;
  }, staleTime: 30000, retry: false });
  const data = query.data;
  // Keep available filters during navigation without displaying the previous search's records.
  const [facets, setFacets] = useState<PoliticianListResponse["facets"]>({ parties: [], states: [] });
  useEffect(() => { if (data?.facets) setFacets(data.facets); }, [data]);
  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.set("page", "1"); setParams(next);
  }
  function goToPage(value: number) {
    const next = new URLSearchParams(params); next.set("page", String(value)); setParams(next);
    document.getElementById("politician-results")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }
  function clear() { setDraft(""); setParams(new URLSearchParams()); }
  return <div className="min-h-screen bg-background text-foreground"><Header />
    <main id="main-content" className="mx-auto max-w-[1536px] space-y-7 px-4 pb-16 pt-24 md:px-6 md:pt-28">
      <section className="home-hero rounded-3xl border border-border p-4 sm:p-6 md:p-9" aria-labelledby="politician-heading">
        <div className="mb-4 flex items-center gap-2 text-primary"><Users className="h-5 w-5" aria-hidden /> Pessoas e registros públicos</div>
        <h1 id="politician-heading" className="text-3xl font-bold md:text-5xl">Políticos</h1>
        <p className="mt-4 max-w-3xl leading-7 text-muted-foreground">Consulte perfis e cadastros integrados da Câmara, Senado, assembleias e TSE. Um registro de candidatura não comprova mandato atual. Uma pessoa pode aparecer em mais de uma fonte ou eleição.</p>
        <form className="mt-6 flex flex-wrap gap-3" onSubmit={(event) => { event.preventDefault(); setFilter("search", draft.trim()); }}>
          <div className="relative min-w-0 flex-1 basis-64"><Search className="pointer-events-none absolute left-4 top-4 h-5 w-5 text-primary" aria-hidden /><label className="sr-only" htmlFor="politician-search">Buscar por nome, partido ou cargo</label><input id="politician-search" value={draft} maxLength={200} onChange={(event) => setDraft(event.target.value)} placeholder="Nome, partido ou cargo" className="min-h-14 w-full rounded-xl border border-border bg-card py-3 pl-12 pr-4 text-base" /></div>
          <Button type="submit">Buscar <ArrowRight className="h-4 w-4" aria-hidden /></Button><Button type="button" variant="outline" onClick={clear}>Limpar filtros</Button>
        </form>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="space-y-2 font-medium">Estado<select aria-label="Estado" value={state} onChange={(e) => setFilter("state", e.target.value)} className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base"><option value="">Todos</option>{facets.states.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="space-y-2 font-medium">Partido<select aria-label="Partido" value={party} onChange={(e) => setFilter("party", e.target.value)} className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base"><option value="">Todos</option>{facets.parties.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="space-y-2 font-medium">Origem<select aria-label="Origem" value={house} onChange={(e) => setFilter("house", e.target.value)} className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base"><option value="">Todas</option>{Object.entries(SOURCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="space-y-2 font-medium">Cobertura<select aria-label="Cobertura" value={activeOnly ? "true" : ""} onChange={(e) => setFilter("activeOnly", e.target.value)} className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base"><option value="">Todos os registros</option><option value="true">Cargos na base de exercício</option></select></label>
          <label className="space-y-2 font-medium">Ordenar por<select aria-label="Ordenar por" value={sort} onChange={(e) => setFilter("sort", e.target.value)} className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base"><option value="relevance">Relevância</option><option value="name">Nome</option><option value="office">Cargo</option></select></label>
        </div>
      </section>
      <Card className="flex gap-3 border-primary/20 bg-primary/5 p-5"><Info className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden /><p className="leading-7 text-muted-foreground">{activeOnly ? "O filtro mantém apenas registros vinculados a cargos ativos na base de exercício integrada. A cobertura é parcial; resultados vazios não ampliam a busca automaticamente." : "Os resultados contam registros das fontes, não pessoas únicas. Cargo, partido e situação refletem o cadastro de origem e podem ser históricos."} Não atribuímos uma nota de confiabilidade ou ideologia a partir de dados ausentes.</p></Card>
      <section id="politician-results" aria-labelledby="politician-results-heading" className="scroll-mt-28 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 id="politician-results-heading" className="text-2xl font-bold">Resultados</h2><p role="status" aria-live="polite" className="mt-2 text-muted-foreground">{query.isPending ? "Consultando registros…" : query.isError ? "Consulta indisponível" : `${data?.meta.total.toLocaleString("pt-BR")} registros no recorte · Página ${page} de ${data?.meta.totalPages}`}</p></div><Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className={query.isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden />Atualizar</Button></div>
        {query.isPending ? <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}</div> : query.isError ? <Card role="alert" className="border-destructive/40 p-4 sm:p-6"><p>A consulta falhou ou excedeu o tempo de espera. Seus filtros foram mantidos.</p><Button className="mt-4" onClick={() => void query.refetch()}>Tentar novamente</Button></Card> : !data?.items.length ? <Card className="p-5 sm:p-8"><p>Nenhum registro encontrado neste recorte da base.</p><div className="mt-4 flex flex-wrap gap-3"><Button variant="outline" onClick={clear}>Limpar filtros</Button>{page > 1 && <Button variant="outline" onClick={() => goToPage(1)}>Voltar à primeira página</Button>}</div></Card> : <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">{data.items.map((person) => <Card key={person.slug} className="flex min-w-0 flex-col border-border bg-card p-4 sm:p-6"><div className="flex items-start gap-3 sm:gap-4"><Photo person={person} /><div className="min-w-0"><p className="text-sm text-primary">{SOURCES[person.casa] || person.casa || "Origem não informada"}</p><h3 className="mt-1.5 break-words text-lg font-bold sm:mt-2 sm:text-xl">{person.nome}</h3><p className="mt-1.5 break-words text-sm text-muted-foreground sm:mt-2 sm:text-base">{person.cargo || "Cargo não informado"}</p></div></div><dl className="my-4 grid grid-cols-1 gap-3 text-base min-[380px]:grid-cols-2 sm:my-5 sm:gap-4"><div className="min-w-0"><dt className="text-sm text-muted-foreground">Partido no cadastro</dt><dd className="mt-1 break-words font-medium">{person.partido || "Não informado"}</dd></div><div className="min-w-0"><dt className="text-sm text-muted-foreground">UF no cadastro</dt><dd className="mt-1 break-words font-medium">{person.estado || "Não informada"}</dd></div><div className="min-w-0 min-[380px]:col-span-2"><dt className="text-sm text-muted-foreground">Situação na origem</dt><dd className="mt-1 break-words">{person.casa === "tse" ? "Registro eleitoral; consulte o ano e a situação no perfil" : person.cargosAtuais?.length ? `Atual: ${person.cargosAtuais.join(" · ")}` : person.statusAtual === "em_exercicio" ? "Em exercício na base integrada" : person.statusAtual === "funcao_institucional" ? "Função institucional não eletiva, sem mandato" : person.statusAtual === "eleito" ? "Eleito; exercício atual não confirmado" : person.statusAtual || "Não informada"}</dd></div></dl><p className="mb-4 text-sm text-muted-foreground">Atualização do cadastro: {date(person.updatedAt)}</p><Button asChild variant="outline" className="mt-auto w-full"><Link to={`/politicos/${encodeURIComponent(person.slug)}`} aria-label={`Abrir perfil de ${person.nome}`}>Abrir perfil<ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></Link></Button></Card>)}</div>}
        {!query.isError && !query.isPending && data && data.meta.totalPages > 1 && <nav aria-label="Paginação de políticos" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5"><p className="text-muted-foreground">Até {PAGE_SIZE} registros por página</p><div className="flex flex-wrap gap-3"><Button variant="outline" disabled={page <= 1} onClick={() => goToPage(1)}>Primeira</Button><Button variant="outline" disabled={page <= 1} onClick={() => goToPage(page - 1)}>Anterior</Button><Button variant="outline" disabled={page >= data.meta.totalPages} onClick={() => goToPage(page + 1)}>Próxima</Button></div></nav>}
      </section>
    </main>
  </div>;
}
