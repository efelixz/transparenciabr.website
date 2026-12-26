import { safeHref } from "@shared/safe-url";
import { formatDateTimeBR } from "@/lib/format";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Users,
  Database,
  ShieldAlert,
  Zap,
  Activity,
  Settings,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  BarChart3,
  Clock,
  ArrowUpRight,
  Play,
  Terminal,
} from "lucide-react";
import Header from "@/components/Header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

// --- Tipos para Integração Real ---
interface AutomationJob {
  id: string;
  name: string;
  type: "API" | "Scraper" | "IA" | "ETL";
  lastRun?: string;
  successRate?: number;
  status: "online" | "idle" | "processing" | "error";
  description: string;
  progress?: number;
  lastError?: string | null;
}

interface FieldCoverageItem {
  field: string;
  filled: number;
  total: number;
  percentage: number;
}

const INITIAL_FIELD_STATUS = { success: false, data: [] as FieldCoverageItem[], summary: { totalFields: 0, completedFields: 0, averageCompletion: "0" } };
const INITIAL_INFRA_STATUS = { postgres: { ok: false }, redis: { enabled: false, ok: false } };
const INITIAL_HEALTH_METRICS = { news: { total: 0, today: 0 }, dbIntegrity: { overall: null, politicians: 0, values: 0 }, iaLatency: { avg: null, unit: "s" } };
const INITIAL_AI_SUMMARY_METRICS = { summaryNarrative: {}, connectionsReport: {} };

