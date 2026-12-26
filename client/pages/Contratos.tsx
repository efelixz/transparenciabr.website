import { safeHref } from "@shared/safe-url";
import { formatDateBR, formatDateTimeBR } from "@/lib/format";
import {
  UFS,
  custoPorHabitante,
  fetchPopulacaoMunicipal,
  isUfValida,
  normalizarNomeLocal,
  type PopulacaoMunicipal,
} from "@/lib/localidade";
import { useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, FileText, Search } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ComoIssoTeAfeta from "@/components/ComoIssoTeAfeta";

type Contract = { id: string; organization: string; supplier: string; supplierCnpj: string | null; object: string; value: string | null; state: string | null; city: string | null; publicationDate: string; sourceUrl: string; collectedAt: string };
type HistoryYear = { year: number; contracts: number; withValue: number; totalValue: string };
type Response = {
  items: Contract[];
  pagination: { page: number; total: number; totalPages: number };
  coverage: { start: string | null; end: string | null; collected: string | null; total?: number };
  summary?: { start: string | null; end: string | null; withValue: number; withoutValue: number; totalValue: string };
  history?: HistoryYear[];
  source: string;
};

const SORTS = [
  { value: "publicacao-desc", label: "Publicação mais recente" },
  { value: "publicacao-asc", label: "Publicação mais antiga" },
  { value: "valor-desc", label: "Maior valor publicado" },
  { value: "valor-asc", label: "Menor valor publicado" },
] as const;

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR");
const selectClass = "block min-h-11 w-full rounded-xl border border-border bg-card px-3 text-base";

type PopulacaoState =
  | { status: "sem-recorte" }
  | { status: "consultando" }
  | { status: "ok"; populacao: PopulacaoMunicipal }
  | { status: "nao-identificado" }
  | { status: "erro" };

