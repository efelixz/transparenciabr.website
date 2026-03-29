import Header from "@/components/Header";
import { useState } from "react";
import { Share2, Heart, AlertCircle, TrendingUp, Award } from "lucide-react";
import { Button } from "@/components/ui/button";

type TabType = "visao-geral" | "historico" | "empresas" | "doacoes" | "votacoes" | "processos";

export default function PoliticoProfile() {
  const [activeTab, setActiveTab] = useState<TabType>("visao-geral");
  const [isFollowing, setIsFollowing] = useState(false);

  // Mock politician data
  const politician = {
    id: "TB-BR-001L",
    name: "Luiz Inácio Lula da Silva",
    position: "Presidente da República",
    party: "PT",
    partyFull: "Partido dos Trabalhadores",
    age: 78,
    state: "Pernambuco",
    stateElectoral: "SP",
    mandates: "3º Termo",
    mandateType: "Poder Executivo",
    career: "45+ Anos",
    careerType: "Sindicato / Política",
    riskScore: 78,
    riskLevel: "RISCO MODERADO-ALTO",
    image: "👤",
    following: 1234,
  };

  const tabs = [
    { id: "visao-geral" as const, label: "Visão Geral" },
    { id: "historico" as const, label: "Histórico" },
    { id: "empresas" as const, label: "Empresas" },
    { id: "doacoes" as const, label: "Doações" },
    { id: "votacoes" as const, label: "Votações" },
    { id: "processos" as const, label: "Processos", badge: "34" },
  ];

  const alerts = [
    {
      id: 1,
      title: "Novas doações identificadas",
      description: "Três ações em cinco regiões detectadas há 2h",
      icon: "🔔",
    },
    {
      id: 2,
      title: "Atualização de Vínculo",
      description: "Nova conexão com consórcio administrativo veiculada",
      icon: "🔗",
    },
    {
      id: 3,
      title: "Movimentação em Processo",
      description: "Petição arquivada em P* Instância / Justiça Federal",
      icon: "📋",
    },
  ];

  const metrics = [
    { label: "Qualidade da Declaração", value: "92%" },
    { label: "Frequência em Plenário", value: "N/A" },
    { label: "Indexação de Mídia", value: "Crítica" },
  ];

  const patrimonyData = [
    { year: 2018, individual: 2, investors: 1.5 },
    { year: 2019, individual: 2.5, investors: 2 },
    { year: 2020, individual: 3, investors: 2.5 },
    { year: 2021, individual: 3.5, investors: 3 },
    { year: 2022, individual: 4, investors: 3.5 },
    { year: 2023, individual: 4.5, investors: 4 },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="pt-24 md:pt-28">
        {/* Hero Section with Profile Header */}
        <section className="border-b border-border/30 py-12 md:py-16 bg-gradient-to-b from-secondary/40 to-background">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="grid md:grid-cols-3 gap-8">
              {/* Profile Image & Basic Info */}
              <div className="md:col-span-1 flex flex-col items-center md:items-start">
                <div className="w-48 h-48 md:w-56 md:h-56 bg-gradient-to-br from-slate-700 via-slate-600 to-slate-700 rounded-lg flex items-center justify-center text-9xl mb-6 shadow-lg">
                  {politician.image}
                </div>
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">
                  DOSSIÊ ATIVO • ID: {politician.id}
                </p>
                <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2 text-center md:text-left">
                  {politician.name}
                </h1>
                <p className="text-muted-foreground text-center md:text-left mb-4">
                  {politician.position} • {politician.party} - {politician.partyFull}
                </p>

                {/* Buttons */}
                <div className="flex gap-3 w-full md:w-auto justify-center md:justify-start flex-wrap">
                  <Button
                    onClick={() => setIsFollowing(!isFollowing)}
                    className={`flex items-center gap-2 ${
                      isFollowing
                        ? "bg-red-600 hover:bg-red-700"
                        : "bg-primary hover:bg-primary/90"
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${isFollowing ? "fill-current" : ""}`}
                    />
                    {isFollowing ? "Seguindo" : "Acompanhar"}
                  </Button>
                  <Button variant="outline" className="flex items-center gap-2">
                    <Share2 className="h-4 w-4" />
                    Compartilhar
                  </Button>
                </div>
              </div>

              {/* Risk Score & Stats */}
              <div className="md:col-span-2">
                {/* Risk Score */}
                <div className="mb-8 bg-blue-900/20 border border-blue-500/30 rounded-lg p-6 flex items-center gap-6">
                  <div className="flex-shrink-0">
                    <div className="relative w-32 h-32">
                      <svg className="w-full h-full" viewBox="0 0 120 120">
                        <circle
                          cx="60"
                          cy="60"
                          r="55"
                          fill="none"
                          stroke="hsl(210 20% 40%)"
                          strokeWidth="8"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="55"
                          fill="none"
                          stroke="hsl(120 73% 40%)"
                          strokeWidth="8"
                          strokeDasharray={`${(politician.riskScore / 100) * 345.6} 345.6`}
                          strokeLinecap="round"
                          style={{ transform: "rotate(-90deg)", transformOrigin: "60px 60px" }}
                        />
                        <text
                          x="60"
                          y="70"
                          textAnchor="middle"
                          className="text-4xl font-bold fill-status-positive"
                        >
                          {politician.riskScore}
                        </text>
                      </svg>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">
                      Score de Risco
                    </p>
                    <p className="text-xl font-bold text-foreground mb-3">
                      {politician.riskLevel}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Análises comportamentais complementares e indicadores de exposição.
                    </p>
                  </div>
                </div>

                {/* Info Cards Grid */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-card border border-border rounded-lg p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-3">
                      Idade
                    </p>
                    <p className="text-3xl font-bold text-foreground">
                      {politician.age}
                      <span className="text-lg text-muted-foreground ml-2">Anos</span>
                    </p>
                  </div>
                  <div className="bg-card border border-border rounded-lg p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-3">
                      Estado
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                      {politician.state}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Base Eleitoral: {politician.stateElectoral}
                    </p>
                  </div>
                  <div className="bg-card border border-border rounded-lg p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-3">
                      Mandatos
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                      {politician.mandates}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {politician.mandateType}
                    </p>
                  </div>
                  <div className="bg-card border border-border rounded-lg p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-3">
                      Carreira
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                      {politician.career}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {politician.careerType}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tabs */}
        <section className="border-b border-border/30 py-4 bg-background sticky top-24 md:top-28 z-40">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="flex items-center gap-6 overflow-x-auto pb-2">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors relative flex items-center gap-2 ${
                    activeTab === tab.id
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                  {tab.badge && (
                    <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded-full">
                      {tab.badge}
                    </span>
                  )}
                  {activeTab === tab.id && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Content Area */}
        <section className="py-12 md:py-16">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            {activeTab === "visao-geral" && (
              <div className="grid lg:grid-cols-3 gap-8">
                {/* Main Content */}
                <div className="lg:col-span-2 space-y-8">
                  {/* AI Summary */}
                  <div className="bg-blue-900/20 border-l-4 border-l-blue-500 border border-blue-500/30 rounded-lg p-6">
                    <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                      <Award className="h-5 w-5" />
                      Sumário de Inteligência (IA)
                    </h3>
                    <p className="text-muted-foreground leading-relaxed mb-4">
                      Político com forte atuação na base sindical, Luiz Inácio Lula da Silva
                      exerce seu terceiro mandato presidencial. Sua trajetória é marcada por uma
                      transição de liderança operária para a chefia do executivo federal. O dossiê
                      destaca uma rede de influência consolidada em setores industriais e sociais.
                      Recentemente, sua gestão tem focado na expansão fiscal e reestruturação de
                      relações diplomáticas globais.
                    </p>

                    <div className="flex flex-wrap gap-2">
                      <span className="px-3 py-1 bg-blue-900/30 border border-blue-500/30 rounded-full text-xs font-semibold text-blue-300">
                        INFLUÊNCIA ALTA
                      </span>
                      <span className="px-3 py-1 bg-blue-900/30 border border-blue-500/30 rounded-full text-xs font-semibold text-blue-300">
                        FOCO ECONOMIA
                      </span>
                      <span className="px-3 py-1 bg-blue-900/30 border border-blue-500/30 rounded-full text-xs font-semibold text-blue-300">
                        REDE SOCIAL AMPLA
                      </span>
                    </div>
                  </div>

                  {/* Patrimony Chart */}
                  <div className="bg-card border border-border rounded-lg p-6">
                    <h4 className="text-lg font-bold text-foreground mb-6">
                      Evolução Patrimonial Declarada
                    </h4>

                    {/* Legend */}
                    <div className="flex gap-6 mb-8">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-blue-400" />
                        <span className="text-sm text-muted-foreground">Indivíduo</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-blue-600" />
                        <span className="text-sm text-muted-foreground">Investimentos</span>
                      </div>
                    </div>

                    {/* Chart */}
                    <div className="flex items-end justify-center gap-3 h-64">
                      {patrimonyData.map((data) => (
                        <div key={data.year} className="flex flex-col items-center gap-2">
                          <div className="flex gap-1">
                            <div
                              className="bg-blue-400 rounded-sm"
                              style={{
                                width: "20px",
                                height: `${(data.individual / 5) * 200}px`,
                              }}
                            />
                            <div
                              className="bg-blue-600 rounded-sm"
                              style={{
                                width: "20px",
                                height: `${(data.investors / 5) * 200}px`,
                              }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {data.year}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sidebar */}
                <div className="space-y-6">
                  {/* Recent Alerts */}
                  <div className="bg-card border border-border rounded-lg p-6">
                    <h4 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                      <AlertCircle className="h-5 w-5" />
                      ALERTAS RECENTES
                    </h4>

                    <div className="space-y-4">
                      {alerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="pb-4 border-b border-border/30 last:border-0 last:pb-0"
                        >
                          <div className="flex gap-3">
                            <span className="text-2xl flex-shrink-0">{alert.icon}</span>
                            <div>
                              <p className="text-sm font-semibold text-foreground">
                                {alert.title}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                {alert.description}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Transparency Metrics */}
                  <div className="bg-card border border-border rounded-lg p-6">
                    <h4 className="text-lg font-bold text-foreground mb-4 uppercase tracking-wide text-sm">
                      MÉTRICAS DE TRANSPARÊNCIA
                    </h4>

                    <div className="space-y-4">
                      {metrics.map((metric) => (
                        <div key={metric.label} className="pb-4 border-b border-border/30 last:border-0">
                          <p className="text-xs text-muted-foreground mb-2">
                            {metric.label}
                          </p>
                          <p className="text-xl font-bold text-foreground">
                            {metric.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Other tabs content */}
            {activeTab !== "visao-geral" && (
              <div className="bg-card border border-border rounded-lg p-12 text-center">
                <p className="text-muted-foreground mb-4 text-lg">
                  Aba "{tabs.find((t) => t.id === activeTab)?.label}" em desenvolvimento
                </p>
                <p className="text-sm text-muted-foreground">
                  Esta seção será preenchida em breve com conteúdo detalhado.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
