import { useState } from "react";
import { Calculator } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Year = { year: number; recoveredBrl: number; cumulativeRecoveredBrl: number; netBrl: number };
type Scenario = { label: string; recoveryRatePct: number; paybackYear: number | null; totalNetBrl: number; years: Year[] };
type Result = { scenarios: Scenario[]; disclaimer: string };
type Baseline = { ibgeCode: number; year: number; period: number; revenueBrl: number; source: string };

const UFS: Array<{ uf: string; code: number; name: string }> = [
  { uf: "AC", code: 12, name: "Acre" }, { uf: "AL", code: 27, name: "Alagoas" }, { uf: "AM", code: 13, name: "Amazonas" },
  { uf: "AP", code: 16, name: "Amapá" }, { uf: "BA", code: 29, name: "Bahia" }, { uf: "CE", code: 23, name: "Ceará" },
  { uf: "DF", code: 53, name: "Distrito Federal" }, { uf: "ES", code: 32, name: "Espírito Santo" }, { uf: "GO", code: 52, name: "Goiás" },
  { uf: "MA", code: 21, name: "Maranhão" }, { uf: "MG", code: 31, name: "Minas Gerais" }, { uf: "MS", code: 50, name: "Mato Grosso do Sul" },
  { uf: "MT", code: 51, name: "Mato Grosso" }, { uf: "PA", code: 15, name: "Pará" }, { uf: "PB", code: 25, name: "Paraíba" },
  { uf: "PE", code: 26, name: "Pernambuco" }, { uf: "PI", code: 22, name: "Piauí" }, { uf: "PR", code: 41, name: "Paraná" },
  { uf: "RJ", code: 33, name: "Rio de Janeiro" }, { uf: "RN", code: 24, name: "Rio Grande do Norte" }, { uf: "RO", code: 11, name: "Rondônia" },
  { uf: "RR", code: 14, name: "Roraima" }, { uf: "RS", code: 43, name: "Rio Grande do Sul" }, { uf: "SC", code: 42, name: "Santa Catarina" },
  { uf: "SE", code: 28, name: "Sergipe" }, { uf: "SP", code: 35, name: "São Paulo" }, { uf: "TO", code: 17, name: "Tocantins" },
];

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Simulador() {
  const [form, setForm] = useState({ recoveryRatePct: 10, implementationCostBrl: 150000, years: 5, annualGrowthPct: 0, institutionalResistancePct: 0, annualComplianceCostBrl: 0 });
  const [deviation, setDeviation] = useState({ mode: "brl" as "brl" | "pct", annualDeviationBrl: 1000000, pctOfRevenue: 1 });
  const [location, setLocation] = useState({ uf: "SP", year: 2025, period: 6 });
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: Number(value) }));

  async function loadBaseline() {
    setError("");
    setBaseline(null);
    const uf = UFS.find((item) => item.uf === location.uf);
    if (!uf) return;
    const params = new URLSearchParams({ ibge: String(uf.code), year: String(location.year), period: String(location.period) });
    const response = await fetch(`/api/fiscal/receita-base?${params}`);
    const body = await response.json();
    if (!response.ok) { setError(body.error || "Não foi possível carregar a receita."); return; }
    setBaseline(body as Baseline);
  }

  async function run(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    let annualDeviationBrl = deviation.annualDeviationBrl;
    if (deviation.mode === "pct") {
      if (!baseline) { setError("Carregue a receita do estado antes de usar o percentual."); return; }
      annualDeviationBrl = (baseline.revenueBrl * deviation.pctOfRevenue) / 100;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/simulador", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, annualDeviationBrl }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Premissas inválidas.");
      setResult(body as Result);
    } catch (failure) {
      setResult(null);
      setError((failure as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const field = (key: keyof typeof form, label: string, hint: string) => (
    <label className="text-sm">
      {label}
      <input className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" type="number" value={form[key]} onChange={(event) => update(key, event.target.value)} aria-describedby={`${key}-hint`} />
      <span id={`${key}-hint`} className="mt-1 block text-xs text-muted-foreground">{hint}</span>
    </label>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-16 pt-24 md:px-6 md:pt-28">
        <div className="mb-8">
          <div className="mb-3 flex items-center gap-2 text-sm text-primary"><Calculator className="h-4 w-4" />Simulador de recuperação</div>
          <h1 className="text-3xl font-bold md:text-4xl">Projeção com premissas informadas</h1>
          <p className="mt-3 max-w-3xl text-muted-foreground">
            Escolha um estado para usar a receita arrecadada do SICONFI como base, ou informe um valor em reais.
            O simulador faz a conta com as premissas informadas. Não é previsão de resultado: os três cenários apenas variam a taxa informada.
          </p>
        </div>

        <Card className="mb-8 p-5">
          <h2 className="mb-3 font-semibold">Base de receita (SICONFI)</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">Estado
              <select className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" value={location.uf} onChange={(event) => { setLocation({ ...location, uf: event.target.value }); setBaseline(null); }}>
                {UFS.map((item) => <option key={item.uf} value={item.uf}>{item.name}</option>)}
              </select>
            </label>
            <label className="text-sm">Exercício
              <select className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" value={location.year} onChange={(event) => { const year = Number(event.target.value); setLocation({ ...location, year, period: year === 2026 && location.period > 5 ? 5 : location.period }); setBaseline(null); }}>
                {[2024, 2025, 2026].map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label className="text-sm">Bimestre
              <select className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" value={location.period} onChange={(event) => { setLocation({ ...location, period: Number(event.target.value) }); setBaseline(null); }}>
                {(location.year === 2026 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6]).map((period) => <option key={period} value={period}>{period}º bimestre</option>)}
              </select>
            </label>
            <div className="flex items-end"><Button type="button" variant="outline" className="w-full sm:w-auto" onClick={loadBaseline}>Carregar receita</Button></div>
          </div>
          {baseline && (
            <p className="mt-4 text-sm">Receita arrecadada até o bimestre: <span className="font-semibold">{brl(baseline.revenueBrl)}</span>. <span className="text-muted-foreground">{baseline.source}</span></p>
          )}
        </Card>

        <form className="grid gap-4 md:grid-cols-3" onSubmit={run}>
          <fieldset className="md:col-span-3 flex flex-wrap gap-4 sm:gap-6 text-sm">
            <legend className="mb-2 font-semibold">Desvio anual</legend>
            <label className="flex min-h-11 items-center gap-2"><input type="radio" className="h-5 w-5" name="mode" checked={deviation.mode === "brl"} onChange={() => setDeviation({ ...deviation, mode: "brl" })} />Em reais</label>
            <label className="flex min-h-11 items-center gap-2"><input type="radio" className="h-5 w-5" name="mode" checked={deviation.mode === "pct"} onChange={() => setDeviation({ ...deviation, mode: "pct" })} />Percentual da receita do estado</label>
          </fieldset>
          {deviation.mode === "brl" ? (
            <label className="text-sm">Desvio anual (R$)
              <input className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" type="number" value={deviation.annualDeviationBrl} onChange={(event) => setDeviation({ ...deviation, annualDeviationBrl: Number(event.target.value) })} />
            </label>
          ) : (
            <label className="text-sm">Desvio (% da receita)
              <input className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2" type="number" step="0.01" value={deviation.pctOfRevenue} onChange={(event) => setDeviation({ ...deviation, pctOfRevenue: Number(event.target.value) })} />
              <span className="mt-1 block text-xs text-muted-foreground">{baseline ? `Equivale a ${brl((baseline.revenueBrl * deviation.pctOfRevenue) / 100)} por ano.` : "Carregue a receita do estado para ver o valor."}</span>
            </label>
          )}
          {field("recoveryRatePct", "Taxa de recuperação (%)", "Percentual do desvio que você supõe recuperável.")}
          {field("implementationCostBrl", "Custo de implantação (R$)", "Custo único para aplicar a medida.")}
          {field("years", "Anos de horizonte", "Entre 1 e 10 anos.")}
          {field("annualGrowthPct", "Crescimento anual (%)", "Variação anual da recuperação, entre -50% e 100%.")}
          {field("institutionalResistancePct", "Resistência institucional (%)", "Parcela da taxa de recuperação perdida por resistência de órgãos ou grupos. 0 a 100.")}
          {field("annualComplianceCostBrl", "Custo operacional anual (R$)", "Custo de manter a medida a cada ano. Reduz o resultado acumulado.")}
          <div className="flex items-end"><Button type="submit" disabled={loading}>{loading ? "Calculando…" : "Calcular"}</Button></div>
        </form>

        {error && <p role="alert" className="mt-6 text-destructive">{error}</p>}

        {result && (
          <section className="mt-10 space-y-6" aria-label="Resultado da simulação">
            {result.scenarios.map((scenario) => (
              <Card key={scenario.label} className="p-5 md:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="text-xl font-semibold">Cenário {scenario.label.toLowerCase()} ({scenario.recoveryRatePct}% de recuperação)</h2>
                  <p className="text-sm text-muted-foreground">
                    {scenario.paybackYear === null ? "Sem retorno dentro do horizonte" : `Retorno no ano ${scenario.paybackYear}`} · Saldo final: {brl(scenario.totalNetBrl)}
                  </p>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead><tr className="text-left text-muted-foreground"><th className="px-2 py-2">Ano</th><th className="px-2 py-2">Recuperado no ano</th><th className="px-2 py-2">Acumulado</th><th className="px-2 py-2">Saldo líquido</th></tr></thead>
                    <tbody>
                      {scenario.years.map((year) => (
                        <tr key={year.year} className="border-t"><td className="px-2 py-2">{year.year}</td><td className="px-2 py-2">{brl(year.recoveredBrl)}</td><td className="px-2 py-2">{brl(year.cumulativeRecoveredBrl)}</td><td className="px-2 py-2">{brl(year.netBrl)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ))}
            <p className="text-xs text-muted-foreground">{result.disclaimer}</p>
          </section>
        )}
      </main>
    </div>
  );
}
