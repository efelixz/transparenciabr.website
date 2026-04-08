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
}

// O mock agora é usado apenas como reserva de layout inicial
const JOBS_METRIC_MOCK: AutomationJob[] = [];

export default function AdminDashboard() {
  const { toast } = useToast();
  const [infraStatus, setInfraStatus] = useState<any>(null);
  const [fieldStatus, setFieldStatus] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [automationJobs, setAutomationJobs] = useState<AutomationJob[]>(JOBS_METRIC_MOCK);
  const [healthMetrics, setHealthMetrics] = useState<any>(null);
  const [aiSummaryMetrics, setAiSummaryMetrics] = useState<any>(null);
  const [systemLogs, setSystemLogs] = useState<any[]>([]);

  useEffect(() => {
    // Verificação de Segurança de Admin
    const authUser = localStorage.getItem("authUser");
    if (!authUser) {
      window.location.href = "/login";
      return;
    }

    try {
      const user = JSON.parse(authUser);
      if (user.role !== "admin") {
        window.location.href = "/dashboard";
        return;
      }
    } catch {
      window.location.href = "/login";
      return;
    }

    // Carregar status real da infra
    fetch("/api/infra/status")
      .then(res => res.json())
      .then(data => setInfraStatus(data))
      .catch(err => console.error("Falha ao carregar status da infra:", err));

    // Carregar automações reais
    const loadJobs = () => {
      fetch("/api/infra/automation/jobs")
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) setAutomationJobs(data);
        })
        .catch(err => console.error("Falha ao carregar automações:", err));
    };

    // Carregar métricas de saúde reais
    const loadHealth = () => {
      fetch("/api/infra/health/metrics")
        .then(res => res.json())
        .then(data => setHealthMetrics(data))
        .catch(err => console.error("Falha ao carregar health metrics:", err));
    };

    const loadAiSummaryMetrics = () => {
      fetch("/api/infra/ai/summary-metrics?limit=500")
        .then(res => res.json())
        .then(data => setAiSummaryMetrics(data))
        .catch(err => console.error("Falha ao carregar métricas de IA:", err));
    };

    // Carregar logs reais do sistema
    const loadLogs = () => {
      fetch("/api/infra/logs?limit=40")
        .then(res => res.json())
        .then(data => setSystemLogs(data))
        .catch(err => console.error("Falha ao carregar logs:", err));
    };

    loadJobs();
    loadHealth();
    loadAiSummaryMetrics();
    loadLogs();
    const interval = setInterval(() => {
      loadJobs();
      loadHealth();
      loadAiSummaryMetrics();
      loadLogs();
    }, 10000); // Atualiza a cada 10s

    return () => clearInterval(interval);
  }, []);

  const handleRunTask = (jobId: string) => {
    toast({
      title: "Task Iniciada",
      description: `O robô ${jobId} foi enfileirado para execução forçada.`,
    });
    
    // Simular mudança de status para processando
    setAutomationJobs(prev => prev.map(j => j.id === jobId ? { ...j, status: 'processing' } : j));
    
    // Se for um worker específico (regional_economy, datajud, pncp, camara)
    const specificWorkers = ['regional_economy', 'datajud', 'pncp', 'camara', 'senado', 'tse', 'news'];
    
    if (specificWorkers.includes(jobId)) {
      fetch("/api/infra/enrichment/run-worker", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worker: jobId })
      });
    } else {
      fetch("/api/infra/enrichment/run-worker", { method: "POST" });
    }
  };

  const handleGlobalRefresh = async () => {
    setLoading(true);
    try {
      await fetch("/api/infra/profile-cache/refresh", { method: "POST" });
      toast({ title: "Cache Atualizado", description: "Todos os perfis de políticos foram invalidados e o cache reconstruído." });
    } catch (e) {
      toast({ title: "Erro", description: "Houve uma falha ao comunicar com o worker de cache.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 selection:bg-blue-500/30">
      <Header />
      
      <main className="pt-24 md:pt-28 pb-12">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          
          {/* Header Dashboard */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Badge variant="outline" className="rounded-full border-blue-500/30 bg-blue-500/10 text-blue-400 px-3">
                  <Activity className="w-3 h-3 mr-1.5" /> Administração TransBrasil
                </Badge>
                {infraStatus?.postgres?.ok && (
                  <Badge variant="outline" className="rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-400 px-3">
                   DB Online
                  </Badge>
                )}
              </div>
              <h1 className="text-4xl font-bold tracking-tight text-white mb-2">Central de Comando</h1>
              <p className="text-slate-400 max-w-2xl">
                O site está operando em modo <strong>PostgreSQL Nativo</strong>. {fieldStatus?.data?.length || 0} campos automáticos estão sendo monitorados.
              </p>
            </div>
            
            <div className="flex flex-wrap gap-3">
              <Button onClick={handleGlobalRefresh} disabled={loading} className="bg-blue-600 hover:bg-blue-500 text-white rounded-xl px-6">
                {loading ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                Invalidar Cache
              </Button>
              <Button variant="outline" className="border-slate-800 bg-slate-900/50 rounded-xl hover:bg-slate-800" asChild>
                <a href="/admin/backfill">
                  <Database className="w-4 h-4 mr-2" /> Backfill Avançado
                </a>
              </Button>
            </div>
          </div>

          <Tabs defaultValue="automations" className="space-y-6">
            <TabsList className="bg-slate-900/80 border border-slate-800 p-1 rounded-xl h-12 inline-flex overflow-x-auto max-w-full">
              <TabsTrigger value="automations" className="rounded-lg px-6 data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                <Zap className="w-4 h-4 mr-2" /> Robôs & Automações
              </TabsTrigger>
              <TabsTrigger value="health" className="rounded-lg px-6 data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                <Activity className="w-4 h-4 mr-2" /> Saúde de Dados
              </TabsTrigger>
              <TabsTrigger value="infra" className="rounded-lg px-6 data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                <Terminal className="w-4 h-4 mr-2" /> Infraestrutura
              </TabsTrigger>
            </TabsList>

            {/* --- ABA: AUTOMAÇÕES --- */}
            <TabsContent value="automations" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                <div className="lg:col-span-2 space-y-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-semibold text-white">Status dos Processos</h3>
                    <div className="flex items-center gap-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">
                      <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Online</span>
                      <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span> Rodando</span>
                      <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Falha</span>
                    </div>
                  </div>

                  <div className="grid gap-3">
                    {automationJobs.map((job) => (
                      <Card key={job.id} className="border-slate-800/40 bg-slate-900/20 p-4 border-l-2 border-l-transparent hover:border-slate-700/60 transition-all">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-4">
                            <div className={cn(
                              "p-2.5 rounded-xl",
                              job.type === 'IA' ? "bg-amber-500/10 text-amber-500" :
                              job.type === 'API' ? "bg-blue-500/10 text-blue-500" :
                              "bg-slate-500/10 text-slate-400"
                            )}>
                              {job.type === 'IA' ? <Zap className="w-5 h-5" /> : <Database className="w-5 h-5" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-slate-100">{job.name}</h4>
                                <Badge variant="secondary" className="bg-slate-800 text-[9px] uppercase">{job.type}</Badge>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">{job.description}</p>
                            </div>
                          </div>

                            <div className="flex items-center gap-4">
                            <div className="text-right hidden sm:block">
                              <div className="text-[10px] text-slate-500 uppercase font-bold tracking-tighter">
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
                                "h-9 rounded-lg px-4 font-semibold transition-all",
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

                <div className="space-y-6">
                  {/* KPI Sidebar */}
                   <Card className="border-slate-800 bg-slate-900/40 p-5">
                    <h3 className="text-sm font-bold text-white mb-5 flex items-center gap-2">
                       <BarChart3 className="w-4 h-4 text-emerald-400" /> Cobertura Real-time
                    </h3>
                    <div className="space-y-5">
                       {fieldStatus?.summary && (
                         <div className="p-4 rounded-xl bg-slate-950/50 border border-slate-800 text-center">
                            <div className="text-3xl font-black text-white">{fieldStatus.summary.averageCompletion}%</div>
                            <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mt-1">Média de Preenchimento</div>
                         </div>
                       )}
                       
                       <div className="space-y-3">
                          {fieldStatus?.data?.slice(0, 4).map((f: any) => (
                            <div key={f.field}>
                              <div className="flex justify-between text-xs mb-1.5 px-1">
                                <span className="text-slate-400 capitalize">{f.field.replace(/_/g, ' ')}</span>
                                <span className="text-slate-200 font-mono">{f.percentage}%</span>
                              </div>
                              <Progress value={f.percentage} className="h-1 bg-slate-800" />
                            </div>
                          ))}
                       </div>
                       
                       <Button variant="ghost" className="w-full text-xs text-blue-400 hover:text-blue-300 hover:bg-blue-500/5" asChild>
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
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                     <Card className="p-6 border-slate-800 bg-slate-900/20">
                        <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Integridade do Banco</h4>
                        <div className="flex items-baseline gap-2">
                           <span className="text-3xl font-bold text-emerald-400">{healthMetrics?.dbIntegrity?.overall || '99.8'}%</span>
                           <span className="text-xs text-slate-600">{healthMetrics?.dbIntegrity?.politicians || '0'} Políticos</span>
                        </div>
                     </Card>
                     <Card className="p-6 border-slate-800 bg-slate-900/20">
                      <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">IA p95 (Resumo)</h4>
                        <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-bold text-blue-400">
                          {aiSummaryMetrics?.summaryNarrative?.latencyMs?.p95
                           ? `${(Number(aiSummaryMetrics.summaryNarrative.latencyMs.p95) / 1000).toFixed(2)}s`
                           : `${healthMetrics?.iaLatency?.avg || '1.2'}s`}
                        </span>
                        <span className="text-xs text-slate-600">latência p95</span>
                        </div>
                     </Card>
                     <Card className="p-6 border-slate-800 bg-slate-900/20">
                        <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Total de Notícias</h4>
                        <div className="flex items-baseline gap-2">
                           <span className="text-3xl font-bold text-white">{healthMetrics?.news?.total?.toLocaleString() || '0'}</span>
                           <span className="text-xs text-slate-600">+{healthMetrics?.news?.today || '0'} hoje</span>
                        </div>
                     </Card>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card className="p-6 border-slate-800 bg-slate-900/20">
                      <h4 className="text-slate-500 text-xs font-bold uppercase mb-2">Fallback IA</h4>
                      <div className="flex items-baseline gap-2">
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
                      <div className="flex items-baseline gap-2">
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
                      <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-bold text-fuchsia-400">
                          {aiSummaryMetrics?.summaryNarrative?.estimatedCostUsd?.avgPerGeneration != null
                            ? `$${Number(aiSummaryMetrics.summaryNarrative.estimatedCostUsd.avgPerGeneration).toFixed(6)}`
                            : '—'}
                        </span>
                        <span className="text-xs text-slate-600">por geração</span>
                      </div>
                    </Card>
                  </div>
                  
                  <Card className="border-slate-800 bg-slate-900/40 p-8 flex flex-col items-center justify-center text-center">
                     <div className="w-16 h-16 rounded-full bg-slate-800/50 flex items-center justify-center mb-6">
                        <Search className="w-8 h-8 text-slate-500" />
                     </div>
                     <h3 className="text-xl font-bold text-white">Auditoria de Dados</h3>
                     <p className="text-slate-500 text-sm mt-2 max-w-lg">
                       Em breve: Interface para moderar resumos gerados por IA e corrigir manualmente dados de sanções administrativas (CEIS/CNEP).
                     </p>
                  </Card>
               </div>
            </TabsContent>

            {/* --- ABA: INFRA --- */}
            <TabsContent value="infra" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Card className="border-slate-800 bg-slate-900/20 p-6">
                     <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                        <Database className="w-5 h-5 text-blue-400" /> Database Status
                     </h3>
                     <div className="space-y-4">
                        <div className="flex justify-between items-center py-3 border-b border-slate-800">
                           <span className="text-slate-400 text-sm">Provider</span>
                           <span className="text-white font-mono text-sm uppercase">{infraStatus?.databaseProvider || '—'}</span>
                        </div>
                        <div className="flex justify-between items-center py-3 border-b border-slate-800">
                           <span className="text-slate-400 text-sm">Status PostgreSQL</span>
                           <Badge className={infraStatus?.postgres?.ok ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"}>
                              {infraStatus?.postgres?.ok ? 'CONECTADO' : 'DESCONECTADO'}
                           </Badge>
                        </div>
                         <div className="flex justify-between items-center py-3 border-b border-slate-800">
                           <span className="text-slate-400 text-sm">Versão do Cache</span>
                           <span className="text-white font-mono text-sm">v4.1.0-prod</span>
                        </div>
                     </div>
                  </Card>

                  <Card className="border-slate-800 bg-slate-900/20 p-6">
                     <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                        <Terminal className="w-5 h-5 text-emerald-400" /> Logs Rápidos
                     </h3>
                     <div className="bg-slate-950 rounded-xl p-4 font-mono text-[10px] leading-relaxed text-slate-400 h-64 overflow-y-auto">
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
