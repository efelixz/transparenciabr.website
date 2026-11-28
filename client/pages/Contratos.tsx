import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { ExternalLink, FileText, Search } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Contract = { id:string;organization:string;supplier:string;supplierCnpj:string|null;object:string;value:string|null;state:string|null;city:string|null;publicationDate:string;sourceUrl:string;collectedAt:string };
type Response = {items:Contract[];pagination:{page:number;total:number;totalPages:number};coverage:{start:string|null;end:string|null;collected:string|null};source:string};
export default function Contratos(){
  const [searchParams] = useSearchParams();
  const state = searchParams.get("state") || "";
  const city = searchParams.get("city") || "";
  const [draft,setDraft]=useState("");const [query,setQuery]=useState("");const [page,setPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [data,setData]=useState<Response|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setError("");
    fetch(`/api/contratos?${new URLSearchParams({search:query,page:String(page),...(state ? {state} : {}),...(city ? {city} : {})})}`,{signal:controller.signal})
      .then(async(response)=>{if(!response.ok)throw new Error("Não foi possível consultar os contratos.");return response.json() as Promise<Response>;})
      .then(setData).catch((failure)=>{if(failure.name!=="AbortError")setError(failure.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[query,page,revision,state,city]);
  const date=(value:string)=>new Date(`${value.slice(0,10)}T12:00:00`).toLocaleDateString("pt-BR");
  return <div className="min-h-screen bg-background text-foreground"><Header/><main id="main-content" className="mx-auto max-w-6xl px-4 pb-16 pt-28 md:px-6">
    <div className="mb-8"><div className="mb-3 flex items-center gap-2 text-sm text-primary"><FileText className="h-4 w-4"/>Dados oficiais do PNCP</div><h1 className="text-3xl font-bold md:text-4xl">Contratos públicos</h1><p className="mt-3 max-w-3xl text-muted-foreground">Consulte objeto, órgão, fornecedor e valor publicado. Um contrato público não representa, por si só, irregularidade ou vínculo com um político.</p></div>
    {state && <p className="mb-4 text-primary">Recorte: {city ? `${city} · ` : ""}{state}</p>}
    <form className="mb-6 flex gap-3" onSubmit={(event)=>{event.preventDefault();setPage(1);setQuery(draft.trim());setRevision((value)=>value+1);}}><label className="sr-only" htmlFor="contract-search">Buscar contrato, órgão ou fornecedor</label><Input id="contract-search" value={draft} onChange={(event)=>setDraft(event.target.value)} maxLength={200} placeholder="Busque por objeto, órgão ou fornecedor"/><Button type="submit" disabled={loading}><Search className="mr-2 h-4 w-4"/>Buscar</Button></form>
    {data?.coverage.start&&<p className="mb-6 text-sm text-muted-foreground">Cobertura importada: {date(data.coverage.start)} a {date(data.coverage.end!)}. Última coleta: {data.coverage.collected?new Date(data.coverage.collected).toLocaleString("pt-BR"):"não informada"}. A busca cobre os registros importados.</p>}
    <div role="status" aria-live="polite" className="mb-4 text-sm text-muted-foreground">{loading?"Consultando contratos…":error||`${data?.pagination.total.toLocaleString("pt-BR")||0} contratos encontrados`}</div>
    {!loading&&!error&&data?.items.length===0&&<Card className="p-8 text-center">Nenhum contrato encontrado na cobertura importada.</Card>}
    {!error&&<div className="space-y-4">{data?.items.map((contract)=><Card key={contract.id} className="p-5 md:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><p className="max-w-3xl font-semibold">{contract.organization}</p><span className="text-lg font-bold text-primary">{contract.value===null?"Valor não informado":Number(contract.value).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</span></div><p className="mt-3 break-words text-sm leading-6">{contract.object}</p><div className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2"><p>Fornecedor/contraparte: <span className="text-foreground">{contract.supplier}</span></p><p>{contract.city||"Município não informado"}{contract.state?` · ${contract.state}`:""}</p><p>Publicado em {date(contract.publicationDate)}</p><p>CNPJ: {contract.supplierCnpj||"não aplicável ou não informado"}</p></div><a className="mt-4 inline-flex items-center gap-2 text-sm text-primary hover:underline" href={contract.sourceUrl} target="_blank" rel="noreferrer">Consultar registro no PNCP<ExternalLink className="h-3 w-3"/></a></Card>)}</div>}
    {data&&data.pagination.totalPages>1&&<nav aria-label="Paginação dos contratos" className="mt-8 flex items-center justify-between"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(page-1)}>Anterior</Button><span className="text-sm">Página {page} de {data.pagination.totalPages}</span><Button variant="outline" disabled={loading||page>=data.pagination.totalPages} onClick={()=>setPage(page+1)}>Próxima</Button></nav>}
  </main></div>;
}
