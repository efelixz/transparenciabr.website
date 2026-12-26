import { useState, useEffect, useRef } from "react";
import { Activity, Play, Square, RefreshCw, Database, CheckCircle2, AlertCircle, Clock, Zap, ChevronRight, BarChart3 } from "lucide-react";

// ============================================================================
// TIPOS
// ============================================================================

interface BackfillState {
  running: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  processed: number;
  saved: number;
  failed: number;
  currentSlug: string | null;
  totalEstimate: number;
  error: string | null;
}

interface BackfillStatus {
  success: boolean;
  state: BackfillState;
  progressPercent: number;
}

interface FieldCoverage {
  field: string;
  filled: number;
  total: number;
  percentage: number;
}

interface CoverageData {
  success: boolean;
  total: number;
  avgCoverage: number;
  fields: FieldCoverage[];
}

// ============================================================================
// UTILITÁRIOS
// ============================================================================

function formatDuration(start: string, end: string | null) {
  const s = new Date(start).getTime();
  const e = end ? new Date(end).getTime() : Date.now();
  const ms = e - s;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.round(ms / 1000)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

function coverageColor(pct: number) {
  if (pct >= 80) return "text-emerald-400";
  if (pct >= 50) return "text-yellow-400";
  if (pct >= 20) return "text-orange-400";
  return "text-red-400";
}

function coverageBg(pct: number) {
  if (pct >= 80) return "bg-emerald-500";
  if (pct >= 50) return "bg-yellow-500";
  if (pct >= 20) return "bg-orange-500";
  return "bg-red-500";
}

// ============================================================================
// COMPONENTE PRINCIPAL
// ============================================================================

export default function BackfillAdmin() {
  const [status, setStatus] = useState<BackfillStatus | null>(null);
  const [coverage, setCoverage] = useState<CoverageData | null>(null);
  const [singleSlug, setSingleSlug] = useState("");
  const [singleResult, setSingleResult] = useState<{ success: boolean; message: string; fieldsUpdated?: number } | null>(null);
  const [batchSize, setBatchSize] = useState(100);
  const [limit, setLimit] = useState(0);
  const [startId, setStartId] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingCoverage, setLoadingCoverage] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "ok" | "err" } | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ------------------------------------------------------------------
  // Verificação de sessão admin + Polling real de /api/backfill/*
  // ------------------------------------------------------------------

  const fetchStatus = async () => {
    try {
      const resp = await authenticatedFetch("/api/backfill/status");
      if (resp.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (resp.status === 403) {
        window.location.href = "/dashboard";
        return;
      }
      const data = await resp.json();
      if (data?.success && data?.state) {
        setStatus(data as BackfillStatus);
      }
    } catch {
      // silently ignore transient network errors
    }
  };

  const fetchCoverage = async () => {
    setLoadingCoverage(true);
    try {
      const resp = await authenticatedFetch("/api/backfill/field-coverage");
      if (resp.status === 401 || resp.status === 403) return;
      const data = await resp.json();
      if (data?.success && Array.isArray(data.fields)) {
        setCoverage(data as CoverageData);
      }
    } finally {
      setLoadingCoverage(false);
    }
  };

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then(async (resp) => {
        if (resp.status === 401) {
          window.location.href = "/login";
          return;
        }
        const data = await resp.json().catch(() => ({}));
        if (data?.user?.role !== "admin") {
          window.location.href = "/dashboard";
          return;
        }
        void fetchStatus();
        void fetchCoverage();
      })
      .catch(() => {
        void fetchStatus();
        void fetchCoverage();
      });
  }, []);

  useEffect(() => {
    if (status?.state.running) {
      if (!pollRef.current) {
        pollRef.current = setInterval(fetchStatus, 2000);
      }
    } else {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
        // Recarrega cobertura ao terminar
        if (status?.state.finishedAt) fetchCoverage();
      }
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [status?.state.running]);

  // ------------------------------------------------------------------
  // Ações
  // ------------------------------------------------------------------

  const showToast = (msg: string, type: "ok" | "err") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleRunAll = async () => {
    setLoading(true);
    try {
      const resp = await authenticatedFetch("/api/backfill/run-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchSize, limit, startId }),
      });
      const data = await resp.json();
      if (data.success) {
        showToast(data.message || "Backfill global iniciado!", "ok");
        void fetchStatus();
      } else {
        showToast(data.error ?? "Erro ao iniciar backfill", "err");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    try {
      const resp = await authenticatedFetch("/api/backfill/stop", { method: "POST" });
      const data = await resp.json();
      showToast(data.message || "Sinal de parada enviado.", data.success ? "ok" : "err");
      void fetchStatus();
    } catch {
      showToast("Erro ao enviar sinal de parada.", "err");
    }
  };

  const handleRunSingle = async () => {
    const slug = singleSlug.trim();
    if (!slug) return;
    setLoading(true);
    setSingleResult(null);
    try {
      const resp = await authenticatedFetch(`/api/backfill/run-single/${encodeURIComponent(slug)}`, { method: "POST" });
      const data = await resp.json();
      if (data.success) {
        setSingleResult({ success: true, message: data.message, fieldsUpdated: data.fieldsUpdated });
        showToast(`✓ ${data.message}`, "ok");
        void fetchCoverage();
      } else {
        setSingleResult({ success: false, message: data.error });
        showToast(data.error ?? "Erro", "err");
      }
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // RENDER
  // ------------------------------------------------------------------

  const state = status?.state;
  const isRunning = state?.running ?? false;
  const progress = status?.progressPercent ?? 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
      {/* Toast */}
      {toast && (
        <div
          role={toast.type === "ok" ? "status" : "alert"}
          className={`fixed left-4 right-4 top-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium shadow-xl transition-all sm:left-auto
            ${toast.type === "ok" ? "bg-emerald-600" : "bg-red-600"}`}
        >
          {toast.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-40">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Backfill de Campos</h1>
              <p className="text-xs text-slate-400">Preenchimento automático de perfis de políticos</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isRunning && (
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-900/60 text-indigo-300 text-xs font-medium">
                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                Executando
              </span>
            )}
            <button
              onClick={fetchCoverage}
              disabled={loadingCoverage}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-800 text-slate-300 transition-colors hover:bg-slate-700"
              aria-label="Atualizar cobertura" title="Atualizar cobertura"
            >
              <RefreshCw className={`w-4 h-4 ${loadingCoverage ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">

        {/* Progress Banner */}
        {isRunning && (
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/40 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-indigo-300 font-medium">
                <Activity className="w-5 h-5 animate-pulse" />
                Backfill em execução...
              </div>
              <span className="text-2xl font-bold text-indigo-200">{progress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden mb-3">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-slate-400 text-xs">Processados</div>
                <div className="font-medium">{state?.processed?.toLocaleString("pt-BR")} / {state?.totalEstimate?.toLocaleString("pt-BR")}</div>
              </div>
              <div>
                <div className="text-slate-400 text-xs">Atualizados</div>
                <div className="font-medium text-emerald-400">{state?.saved?.toLocaleString("pt-BR")}</div>
              </div>
              <div>
                <div className="text-slate-400 text-xs">Falhas</div>
                <div className="font-medium text-red-400">{state?.failed?.toLocaleString("pt-BR")}</div>
              </div>
              <div>
                <div className="text-slate-400 text-xs">Político atual</div>
                <div className="font-mono text-xs truncate text-indigo-300">{state?.currentSlug ?? "—"}</div>
              </div>
            </div>
            {state?.startedAt && (
              <div className="mt-2 text-xs text-slate-500 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Duração: {formatDuration(state.startedAt, null)}
              </div>
            )}
          </div>
        )}

        {/* Resultado do último backfill */}
        {!isRunning && state?.finishedAt && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-5">
            <div className="flex items-center gap-2 text-emerald-400 font-medium mb-3">
              <CheckCircle2 className="w-5 h-5" />
              Backfill concluído
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-slate-400 text-xs">Processados</div>
                <div className="font-medium">{state.processed?.toLocaleString("pt-BR")}</div>
              </div>
              <div>
                <div className="text-slate-400 text-xs">Atualizados</div>
                <div className="font-medium text-emerald-400">{state.saved?.toLocaleString("pt-BR")}</div>
              </div>
              <div>
                <div className="text-slate-400 text-xs">Falhas</div>
                <div className="font-medium text-red-400">{state.failed?.toLocaleString("pt-BR")}</div>
              </div>
              <div>
                <div className="text-slate-400 text-xs">Duração</div>
                <div className="font-medium">{state.startedAt ? formatDuration(state.startedAt, state.finishedAt) : "—"}</div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Controles de Backfill */}
          <div className="lg:col-span-1 space-y-6">
            {/* Backfill em lote */}
            <section className="rounded-xl border border-slate-700/50 bg-slate-900/60 p-5">
              <h2 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <Zap className="w-4 h-4 text-indigo-400" />
                Backfill em Lote
              </h2>

              <div className="space-y-3 mb-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Tamanho do lote</label>
                  <input
                    type="number"
                    value={batchSize}
                    onChange={(e) => setBatchSize(Number(e.target.value))}
                    className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-slate-100 focus:border-indigo-500 focus:outline-none sm:text-sm"
                    min={10}
                    max={1000}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Limite de políticos (0 = todos)</label>
                  <input
                    type="number"
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                    className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-slate-100 focus:border-indigo-500 focus:outline-none sm:text-sm"
                    min={0}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">ID inicial (0 = começo)</label>
                  <input
                    type="number"
                    value={startId}
                    onChange={(e) => setStartId(Number(e.target.value))}
                    className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-slate-100 focus:border-indigo-500 focus:outline-none sm:text-sm"
                    min={0}
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleRunAll}
                  disabled={isRunning || loading}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
                >
                  <Play className="w-4 h-4" />
                  {isRunning ? "Executando..." : "Iniciar Backfill"}
                </button>

                {isRunning && (
                  <button
                    onClick={handleStop}
                    className="px-3 py-2.5 rounded-lg bg-red-700 hover:bg-red-600 text-sm transition-colors"
                    title="Parar backfill"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-500 mt-3">
                Preenche campos de triagem estruturada (processos, contratos, licitações, etc.) e tenta buscar dados biográficos nas APIs públicas.
              </p>
            </section>

            {/* Backfill individual */}
            <section className="rounded-xl border border-slate-700/50 bg-slate-900/60 p-5">
              <h2 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <ChevronRight className="w-4 h-4 text-violet-400" />
                Backfill Individual
              </h2>

              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Slug do político</label>
                  <input
                    type="text"
                    value={singleSlug}
                    onChange={(e) => setSingleSlug(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleRunSingle()}
                    placeholder="ex: marcelo-secretti"
                    className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-slate-100 placeholder-slate-500 focus:border-violet-500 focus:outline-none sm:text-sm"
                  />
                </div>

                <button
                  onClick={handleRunSingle}
                  disabled={!singleSlug.trim() || loading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
                >
                  <Zap className="w-4 h-4" />
                  Enriquecer
                </button>

                {singleResult && (
                  <div className={`p-3 rounded-lg text-sm ${singleResult.success ? "bg-emerald-900/40 text-emerald-300 border border-emerald-700/50" : "bg-red-900/40 text-red-300 border border-red-700/50"}`}>
                    {singleResult.success
                      ? `✓ ${singleResult.fieldsUpdated ?? 0} campos atualizados`
                      : `✗ ${singleResult.message}`
                    }
                  </div>
                )}
              </div>
            </section>

            {/* Fontes utilizadas */}
            <section className="rounded-xl border border-slate-700/50 bg-slate-900/60 p-5">
              <h2 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <Database className="w-4 h-4 text-cyan-400" />
                Fontes Ativas
              </h2>
              <ul className="space-y-2 text-sm">
                {[
                  { name: "TSE 2024 ZIP", desc: "email, nascimento, ocupação, gênero", tier: "A" },
                  { name: "API Câmara", desc: "naturalidade, nascimento, email, site", tier: "A" },
                  { name: "API Senado", desc: "naturalidade, nascimento, gênero, email", tier: "A" },
                  { name: "Wikidata SPARQL", desc: "nascimento, naturalidade, ID Wikidata", tier: "B" },
                  { name: "Wikipedia PT", desc: "biografia, naturalidade, nascimento", tier: "C" },
                  { name: "Google News RSS", desc: "últimas 10 notícias", tier: "D" },
                  { name: "Triagem estruturada", desc: "processos, contratos, licitações, etc.", tier: "—" },
                ].map((s) => (
                  <li key={s.name} className="flex items-start gap-2">
                    <span className={`flex-none mt-0.5 w-5 h-5 rounded text-xs font-bold flex items-center justify-center
                      ${s.tier === "A" ? "bg-emerald-500/20 text-emerald-400" :
                        s.tier === "B" ? "bg-blue-500/20 text-blue-400" :
                        s.tier === "C" ? "bg-yellow-500/20 text-yellow-400" :
                        s.tier === "D" ? "bg-orange-500/20 text-orange-400" :
                        "bg-slate-500/20 text-slate-400"}`}
                    >{s.tier}</span>
                    <div>
                      <div className="text-slate-200 font-medium">{s.name}</div>
                      <div className="text-xs text-slate-500">{s.desc}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Cobertura de campos */}
          <div className="lg:col-span-2">
            <section className="rounded-xl border border-slate-700/50 bg-slate-900/60 p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold text-slate-200 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-cyan-400" />
                  Cobertura de Campos
                </h2>
                {coverage && (
                  <div className="text-right">
                    <div className={`text-2xl font-bold ${coverageColor(coverage.avgCoverage)}`}>
                      {coverage.avgCoverage}%
                    </div>
                    <div className="text-xs text-slate-500">média geral</div>
                  </div>
                )}
              </div>

              {loadingCoverage && (
                <div className="flex items-center justify-center py-12 text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin mr-2" />
                  Carregando cobertura...
                </div>
              )}

              {!loadingCoverage && coverage && (
                <>
                  <div className="mb-3 text-sm text-slate-400">
                    {coverage.total?.toLocaleString("pt-BR")} políticos no banco
                  </div>

                  <div className="max-h-[600px] space-y-3 overflow-y-auto pr-1 sm:space-y-2">
                    {coverage.fields.map((f) => (
                      <div key={f.field} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                        <div className="flex items-baseline justify-between gap-2 sm:w-44 sm:flex-none sm:block">
                          <div className="truncate text-xs text-slate-300" title={f.field}>
                            {f.field.replace("[direto] ", "").replace(/_/g, " ")}
                          </div>
                          {f.field.includes("[direto]") && (
                            <span className="shrink-0 text-xs text-indigo-400">campo direto</span>
                          )}
                        </div>
                        <div className="flex flex-1 items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full transition-all ${coverageBg(f.percentage)}`}
                              style={{ width: `${f.percentage}%` }}
                            />
                          </div>
                          <div className={`w-12 shrink-0 text-right font-mono text-xs font-medium ${coverageColor(f.percentage)}`}>
                            {f.percentage}%
                          </div>
                          <div className="w-20 shrink-0 text-right text-xs text-slate-500">
                            {f.filled.toLocaleString("pt-BR")}/{f.total.toLocaleString("pt-BR")}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {!loadingCoverage && !coverage && (
                <div className="py-8 text-center text-slate-500 text-sm">
                  <Database className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  Dados de cobertura indisponíveis (requer DB_PROVIDER=postgres)
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  return fetch(input, { ...init, credentials: "same-origin", headers });
}
