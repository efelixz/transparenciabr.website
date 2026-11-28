import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, MapPinned, RefreshCw, FileText, Users, Info } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { CurrentElectedOfficeItem } from "@shared/api";

type State = { id: number; sigla: string; nome: string };
type City = { id: number; nome: string };
type Contract = { id: string; object: string; organization: string; city: string | null; value: string | null; sourceUrl: string; publicationDate: string; collectedAt: string };
type Contracts = { items: Contract[]; pagination: { total: number }; coverage: { start: string | null; end: string | null; collected: string | null } };
const IBGE = "https://servicodados.ibge.gov.br/api/v1/localidades";
async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) });
  if (!response.ok) throw new Error("A fonte não respondeu. Tente novamente.");
  return response.json();
}
function date(value: string | null) {
  if (!value) return "não informada";
  const parsed = new Date(value.slice(0, 10) + "T12:00:00");
  return Number.isNaN(parsed.getTime()) ? "não informada" : parsed.toLocaleDateString("pt-BR");
}
export default function RadarRegional() {
  const [params, setParams] = useSearchParams();
  const state = /^[A-Z]{2}$/.test(params.get("state") || "") ? params.get("state")! : "SP";
  const city = params.get("city") || "";
  const [peoplePage, setPeoplePage] = useState(1);
  useEffect(() => { setPeoplePage(1); }, [state]);
  const [copyMessage, setCopyMessage] = useState("");
  useEffect(() => { setCopyMessage(""); }, [state, city]);
  const states = useQuery({ queryKey: ["regional-states"], queryFn: ({ signal }) => getJson<State[]>(`${IBGE}/estados?orderBy=nome`, signal), staleTime: 86400000, retry: false });
  const cities = useQuery({ queryKey: ["regional-cities", state], queryFn: ({ signal }) => getJson<City[]>(`${IBGE}/estados/${state}/municipios?orderBy=nome`, signal), staleTime: 86400000, retry: false });
  const contractParams = new URLSearchParams({ state, pageSize: "6", ...(city ? { city } : {}) });
  const contracts = useQuery({ queryKey: ["regional-contracts", state, city], queryFn: ({ signal }) => getJson<Contracts>(`/api/contratos?${contractParams}`, signal), staleTime: 30000, retry: false });
  const offices = useQuery({ queryKey: ["regional-offices"], queryFn: ({ signal }) => getJson<{ items: CurrentElectedOfficeItem[] }>("/api/politicos/cargos-em-exercicio", signal), staleTime: 30000, retry: false });
  const people = (offices.data?.items || []).filter((person) => person.state === state);
  const name = states.data?.find((item) => item.sigla === state)?.nome || state;
  const selectedCity = cities.data?.find((item) => item.nome === city);
  const contractsHref = `/contratos?${new URLSearchParams({ state, ...(city ? { city } : {}) })}`;
  function changeState(value: string) { setParams({ state: value }); }
  function changeCity(value: string) { setParams({ state, ...(value ? { city: value } : {}) }); }
  async function share() {
    try { await navigator.clipboard.writeText(window.location.href); setCopyMessage("Link da região copiado."); }
    catch { setCopyMessage("Copie o endereço na barra do navegador para compartilhar este recorte."); }
  }
  const refresh = () => { void states.refetch(); void cities.refetch(); void contracts.refetch(); void offices.refetch(); };
  const busy = [states, cities, contracts, offices].some((item) => item.isFetching);
  return <div className="min-h-screen bg-background text-foreground"><Header />
    <main id="main-content" className="mx-auto max-w-[1536px] space-y-8 px-4 pb-16 pt-28 md:px-6">
      <header className="home-hero rounded-3xl border border-border p-6 md:p-9">
        <div className="mb-4 flex items-center gap-2 text-primary"><MapPinned aria-hidden className="h-5 w-5" /> Dados públicos por território</div>
        <h1 className="text-3xl font-bold md:text-5xl">Radar regional</h1>
        <p className="mt-4 max-w-3xl leading-7 text-muted-foreground">Consulte o recorte de {city ? `${city}, ` : ""}{name} com links para os registros e suas fontes. Os totais mostram a cobertura cadastrada, que pode ser parcial.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto_auto] xl:items-end">
          <label className="space-y-2 font-medium">Estado<select aria-label="Estado" value={state} onChange={(e) => changeState(e.target.value)} className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base">
            {!states.data && <option value={state}>{state}</option>}{states.data?.map((item) => <option key={item.id} value={item.sigla}>{item.nome} · {item.sigla}</option>)}
          </select></label>
          <label className="space-y-2 font-medium">Município<select aria-label="Município" value={city} disabled={cities.isPending || cities.isError} onChange={(e) => changeCity(e.target.value)} className="block min-h-12 w-full rounded-xl border border-border bg-card px-3 text-base disabled:opacity-60">
            <option value="">{cities.isPending ? "Carregando municípios…" : "Todos os municípios"}</option>{cities.data?.map((item) => <option key={item.id} value={item.nome}>{item.nome}</option>)}
          </select></label>
          <Button variant="outline" disabled={busy} onClick={refresh}><RefreshCw className={busy ? "animate-spin" : ""} aria-hidden />Atualizar</Button>
          <Button variant="outline" onClick={share}>Compartilhar recorte</Button>
        </div>
        <p role="status" className="mt-3 text-sm text-muted-foreground">{copyMessage}</p>
        {(states.isError || cities.isError) && <p role="alert" className="mt-3 text-amber-200">Não foi possível carregar as localidades do IBGE. Os contratos e cargos são consultados separadamente. Use Atualizar para tentar novamente.</p>}
        {city && cities.isSuccess && !selectedCity && <p role="alert" className="mt-3 text-amber-200">O município do link não foi localizado neste estado. <button className="underline" onClick={() => changeCity("")}>Limpar município</button></p>}
      </header>
      <Card className="flex gap-3 border-primary/25 bg-primary/5 p-5"><Info className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden /><p className="leading-7">Índices de integridade, risco fiscal, orçamento, população e andamento de obras ainda não têm uma série validada integrada nesta página. Nenhuma pontuação ou alerta é atribuído a um território sem evidência. Contratos não são classificados como obras ou irregularidades automaticamente.</p></Card>
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-6"><FileText className="mb-3 text-primary" aria-hidden /><h2 className="font-semibold">Contratos no recorte</h2><p className="mt-2 text-3xl font-bold">{contracts.isPending ? "Consultando…" : contracts.isError ? "Indisponível" : contracts.data?.pagination.total.toLocaleString("pt-BR")}</p><p className="mt-2 text-sm text-muted-foreground">Registros importados do PNCP; não representam toda a contratação da região.</p></Card>
        <Card className="p-6"><Users className="mb-3 text-primary" aria-hidden /><h2 className="font-semibold">Cargos cadastrados na UF</h2><p className="mt-2 text-3xl font-bold">{offices.isPending ? "Consultando…" : offices.isError ? "Indisponível" : people.length}</p><p className="mt-2 text-sm text-muted-foreground">Base de exercício integrada. Cobertura parcial; não é um censo de representantes.</p></Card>
        <Card className="p-6"><MapPinned className="mb-3 text-primary" aria-hidden /><h2 className="font-semibold">Localidade oficial</h2><p className="mt-2 text-xl font-bold">{city || name}</p><a className="mt-3 inline-flex min-h-11 items-center gap-2 text-primary underline underline-offset-4" href={selectedCity ? `${IBGE}/municipios/${selectedCity.id}` : `${IBGE}/estados/${state}`} target="_blank" rel="noopener noreferrer">Consultar no IBGE <ExternalLink className="h-4 w-4" aria-hidden /></a></Card>
      </div>
      <section aria-labelledby="regional-contracts"><div className="mb-5 flex flex-wrap items-center justify-between gap-4"><h2 id="regional-contracts" className="text-2xl font-bold">Contratos publicados</h2><Button asChild variant="outline"><Link to={contractsHref}>Ver contratos do recorte</Link></Button></div>
        {contracts.data && !contracts.isFetching && <p className="mb-5 leading-7 text-muted-foreground">Cobertura importada do catálogo: {date(contracts.data.coverage.start)} a {date(contracts.data.coverage.end)}. Última coleta: {date(contracts.data.coverage.collected)}. Estas datas descrevem a base importada; não indicam atualização completa do estado.</p>}
        {contracts.isPending ? <p role="status">Consultando contratos…</p> : contracts.isError ? <Card role="alert" className="p-6">Falha ao consultar contratos. <Button variant="outline" onClick={() => void contracts.refetch()}>Tentar novamente</Button></Card> : !contracts.data?.items.length ? <Card className="p-6">Nenhum contrato encontrado na cobertura importada para este recorte. Isso não significa ausência de contratos na região.</Card> : <div className="grid gap-4 lg:grid-cols-2">{contracts.data.items.map((item) => <Card key={item.id} className="flex min-w-0 flex-col gap-3 p-6"><h3 className="font-semibold">{item.organization}</h3><p className="break-words leading-7">{item.object}</p><p className="text-muted-foreground">{item.city || "Município não informado"} · Publicação: {date(item.publicationDate)}</p><p className="text-xl font-bold text-primary">{item.value === null ? "Valor não informado" : Number(item.value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p><a className="mt-auto inline-flex min-h-11 items-center gap-2 text-primary underline underline-offset-4" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Abrir registro no PNCP <ExternalLink className="h-4 w-4" aria-hidden /></a></Card>)}</div>}
      </section>
      <section aria-labelledby="regional-people"><h2 id="regional-people" className="mb-3 text-2xl font-bold">Cargos na base de exercício · {state}</h2><p className="mb-5 leading-7 text-muted-foreground">A lista cobre os cargos integrados na UF e não é filtrada por município. Não presume que um cadastro eleitoral antigo corresponda a um mandato atual.</p>
        {offices.isPending ? <p role="status">Consultando cargos…</p> : offices.isError ? <Card role="alert" className="p-6">Falha ao consultar cargos. <Button variant="outline" onClick={() => void offices.refetch()}>Tentar novamente</Button></Card> : people.length === 0 ? <Card className="p-6">Nenhum cargo integrado disponível para esta UF.</Card> : <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{people.slice((peoplePage - 1) * 12, peoplePage * 12).map((person) => <Card key={`${person.slug}-${person.officeCode}`} className="p-5"><h3 className="text-lg font-semibold">{person.nome}</h3><p className="mt-2 text-muted-foreground">{person.officeTitle} · {person.partido || "Partido não informado"}</p><Button asChild variant="outline" className="mt-4"><Link to={`/politicos/${encodeURIComponent(person.slug)}`}>Abrir perfil</Link></Button></Card>)}</div>{people.length > 12 && <nav aria-label="Paginação de cargos" className="mt-5 flex flex-wrap items-center justify-between gap-3"><p>Página {peoplePage} de {Math.ceil(people.length / 12)} · {people.length} cargos cadastrados</p><div className="flex gap-3"><Button variant="outline" disabled={peoplePage === 1} onClick={() => setPeoplePage(peoplePage - 1)}>Anterior</Button><Button variant="outline" disabled={peoplePage * 12 >= people.length} onClick={() => setPeoplePage(peoplePage + 1)}>Próxima</Button></div></nav>}</>}
      </section>
      <footer className="border-t border-border pt-6 leading-7 text-muted-foreground">Fontes: IBGE Localidades, PNCP e bases oficiais de cargos integradas no portal. A ausência de um dado não equivale a zero, nem a um indicador de desempenho.</footer>
    </main>
  </div>;
}