export default function Contratos() {
  const [searchParams, setSearchParams] = useSearchParams();
  const state = isUfValida(searchParams.get("state")) ? searchParams.get("state")! : "";
  const city = searchParams.get("city") || "";
  const query = searchParams.get("search") || "";
  const dateFrom = searchParams.get("dateFrom") || "";
  const dateTo = searchParams.get("dateTo") || "";
  const minValue = searchParams.get("minValue") || "";
  const maxValue = searchParams.get("maxValue") || "";
  const sort = SORTS.some((item) => item.value === searchParams.get("sort")) ? searchParams.get("sort")! : "publicacao-desc";

  const [draft, setDraft] = useState({ search: query, state, city, dateFrom, dateTo, minValue, maxValue, sort });
  useEffect(() => { setDraft({ search: query, state, city, dateFrom, dateTo, minValue, maxValue, sort }); }, [query, state, city, dateFrom, dateTo, minValue, maxValue, sort]);
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [query, state, city, dateFrom, dateTo, minValue, maxValue, sort]);
  const [data, setData] = useState<Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [populacaoState, setPopulacaoState] = useState<PopulacaoState>({ status: "sem-recorte" });

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(page), sort });
    if (query) params.set("search", query);
    if (state) params.set("state", state);
    if (city) params.set("city", city);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (minValue) params.set("minValue", minValue);
    if (maxValue) params.set("maxValue", maxValue);
    fetch(`/api/contratos?${params}`, { signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error("Não foi possível consultar os contratos."); return response.json() as Promise<Response>; })
      .then(setData).catch((failure) => { if (failure.name !== "AbortError") setError(failure.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, page, state, city, dateFrom, dateTo, minValue, maxValue, sort]);

  // População oficial do município do recorte, para custo por habitante.
  // O contrato só traz nome do município: o casamento com o código IBGE é por
  // nome normalizado dentro da UF; sem casamento único, fica a lacuna honesta.
  useEffect(() => {
    if (!state || !city) { setPopulacaoState({ status: "sem-recorte" }); return; }
    const controller = new AbortController();
    setPopulacaoState({ status: "consultando" });
    (async () => {
      const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${state}/municipios?orderBy=nome`, { signal: controller.signal });
      if (!response.ok) throw new Error("IBGE indisponível");
      const municipios = (await response.json()) as { id: number; nome: string }[];
      const matches = municipios.filter((item) => normalizarNomeLocal(item.nome) === normalizarNomeLocal(city));
      if (matches.length !== 1) { if (!controller.signal.aborted) setPopulacaoState({ status: "nao-identificado" }); return; }
      const populacao = await fetchPopulacaoMunicipal(matches[0].id, { signal: controller.signal });
      if (!controller.signal.aborted) setPopulacaoState({ status: "ok", populacao });
    })().catch((failure) => { if (failure.name !== "AbortError" && !controller.signal.aborted) setPopulacaoState({ status: "erro" }); });
    return () => controller.abort();
  }, [state, city]);

  const cumulative = useMemo(() => {
    let contracts = 0; let value = 0;
    return (data?.history || []).map((row) => {
      contracts += row.contracts; value += Number(row.totalValue) || 0;
      return { ...row, cumulativeContracts: contracts, cumulativeValue: value };
    });
  }, [data?.history]);

  function applyFilters(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (draft.search.trim()) params.set("search", draft.search.trim());
    if (draft.state) params.set("state", draft.state);
    if (draft.city.trim()) params.set("city", draft.city.trim());
    if (draft.dateFrom) params.set("dateFrom", draft.dateFrom);
    if (draft.dateTo) params.set("dateTo", draft.dateTo);
    if (draft.minValue) params.set("minValue", draft.minValue);
    if (draft.maxValue) params.set("maxValue", draft.maxValue);
    if (draft.sort !== "publicacao-desc") params.set("sort", draft.sort);
    setSearchParams(params);
  }

  const recorte = [city, state].filter(Boolean).join(" · ");

  return <div className="min-h-screen bg-background text-foreground"><Header /><main id="main-content" className="mx-auto max-w-6xl px-4 pb-16 pt-24 md:px-6 md:pt-28">
    <div className="mb-8"><div className="mb-3 flex items-center gap-2 text-sm text-primary"><FileText className="h-4 w-4" />Dados oficiais do PNCP</div><h1 className="text-3xl font-bold md:text-4xl">Contratos públicos</h1><p className="mt-3 max-w-3xl text-muted-foreground">Consulte objeto, órgão, fornecedor e valor publicado. Um contrato público não representa, por si só, irregularidade ou vínculo com um político.</p></div>
    {recorte && <p className="mb-4 text-primary">Recorte: {recorte}</p>}

    <form className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={applyFilters}>
      <div className="sm:col-span-2"><label className="mb-1 block text-sm font-medium" htmlFor="contract-search">Buscar contrato, órgão ou fornecedor</label><Input id="contract-search" className="min-h-11" value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} maxLength={200} placeholder="Objeto, órgão ou fornecedor" /></div>
      <div><label className="mb-1 block text-sm font-medium" htmlFor="contract-state">UF</label><select id="contract-state" className={selectClass} value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })}><option value="">Todas as UFs</option>{UFS.map((uf) => <option key={uf.sigla} value={uf.sigla}>{uf.nome} · {uf.sigla}</option>)}</select></div>
      <div><label className="mb-1 block text-sm font-medium" htmlFor="contract-city">Município</label><Input id="contract-city" className="min-h-11" value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} maxLength={200} placeholder="Ex.: São Paulo" /></div>
      <div><label className="mb-1 block text-sm font-medium" htmlFor="contract-from">Publicado a partir de</label><Input id="contract-from" className="min-h-11" type="date" value={draft.dateFrom} onChange={(event) => setDraft({ ...draft, dateFrom: event.target.value })} /></div>
      <div><label className="mb-1 block text-sm font-medium" htmlFor="contract-to">Publicado até</label><Input id="contract-to" className="min-h-11" type="date" value={draft.dateTo} onChange={(event) => setDraft({ ...draft, dateTo: event.target.value })} /></div>
      <div><label className="mb-1 block text-sm font-medium" htmlFor="contract-min">Valor mínimo (R$)</label><Input id="contract-min" className="min-h-11" type="number" min="0" step="any" inputMode="decimal" value={draft.minValue} onChange={(event) => setDraft({ ...draft, minValue: event.target.value })} /></div>
      <div><label className="mb-1 block text-sm font-medium" htmlFor="contract-max">Valor máximo (R$)</label><Input id="contract-max" className="min-h-11" type="number" min="0" step="any" inputMode="decimal" value={draft.maxValue} onChange={(event) => setDraft({ ...draft, maxValue: event.target.value })} /></div>
      <div><label className="mb-1 block text-sm font-medium" htmlFor="contract-sort">Ordenar por</label><select id="contract-sort" className={selectClass} value={draft.sort} onChange={(event) => setDraft({ ...draft, sort: event.target.value })}>{SORTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
      <div className="flex flex-wrap items-end gap-3 sm:col-span-2 lg:col-span-3"><Button type="submit" className="min-h-11" disabled={loading}><Search className="mr-2 h-4 w-4" />Filtrar</Button><Button type="button" variant="outline" className="min-h-11" onClick={() => setSearchParams({})}>Limpar</Button></div>
    </form>
    <p className="mb-6 text-sm text-muted-foreground">Filtro por valor considera só contratos com valor publicado; contrato sem valor não entra como zero. Período é pela data de publicação no PNCP.</p>

    {data?.coverage.start && <Card className="mb-6 p-5 text-sm leading-6">
      <p><strong>Cobertura importada do PNCP:</strong> {formatDateBR(data.coverage.start)} a {formatDateBR(data.coverage.end)}
        {typeof data.coverage.total === "number" ? <> · {NUM.format(data.coverage.total)} contratos na base</> : null}
        {" "}· última coleta: {data.coverage.collected ? formatDateTimeBR(data.coverage.collected) : "não informada"}. A busca cobre os registros importados, não todo o histórico de contratação do país.</p>
      {data.summary && <p className="mt-2"><strong>Neste recorte:</strong> {NUM.format(data.pagination.total)} contratos
        {data.summary.start ? <> publicados de {formatDateBR(data.summary.start)} a {formatDateBR(data.summary.end)}</> : null}
        {" "}· soma dos valores publicados: {BRL.format(Number(data.summary.totalValue) || 0)} ({NUM.format(data.summary.withValue)} com valor, {NUM.format(data.summary.withoutValue)} sem valor informado, fora da soma).</p>}
      {cumulative.length > 1 && <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left">
        <caption className="pb-2 text-left font-semibold">Histórico acumulado da cobertura importada neste recorte, por ano de publicação</caption>
        <thead><tr className="border-b border-border"><th className="py-2 pr-3">Ano</th><th className="py-2 pr-3">Contratos no ano</th><th className="py-2 pr-3">Acumulado</th><th className="py-2 pr-3">Valores publicados no ano</th><th className="py-2">Acumulado</th></tr></thead>
        <tbody>{cumulative.map((row) => <tr key={row.year} className="border-b border-border/50"><td className="py-2 pr-3">{row.year}</td><td className="py-2 pr-3">{NUM.format(row.contracts)}</td><td className="py-2 pr-3">{NUM.format(row.cumulativeContracts)}</td><td className="py-2 pr-3">{BRL.format(Number(row.totalValue) || 0)}</td><td className="py-2">{BRL.format(row.cumulativeValue)}</td></tr>)}</tbody>
      </table><p className="mt-2 text-muted-foreground">Anos com poucos registros podem significar cobertura de importação curta, não queda real de contratação.</p></div>}
    </Card>}

    {state && city && populacaoState.status !== "ok" && <p role="status" className="mb-6 text-sm text-muted-foreground">
      {populacaoState.status === "consultando" && "Consultando a população oficial do município no IBGE para o custo por habitante…"}
      {populacaoState.status === "nao-identificado" && `O município "${city}" não foi identificado de forma única no IBGE para ${state}; sem população oficial, o custo por habitante não é calculado.`}
      {populacaoState.status === "erro" && "O IBGE não respondeu agora; sem população oficial, o custo por habitante não é calculado nesta visita."}
    </p>}

    <div role="status" aria-live="polite" className="mb-4 text-sm text-muted-foreground">{loading ? "Consultando contratos…" : error || `${NUM.format(data?.pagination.total || 0)} contratos encontrados`}</div>
    {!loading && !error && data?.items.length === 0 && <Card className="p-8 text-center">Nenhum contrato encontrado na cobertura importada para estes filtros. Isso não significa que não existam contratos fora da cobertura.</Card>}
    {!error && <div className="space-y-4">{data?.items.map((contract) => {
      const anoPublicacao = Number(contract.publicationDate.slice(0, 4)) || null;
      const mesmoMunicipio = !!city && normalizarNomeLocal(contract.city) === normalizarNomeLocal(city) && contract.state === state;
      const custo = mesmoMunicipio && (populacaoState.status === "ok" || populacaoState.status === "nao-identificado")
        ? custoPorHabitante({
            valor: contract.value === null ? null : Number(contract.value),
            ano: anoPublicacao,
            populacao: populacaoState.status === "ok" ? populacaoState.populacao : null,
          })
        : undefined;
      return <Card key={contract.id} className="p-4 sm:p-5 md:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><p className="min-w-0 max-w-3xl break-words font-semibold">{contract.organization}</p><span className="text-lg font-bold text-primary">{contract.value === null ? "Valor não informado" : BRL.format(Number(contract.value))}</span></div><p className="mt-3 break-words text-sm leading-6">{contract.object}</p><div className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2"><p className="break-words">Fornecedor/contraparte: <span className="text-foreground">{contract.supplier}</span></p><p>{contract.city || "Município não informado"}{contract.state ? ` · ${contract.state}` : ""}</p><p>Publicado em {formatDateBR(contract.publicationDate)}</p><p>CNPJ: {contract.supplierCnpj || "não aplicável ou não informado"}</p></div><details className="mt-4"><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-primary">Como isso te afeta?</summary><div className="mt-2"><ComoIssoTeAfeta data={{
        completeness: "parcial",
        status: "Compra contratada",
        confidence: "media",
        oQueAconteceu: [{ text: contract.object, evidence: "fato", source: { name: "PNCP", url: contract.sourceUrl } }],
        naSuaCidade: [{ text: contract.city || contract.state ? `Registro ligado a ${contract.city || "município não informado"}${contract.state ? ` · ${contract.state}` : ""}. Compare com contratos do mesmo objeto, período e contexto em outras cidades antes de concluir preço alto ou baixo.` : "Município não informado neste registro importado.", evidence: "fato" }],
        noSeuBolso: [{ text: contract.value === null ? "Valor não informado na importação, então não dá para calcular custo por habitante." : custo ? `Valor publicado de ${BRL.format(Number(contract.value))}. O custo por habitante abaixo usa a população oficial do IBGE do ano de publicação.` : `Valor publicado de ${BRL.format(Number(contract.value))}. Para ver o custo por habitante, filtre por UF e município: ele só é calculado com a população oficial do IBGE do mesmo ano.`, evidence: "fato" }],
        quemGanhou: [{ text: `Beneficiário contratual: ${contract.supplier}. Isso não comprova benefício político nem irregularidade.`, evidence: "fato" }],
        quemPagou: [{ text: `Órgão contratante: ${contract.organization}. A fonte orçamentária detalhada não consta nesta importação.`, evidence: "fato" }],
        fiscalizar: [{ text: "Confira no PNCP a finalidade, o prazo, a quantidade, o preço unitário e a entrega. Compare preço de referência com fonte e contexto." }],
        custoPorHabitante: custo,
        incertezas: ["Quantidade, preço unitário, duração do benefício e alternativas não constam nesta importação.", "Compra cara, sozinha, não comprova irregularidade."],
        sources: [{ name: "PNCP", url: contract.sourceUrl }],
      }} /></div></details>
        <a className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-primary hover:underline" href={safeHref(contract.sourceUrl)} target="_blank" rel="noreferrer">Consultar registro no PNCP<ExternalLink className="h-3 w-3" /></a></Card>;
    })}</div>}
    {data && data.pagination.totalPages > 1 && <nav aria-label="Paginação dos contratos" className="mt-8 flex flex-wrap items-center justify-between gap-3"><Button variant="outline" className="min-h-11" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>Anterior</Button><span className="text-sm">Página {page} de {data.pagination.totalPages}</span><Button variant="outline" className="min-h-11" disabled={loading || page >= data.pagination.totalPages} onClick={() => setPage(page + 1)}>Próxima</Button></nav>}
  </main></div>;
}
