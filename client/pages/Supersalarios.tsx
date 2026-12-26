import { safeHref } from "@shared/safe-url";
import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Evaluation = { totalCents: number; excessCents: number; status: "dentro_do_teto" | "acima_do_teto" };
type Remuneration = { period: string; sphere: string; organization: string; personName: string; roleTitle: string; grossCents: number; indemnityCents: number; sourceUrl: string; evaluation: Evaluation };
type Response = {
  ceiling: { cents: number; reference: string };
  items: Remuneration[];
  pagination: { page: number; total: number; totalPages: number };
  note: string;
  caveat: string;
};

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const sphereLabel: globalThis.Record<string, string> = { executivo: "Executivo", legislativo: "Legislativo", judiciario: "Judiciário", ministerio_publico: "Ministério Público" };

export default function Supersalarios() {
  const [period, setPeriod] = useState("");
  const [sphere, setSphere] = useState("");
  const [onlyAbove, setOnlyAbove] = useState(true);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), onlyAboveCeiling: String(onlyAbove) });
    if (period) params.set("period", period);
    if (sphere) params.set("sphere", sphere);
    fetch(`/api/supersalarios?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Não foi possível consultar as remunerações.");
        return response.json() as Promise<Response>;
      })
      .then(setData)
      .catch((failure) => { if (failure.name !== "AbortError") setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [period, sphere, onlyAbove, page]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-16 pt-24 md:px-6 md:pt-28">
        <div className="mb-8">
          <div className="mb-3 flex items-center gap-2 text-sm text-primary"><AlertTriangle className="h-4 w-4" />Auditoria de remunerações</div>
          <h1 className="text-3xl font-bold md:text-4xl">Supersalários</h1>
          <p className="mt-3 max-w-3xl text-muted-foreground">
            Compara a remuneração bruta somada às indenizações informadas com o teto constitucional de referência: {data?.ceiling.reference ?? "R$ 46.366,19"}.
            Cada linha é um alerta de triagem. Verbas indenizatórias só ficam fora do teto quando a lei as exclui, e isso precisa ser verificado caso a caso.
          </p>
        </div>

        <form className="mb-6 grid gap-3 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); }}>
          <label className="text-sm">Período (AAAA-MM)
            <input className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" value={period} onChange={(event) => { setPeriod(event.target.value.trim()); setPage(1); }} placeholder="2026-03" maxLength={7} />
          </label>
          <label className="text-sm">Esfera
            <select className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" value={sphere} onChange={(event) => { setSphere(event.target.value); setPage(1); }}>
              <option value="">Todas</option>
              {Object.entries(sphereLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2 self-end text-sm">
            <input type="checkbox" className="h-5 w-5" checked={onlyAbove} onChange={(event) => { setOnlyAbove(event.target.checked); setPage(1); }} />
            Mostrar só acima do teto
          </label>
        </form>

        <div role="status" aria-live="polite" className="mb-4 text-sm text-muted-foreground">
          {loading ? "Consultando remunerações…" : error || `${data?.pagination.total.toLocaleString("pt-BR") || 0} registros encontrados`}
        </div>
        {!loading && !error && data?.items.length === 0 && (
          <Card className="p-8 text-center">Nenhum registro importado para este recorte. Os dados aparecem depois da importação de uma fonte oficial.</Card>
        )}
        {!error && (
          <div className="space-y-4">
            {data?.items.map((item) => (
              <Card key={`${item.period}-${item.organization}-${item.personName}-${item.roleTitle}`} className="p-5 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{item.personName}</p>
                    <p className="text-sm text-muted-foreground">{item.roleTitle || "Cargo não informado"} · {item.organization} · {sphereLabel[item.sphere] ?? item.sphere} · {item.period}</p>
                  </div>
                  <span className={item.evaluation.status === "acima_do_teto" ? "font-bold text-destructive" : "font-bold text-primary"}>
                    {item.evaluation.status === "acima_do_teto" ? `Excedente de ${money(item.evaluation.excessCents)}` : "Dentro do teto"}
                  </span>
                </div>
                <div className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
                  <p>Bruta: <span className="text-foreground">{money(item.grossCents)}</span></p>
                  <p>Indenizações: <span className="text-foreground">{money(item.indemnityCents)}</span></p>
                  <p>Total considerado: <span className="text-foreground">{money(item.evaluation.totalCents)}</span></p>
                </div>
                <a className="mt-3 inline-flex min-h-11 items-center text-sm text-primary hover:underline" href={safeHref(item.sourceUrl)} target="_blank" rel="noreferrer">Ver fonte oficial</a>
              </Card>
            ))}
          </div>
        )}
        {data && data.pagination.totalPages > 1 && (
          <nav aria-label="Paginação das remunerações" className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
            <span className="text-sm">Página {page} de {data.pagination.totalPages}</span>
            <Button variant="outline" disabled={loading || page >= data.pagination.totalPages} onClick={() => setPage(page + 1)}>Próxima</Button>
          </nav>
        )}
        {data && <p className="mt-8 text-xs text-muted-foreground">{data.note} {data.caveat}</p>}
      </main>
    </div>
  );
}