export default function AdminDashboard() {
  const { toast } = useToast();
  const [infraStatus, setInfraStatus] = useState<any>(INITIAL_INFRA_STATUS);
  const [fieldStatus, setFieldStatus] = useState<any>(INITIAL_FIELD_STATUS);
  const [loading, setLoading] = useState(false);
  const [automationJobs, setAutomationJobs] = useState<AutomationJob[]>([]);
  const [healthMetrics, setHealthMetrics] = useState<any>(INITIAL_HEALTH_METRICS);
  const [aiSummaryMetrics, setAiSummaryMetrics] = useState<any>(INITIAL_AI_SUMMARY_METRICS);
  const [systemLogs, setSystemLogs] = useState<any[]>([]);
  const [scandalReview, setScandalReview] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [reviewLinks, setReviewLinks] = useState<Record<number, string>>({});
  const [reviewFilter, setReviewFilter] = useState("all");
  const filteredScandalReview = scandalReview.filter((item) => reviewFilter === "all" || (item.payload_json?.status || "pending") === reviewFilter);
  const [aiSummaries, setAiSummaries] = useState<Array<{
    slug: string;
    displayName: string;
    party: string | null;
    state: string | null;
    summaryText: string;
    moderationStatus: "pending" | "approved" | "rejected";
    moderationNote: string;
    moderatedAt: string | null;
    qualityScore: number | null;
    fallbackUsed: boolean;
  }>>([]);
  const [aiSummaryFilter, setAiSummaryFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [aiSummaryDrafts, setAiSummaryDrafts] = useState<Record<string, string>>({});
  const [aiSummaryNotes, setAiSummaryNotes] = useState<Record<string, string>>({});
  const [savingModerationSlug, setSavingModerationSlug] = useState<string | null>(null);
  const filteredAiSummaries = aiSummaries.filter((item) => aiSummaryFilter === "all" || item.moderationStatus === aiSummaryFilter);

  useEffect(() => {
    let cancelled = false;
    // Verificação real de sessão administrativa no servidor (cookie HttpOnly)
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          localStorage.removeItem("authUser");
          window.location.href = "/login";
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (data?.user) {
          localStorage.setItem("authUser", JSON.stringify(data.user));
          if (data.user.role !== "admin") {
            window.location.href = "/dashboard";
          }
        }
      })
      .catch(() => {
        // Fallback imediato para checagem local se rede falhar antes do redirect
      });

    const authUser = localStorage.getItem("authUser");
    if (!authUser) {
      window.location.href = "/login";
      return () => { cancelled = true; };
    }

    try {
      const user = JSON.parse(authUser);
      if (user.role !== "admin") {
        window.location.href = "/dashboard";
        return () => { cancelled = true; };
      }
    } catch {
      window.location.href = "/login";
      return () => { cancelled = true; };
    }

    // Carregar status real da infra
    adminFetch("/api/infra/status")
      .then(res => res.json())
      .then(data => setInfraStatus(data))
      .catch(err => console.error("Falha ao carregar status da infra:", err));

    adminFetch("/api/dossier/field-status")
      .then(res => res.json())
      .then(data => {
        if (data?.success && Array.isArray(data.data)) {
          setFieldStatus(data);
        }
      })
      .catch(err => console.error("Falha ao carregar cobertura de campos:", err));

    // Carregar automações reais
    const loadJobs = () => {
      adminFetch("/api/infra/automation/jobs")
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) setAutomationJobs(data);
        })
        .catch(err => console.error("Falha ao carregar automações:", err));
    };

    // Carregar métricas de saúde reais
    const loadHealth = () => {
      adminFetch("/api/infra/health/metrics")
        .then(res => res.json())
        .then(data => {
          if (data?.news || data?.dbIntegrity || data?.iaLatency) setHealthMetrics(data);
        })
        .catch(err => console.error("Falha ao carregar health metrics:", err));
    };

    const loadAiSummaryMetrics = () => {
      adminFetch("/api/infra/ai/summary-metrics?limit=500")
        .then(res => res.json())
        .then(data => {
          if (data?.summaryNarrative || data?.connectionsReport) setAiSummaryMetrics(data);
        })
        .catch(err => console.error("Falha ao carregar métricas de IA:", err));
    };

    // Carregar logs reais do sistema
    const loadLogs = () => {
      adminFetch("/api/infra/logs?limit=40")
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) setSystemLogs(data);
        })
        .catch(err => console.error("Falha ao carregar logs:", err));
    };
    const loadScandalReview = () => {
      adminFetch("/api/admin/escandalos/revisao?limit=50")
        .then(res => res.ok ? res.json() : Promise.reject(new Error("Fila indisponível")))
        .then(data => setScandalReview(Array.isArray(data?.items) ? data.items : []))
        .catch(() => setScandalReview([]));
    };
    const loadNotifications = () => {
      adminFetch("/api/notificacoes?limit=20")
        .then(res => res.ok ? res.json() : Promise.reject(new Error("Notificações indisponíveis")))
        .then(data => setNotifications(Array.isArray(data?.notifications) ? data.notifications : []))
        .catch(() => setNotifications([]));
    };
    const loadAiSummaries = () => {
      adminFetch("/api/infra/ai/summaries?limit=50")
        .then(res => res.ok ? res.json() : Promise.reject(new Error("Fila de IA indisponível")))
        .then(data => {
          if (Array.isArray(data?.items)) setAiSummaries(data.items);
        })
        .catch(() => setAiSummaries([]));
    };

    loadJobs();
    loadHealth();
    loadAiSummaryMetrics();
    loadAiSummaries();
    loadLogs();
    loadScandalReview();
    loadNotifications();
    const interval = setInterval(() => {
      loadJobs();
      loadHealth();
      loadAiSummaryMetrics();
      loadLogs();
      loadScandalReview();
      loadNotifications();
    }, 10000); // Atualiza a cada 10s

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const handleModerateAiSummary = async (
    slug: string,
    status: "approved" | "rejected" | "pending",
  ) => {
    setSavingModerationSlug(slug);
    try {
      const current = aiSummaries.find((item) => item.slug === slug);
      const summaryText = (aiSummaryDrafts[slug] ?? current?.summaryText ?? "").trim();
      const note = (aiSummaryNotes[slug] ?? current?.moderationNote ?? "").trim();
      const body: Record<string, string> = { status, note };
      if (summaryText.length >= 10) {
        body.summaryText = summaryText;
      }
      const response = await adminFetch(`/api/infra/ai/summaries/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar a moderação.");
      setAiSummaries((previous) =>
        previous.map((item) =>
          item.slug === slug
            ? {
                ...item,
                summaryText: result.item?.summaryText ?? item.summaryText,
                moderationStatus: result.item?.moderationStatus ?? status,
                moderationNote: result.item?.moderationNote ?? note,
                moderatedAt: result.item?.moderatedAt ?? new Date().toISOString(),
              }
            : item,
        ),
      );
      toast({
        title: "Moderação registrada",
        description: `Resumo de ${current?.displayName || slug} marcado como "${status}".`,
      });
    } catch (error: any) {
      toast({
        title: "Erro na moderação",
        description: error.message || "Falha ao moderar resumo de IA.",
        variant: "destructive",
      });
    } finally {
      setSavingModerationSlug(null);
    }
  };

  const handleRunTask = async (jobId: string) => {
    try {
      const response = await adminFetch("/api/infra/enrichment/run-worker", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ worker: jobId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível iniciar a coleta.");
      setAutomationJobs((previous) => previous.map((job) => job.id === jobId ? { ...job, status: "processing" } : job));
      toast({ title: "Coleta iniciada", description: result.message });
    } catch (error: any) {
      toast({ title: "Coleta não iniciada", description: error.message, variant: "destructive" });
    }
  };

  const handleGlobalRefresh = async () => {
    setLoading(true);
    try {
      const response = await adminFetch("/api/infra/profile-cache/refresh", { method: "POST" });
      if (!response.ok) throw new Error("Falha ao atualizar o cache");
      toast({ title: "Cache Atualizado", description: "Todos os perfis de políticos foram invalidados e o cache reconstruído." });
    } catch (e) {
      toast({ title: "Erro", description: "Houve uma falha ao comunicar com o worker de cache.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async (id: number, status: "approved" | "rejected" | "needs_evidence") => {
    try {
      const response = await adminFetch(`/api/admin/escandalos/revisao/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, investigationLinks: (reviewLinks[id] || "").split(/\s+/).map((value) => value.trim()).filter((value) => /^https?:\/\//.test(value)).slice(0, 20) }),
      });
      if (!response.ok) throw new Error("Não foi possível atualizar a revisão.");
      setScandalReview((items) => items.map((item) => item.id === id ? { ...item, payload_json: { ...item.payload_json, status } } : item));
      toast({ title: "Revisão atualizada", description: `Status alterado para ${status}.` });
    } catch (error: any) {
      toast({ title: "Revisão não atualizada", description: error.message, variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 selection:bg-blue-500/30">
      <Header />

      <main id="main-content" className="pt-24 md:pt-28 pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">

          {/* Header Dashboard */}
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-10">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="rounded-full border-blue-500/30 bg-blue-500/10 text-blue-400 px-3">
                  <Activity className="w-3 h-3 mr-1.5" /> Administração TransparênciaBR
                </Badge>
                {infraStatus?.postgres?.ok && (
                  <Badge variant="outline" className="rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-400 px-3">
                   DB Online
                  </Badge>
                )}
              </div>
              <h1 className="mb-2 text-2xl font-bold tracking-tight text-white sm:text-4xl">Central de Comando</h1>
              <p className="text-slate-400 max-w-2xl">
                O site está operando em modo <strong>PostgreSQL Nativo</strong>. {fieldStatus?.data?.length || 0} campos automáticos estão sendo monitorados.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:flex-wrap">
              <Button onClick={handleGlobalRefresh} disabled={loading} className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white rounded-xl px-6">
                {loading ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                Invalidar Cache
              </Button>
              <Button variant="outline" className="w-full sm:w-auto border-slate-800 bg-slate-900/50 rounded-xl hover:bg-slate-800" asChild>
                <a href="/admin/backfill">
                  <Database className="w-4 h-4 mr-2" /> Backfill Avançado
                </a>
              </Button>
            </div>
          </div>

          <Tabs defaultValue="automations" className="space-y-6">
            <TabsList className="grid h-auto w-full grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-1 sm:grid-cols-2 sm:gap-1 lg:grid-cols-4">
              <TabsTrigger value="automations" className="w-full whitespace-normal rounded-lg px-3 py-3 text-center data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                <Zap className="mr-2 h-4 w-4 shrink-0" /> Robôs & Automações
              </TabsTrigger>
              <TabsTrigger value="health" className="w-full whitespace-normal rounded-lg px-3 py-3 text-center data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                <Activity className="mr-2 h-4 w-4 shrink-0" /> Saúde de Dados
              </TabsTrigger>
              <TabsTrigger value="infra" className="w-full whitespace-normal rounded-lg px-3 py-3 text-center data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                <Terminal className="mr-2 h-4 w-4 shrink-0" /> Infraestrutura
              </TabsTrigger>
              <TabsTrigger value="review" className="w-full whitespace-normal rounded-lg px-3 py-3 text-center data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                <ShieldAlert className="mr-2 h-4 w-4 shrink-0" /> Revisão ({scandalReview.length}) {notifications.length > 0 && <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-xs text-slate-950">{notifications.length}</span>}
              </TabsTrigger>
            </TabsList>

            {/* --- ABA: AUTOMAÇÕES --- */}
            <TabsContent value="automations" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

                <div className="xl:col-span-2 space-y-4 min-w-0">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-semibold text-white">Status dos Processos</h3>
                    <div className="hidden sm:flex items-center gap-4 text-xs uppercase tracking-widest font-bold text-slate-500">
                      <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Online</span>
                      <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span> Rodando</span>
                      <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Falha</span>
                    </div>
                  </div>

                  <div className="grid gap-3">
                    {automationJobs.map((job) => (
                      <Card key={job.id} className="border-slate-800/40 bg-slate-900/20 p-4 border-l-2 border-l-transparent hover:border-slate-700/60 transition-all min-w-0">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center justify-between">
                          <div className="flex items-start gap-4 min-w-0">
                            <div className={cn(
                              "p-2.5 rounded-xl",
                              job.type === 'IA' ? "bg-amber-500/10 text-amber-500" :
                              job.type === 'API' ? "bg-blue-500/10 text-blue-500" :
                              "bg-slate-500/10 text-slate-400"
                            )}>
                              {job.type === 'IA' ? <Zap className="w-5 h-5" /> : <Database className="w-5 h-5" />}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="font-bold text-slate-100 break-words">{job.name}</h4>
                                <Badge variant="secondary" className="bg-slate-800 text-xs uppercase">{job.type}</Badge>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5 break-words">{job.description}</p>
                              {job.lastError && <p className="mt-2 text-xs text-amber-300">{job.lastError}</p>}
                            </div>
                          </div>

                            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                            <div className="text-left sm:text-right">
                              <div className="text-xs text-slate-500 uppercase font-bold tracking-tighter">
                                {job.status === 'processing' ? 'Progresso' : 'Última Execução'}
                              </div>
                              <div className="text-xs text-slate-300">
                                {job.status === 'processing' ? `${job.progress || 0}%` : (job.lastRun ? new Date(job.lastRun).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Nunca')}
                              </div>
                            </div>
                            <Button
                              onClick={() => handleRunTask(job.id)}
                              disabled={job.status === 'processing'}
                              className={cn(
                                "min-h-11 w-full sm:w-auto rounded-lg px-4 font-semibold transition-all",
                                job.status === 'processing' ? "bg-slate-800 text-slate-500" : "bg-white text-slate-950 hover:bg-blue-500 hover:text-white"
                              )}
                            >
                              {job.status === 'processing' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
                              {job.status === 'processing' ? "Rodando..." : "Executar"}
                            </Button>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>

                 <div className="space-y-6 min-w-0">
                  {/* KPI Sidebar */}
                   <Card className="border-slate-800 bg-slate-900/40 p-5 min-w-0">
                    <h3 className="text-sm font-bold text-white mb-5 flex items-center gap-2">
                       <BarChart3 className="w-4 h-4 text-emerald-400" /> Cobertura Real-time
                    </h3>
                    <div className="space-y-5">
                       {fieldStatus?.summary && (
                         <div className="p-4 rounded-xl bg-slate-950/50 border border-slate-800 text-center">
                            <div className="text-3xl font-black text-white">{fieldStatus.summary.averageCompletion}%</div>
                            <div className="text-xs uppercase tracking-widest text-slate-500 font-bold mt-1">Média de Preenchimento</div>
                         </div>
                       )}

                       <div className="space-y-3">
                          {fieldStatus?.data?.slice(0, 4).map((f: any) => (
                            <div key={f.field}>
                              <div className="mb-1.5 flex flex-wrap justify-between gap-2 px-1 text-xs">
                                <span className="text-slate-400 capitalize">{f.field.replace(/_/g, ' ')}</span>
                                <span className="text-slate-200 font-mono">{f.percentage}%</span>
                              </div>
                              <Progress value={f.percentage} className="h-1 bg-slate-800" />
                            </div>
                          ))}
                       </div>

                       <Button variant="ghost" className="min-h-11 w-full text-xs text-blue-400 hover:text-blue-300 hover:bg-blue-500/5" asChild>
                         <a href="/admin/backfill">Ver cobertura completa <ArrowUpRight className="w-3 h-3 ml-1" /></a>
                       </Button>
                    </div>
                   </Card>

                   <Card className={cn(
                      "p-5 transition-all",
                      systemLogs.some(l => l.level === 'ERROR')
                        ? "border-rose-500/20 bg-rose-500/5"
                        : "border-slate-800 bg-slate-900/40"
                   )}>
                      <div className={cn(
                        "flex items-center gap-2 mb-3",
                        systemLogs.some(l => l.level === 'ERROR') ? "text-rose-400" : "text-emerald-400"
                      )}>
                         {systemLogs.some(l => l.level === 'ERROR') ? <ShieldAlert className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                         <span className="text-xs font-bold uppercase tracking-wider">
                           {systemLogs.some(l => l.level === 'ERROR') ? "Alertas Críticos" : "Saúde do Sistema"}
                         </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {systemLogs.find(l => l.level === 'ERROR' || l.level === 'WARN')?.message || "Todos os robôs e APIs estão operando dentro dos parâmetros de estabilidade esperados."}
                      </p>
                   </Card>
                </div>
              </div>
            </TabsContent>

            {/* --- ABA: SAÚDE --- */}
            <TabsContent value="health" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="grid gap-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                     <Card className="p-6 border-slate-800 bg-slate-900/20">
                        <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Integridade do Banco</h4>
                    <div className="flex flex-wrap items-baseline gap-2">
                           <span className="text-3xl font-bold text-emerald-400">{healthMetrics?.dbIntegrity?.overall != null ? `${healthMetrics.dbIntegrity.overall}%` : 'Sem medição'}</span>
                           <span className="text-xs text-slate-600">{healthMetrics?.dbIntegrity?.politicians || '0'} Políticos</span>
                        </div>
                     </Card>
                     <Card className="p-6 border-slate-800 bg-slate-900/20">
                      <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">IA p95 (Resumo)</h4>
                    <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-3xl font-bold text-blue-400">
                          {aiSummaryMetrics?.summaryNarrative?.latencyMs?.p95
                           ? `${(Number(aiSummaryMetrics.summaryNarrative.latencyMs.p95) / 1000).toFixed(2)}s`
                           : 'Sem amostras'}
                        </span>
                        <span className="text-xs text-slate-600">latência p95</span>
                        </div>
                     </Card>
                     <Card className="p-6 border-slate-800 bg-slate-900/20">
                        <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Total de Notícias</h4>
                        <div className="flex flex-wrap items-baseline gap-2">
                           <span className="text-3xl font-bold text-white">{healthMetrics?.news?.total?.toLocaleString() || '0'}</span>
                           <span className="text-xs text-slate-600">+{healthMetrics?.news?.today || '0'} hoje</span>
                        </div>
                     </Card>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    <Card className="p-6 border-slate-800 bg-slate-900/20">
                      <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Fallback IA</h4>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-3xl font-bold text-amber-400">
                          {aiSummaryMetrics?.summaryNarrative?.fallbackRatePercent != null
                            ? `${aiSummaryMetrics.summaryNarrative.fallbackRatePercent}%`
                            : '—'}
                        </span>
                        <span className="text-xs text-slate-600">resumo narrativo</span>
                      </div>
                    </Card>

                    <Card className="p-6 border-slate-800 bg-slate-900/20">
                      <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Qualidade Média</h4>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-3xl font-bold text-emerald-400">
                          {aiSummaryMetrics?.summaryNarrative?.quality?.avgScore != null
                            ? `${aiSummaryMetrics.summaryNarrative.quality.avgScore}`
                            : '—'}
                        </span>
                        <span className="text-xs text-slate-600">score 0-100</span>
                      </div>
                    </Card>

                    <Card className="p-6 border-slate-800 bg-slate-900/20">
                      <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Custo Médio</h4>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-3xl font-bold text-fuchsia-400">
                          {aiSummaryMetrics?.summaryNarrative?.estimatedCostUsd?.avgPerGeneration != null
                            ? `$${Number(aiSummaryMetrics.summaryNarrative.estimatedCostUsd.avgPerGeneration).toFixed(6)}`
                            : '—'}
                        </span>
                        <span className="text-xs text-slate-600">por geração</span>
                      </div>
                    </Card>
                  </div>

                  <Card className="border-slate-800 bg-slate-900/40 p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-bold text-white">Moderação de Resumos de IA</h3>
                        <p className="text-slate-400 text-sm mt-1">
                          Revise, edite, aprove ou rejeite os resumos narrativos gerados para perfis de políticos.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {([
                          ["all", "Todos"],
                          ["pending", "Pendentes"],
                          ["approved", "Aprovados"],
                          ["rejected", "Rejeitados"],
                        ] as const).map(([key, label]) => (
                          <Button
                            key={key}
                            type="button"
                            size="sm"
                            variant={aiSummaryFilter === key ? "default" : "outline"}
                            onClick={() => setAiSummaryFilter(key)}
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                    </div>

                    {filteredAiSummaries.length === 0 ? (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-400">
                        Nenhum resumo encontrado para este filtro.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {filteredAiSummaries.slice(0, 20).map((item) => {
                          const draftText = aiSummaryDrafts[item.slug] ?? item.summaryText;
                          const draftNote = aiSummaryNotes[item.slug] ?? item.moderationNote;
                          const isSaving = savingModerationSlug === item.slug;
                          return (
                            <div
                              key={item.slug}
                              className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="font-semibold text-white">{item.displayName}</span>
                                  <span className="ml-2 text-xs text-slate-400">
                                    {[item.party, item.state].filter(Boolean).join("/") || item.slug}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  {item.qualityScore != null && (
                                    <Badge variant="outline" className="text-xs">
                                      Score {item.qualityScore}
                                    </Badge>
                                  )}
                                  <Badge
                                    className={
                                      item.moderationStatus === "approved"
                                        ? "bg-emerald-500/20 text-emerald-300"
                                        : item.moderationStatus === "rejected"
                                        ? "bg-rose-500/20 text-rose-300"
                                        : "bg-amber-500/20 text-amber-300"
                                    }
                                  >
                                    {item.moderationStatus}
                                  </Badge>
                                </div>
                              </div>

                              <textarea
                                rows={3}
                                value={draftText}
                                onChange={(event) =>
                                  setAiSummaryDrafts((prev) => ({ ...prev, [item.slug]: event.target.value }))
                                }
                                aria-label={`Resumo de ${item.displayName}`}
                                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-primary focus:outline-none"
                              />

                              <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                                <input
                                  type="text"
                                  value={draftNote}
                                  onChange={(event) =>
                                    setAiSummaryNotes((prev) => ({ ...prev, [item.slug]: event.target.value }))
                                  }
                                  placeholder="Nota editorial opcional (ex.: corrigida referência de cargo)"
                                  aria-label={`Nota de moderação de ${item.displayName}`}
                                  className="min-h-11 flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-base text-slate-200 placeholder:text-slate-500 focus:border-primary focus:outline-none sm:text-sm"
                                />
                                <div className="flex gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={isSaving}
                                    onClick={() => void handleModerateAiSummary(item.slug, "approved")}
                                  >
                                    Aprovar
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    disabled={isSaving}
                                    onClick={() => void handleModerateAiSummary(item.slug, "rejected")}
                                  >
                                    Rejeitar
                                  </Button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Card>
               </div>
            </TabsContent>

            {/* --- ABA: INFRA --- */}
            <TabsContent value="infra" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <Card className="border-slate-800 bg-slate-900/20 p-6">
                     <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                        <Database className="w-5 h-5 text-blue-400" /> Database Status
                     </h3>
                     <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 py-3 border-b border-slate-800">
                           <span className="text-slate-400 text-sm">Provider</span>
                      <span className="text-white font-mono text-sm uppercase break-all">{infraStatus?.databaseProvider || '—'}</span>
                        </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 py-3 border-b border-slate-800">
                           <span className="text-slate-400 text-sm">Status PostgreSQL</span>
                           <Badge className={infraStatus?.postgres?.ok ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"}>
                              {infraStatus?.postgres?.ok ? 'CONECTADO' : 'DESCONECTADO'}
                           </Badge>
                        </div>
                     <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 py-3 border-b border-slate-800">
                           <span className="text-slate-400 text-sm">Versão do Cache</span>
                           <span className="text-white font-mono text-sm">v4.1.0-prod</span>
                        </div>
                     </div>
                  </Card>

                  <Card className="border-slate-800 bg-slate-900/20 p-6">
                     <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                        <Terminal className="w-5 h-5 text-emerald-400" /> Logs Rápidos
                     </h3>
                     <div className="bg-slate-950 rounded-xl p-4 font-mono text-xs leading-relaxed text-slate-400 h-64 overflow-y-auto overflow-x-auto min-w-0">
                        {systemLogs.length > 0 ? systemLogs.map((log, idx) => (
                          <div key={idx} className="mb-1">
                            <span className={cn(
                              "mr-2 font-bold",
                              log.level === 'ERROR' ? "text-rose-500" :
                              log.level === 'WARN' ? "text-amber-500" :
                              log.level === 'JOBS' ? "text-blue-400" :
                              log.level === 'IA' ? "text-purple-400" :
                              "text-emerald-500"
                            )}>
                              [{log.level}]
                            </span>
                            <span className="text-slate-600 mr-2">
                              {new Date(log.timestamp).toLocaleTimeString('pt-BR', { hour12: false })} -
                            </span>
                            <span className="text-slate-300">{log.message}</span>
                          </div>
                        )) : (
                          <div className="text-slate-600 animate-pulse">Iniciando monitoramento de logs...</div>
                        )}
                        <div className="text-slate-600 mt-4 animate-pulse">_ esperando novos eventos...</div>
                     </div>
                  </Card>
               </div>
            </TabsContent>
            <TabsContent value="review" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
              <Card className="border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-xl font-semibold">Pré-dossiês aguardando revisão</h2>
                <p className="mt-2 text-sm text-slate-400">Aprove, rejeite ou marque a necessidade de evidência antes de publicar um caso como dossiê.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {[['all','Todos'],['pending','Pendentes'],['needs_evidence','Precisam de evidência'],['approved','Aprovados'],['rejected','Rejeitados']].map(([value, label]) => <Button key={value} type="button" size="sm" variant={reviewFilter === value ? "default" : "outline"} onClick={() => setReviewFilter(value)}>{label}</Button>)}
                </div>
                <div className="mt-5 space-y-3">
                  {filteredScandalReview.slice(0, 20).map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div><p className="font-medium">{item.payload_json?.title || item.slug}</p><p className="mt-1 text-xs text-slate-500">{item.payload_json?.source || "Fonte jornalística"} · {item.payload_json?.politicianLinks?.length || 0} político(s) relacionado(s)</p></div>
                        <Badge variant="outline">{item.payload_json?.status || "pending"}</Badge>
                      </div>
                      {item.payload_json?.reviewHistory?.length > 0 && <p className="mt-2 text-xs text-slate-500">Última decisão: {item.payload_json.reviewHistory[item.payload_json.reviewHistory.length - 1].from} → {item.payload_json.reviewHistory[item.payload_json.reviewHistory.length - 1].to} em {formatDateTimeBR(item.payload_json.reviewHistory[item.payload_json.reviewHistory.length - 1].at)}</p>}
                      {item.payload_json?.link && <a className="mt-2 inline-flex min-h-11 items-center text-sm text-blue-300 underline" href={safeHref(item.payload_json.link)} target="_blank" rel="noreferrer">Abrir matéria original ↗</a>}
                      <input aria-label="URLs de investigações e documentos" value={reviewLinks[item.id] || ""} onChange={(event) => setReviewLinks((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Cole URLs de processos ou documentos (separadas por espaço)" className="mt-2 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-base text-slate-200 sm:text-sm" />
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => handleReview(item.id, "approved")}>Aprovar</Button>
                        <Button size="sm" variant="outline" onClick={() => handleReview(item.id, "needs_evidence")}>Pedir evidência</Button>
                        <Button size="sm" variant="destructive" onClick={() => handleReview(item.id, "rejected")}>Rejeitar</Button>
                      </div>
                    </div>
                  ))}
                  {!filteredScandalReview.length && <p className="text-sm text-slate-400">Nenhum pré-dossiê neste filtro.</p>}
                </div>
              </Card>
            </TabsContent>
          </Tabs>

        </div>
      </main>
    </div>
  );
}

// Icons placeholders if missing
function PlayIcon(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
  );
}

function adminFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  return fetch(input, { ...init, headers });
}
