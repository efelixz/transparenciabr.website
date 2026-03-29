import Header from "@/components/Header";
import { useState } from "react";
import { Search, CheckCircle, TrendingUp, MapPin, FileText, Clock } from "lucide-react";

type FilterType = "TODOS" | "POLÍTICOS" | "VOTAÇÕES" | "REGIÕES" | "TEMAS";

interface PoliticianCard {
  id: string;
  name: string;
  position: string;
  party: string;
  image: string;
  transparency: number;
  votes: number;
  featured: boolean;
}

interface BillCard {
  id: string;
  code: string;
  year: number;
  title: string;
  status: "APROVADO" | "REJEITADO" | "EM VOTAÇÃO" | "ARQUIVADO";
  date: string;
}

interface RegionCard {
  id: string;
  name: string;
  subtitle: string;
  politicians: number;
  investment: string;
}

export default function Explore() {
  const [searchQuery, setSearchQuery] = useState("Luiz Inácio");
  const [activeFilter, setActiveFilter] = useState<FilterType>("TODOS");

  const filters: FilterType[] = ["TODOS", "POLÍTICOS", "VOTAÇÕES", "REGIÕES", "TEMAS"];

  // Mock data
  const politicians: PoliticianCard[] = [
    {
      id: "1",
      name: "Luiz Inácio Lula da Silva",
      position: "Presidente da República",
      party: "PT",
      image: "👤",
      transparency: 8.4,
      votes: 92,
      featured: true,
    },
  ];

  const bills: BillCard[] = [
    {
      id: "1",
      code: "PL-33",
      year: 2024,
      title: "Segurança Pública e Transparência",
      status: "APROVADO",
      date: "14 ABR 2024",
    },
  ];

  const regions: RegionCard[] = [
    {
      id: "1",
      name: "SÃO PAULO",
      subtitle: "CAPITAL DO ESTADO",
      politicians: 148,
      investment: "R$ 4.2B",
    },
  ];

  const popularSearches = [
    { title: "Teto de Gastos 2024", count: "+350%" },
    { title: "Fundo Eleitoral", count: "+180%" },
    { title: "Arthur Lira", count: "+44%" },
    { title: "Reforma Tributária", count: "+27%" },
  ];

  const recentHistory = [
    { title: "\"Emendas parlamentares 2023\"\", time: \"há 2d" },
    { title: "\"Ministério da Saúde\"\", time: \"há 4d" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="pt-24 md:pt-28">
        {/* Search Section */}
        <section className="border-b border-border/30 py-8 md:py-12 bg-secondary/30">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            {/* Search Bar */}
            <div className="mb-8">
              <div className="relative max-w-2xl">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Busque políticos, votações ou regiões"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-input border border-border rounded-lg pl-12 pr-4 py-3 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary text-lg"
                />
              </div>
            </div>

            {/* Suggestions */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm text-muted-foreground">Você quis dizer:</span>
              <div className="flex flex-wrap gap-2">
                {["Lula", "Bolsonaro", "Governo Federal", "Votação"].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setSearchQuery(suggestion)}
                    className="px-4 py-1 rounded-full bg-blue-900/30 border border-blue-500/30 text-blue-300 hover:bg-blue-900/50 transition text-sm font-medium"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Filters */}
        <section className="border-b border-border/30 py-4 bg-background sticky top-24 md:top-28 z-40">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="flex gap-2 overflow-x-auto pb-2">
              {filters.map((filter) => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`px-4 py-2 rounded-full font-semibold text-sm whitespace-nowrap transition-colors ${
                    activeFilter === filter
                      ? "bg-primary text-primary-foreground"
                      : "border border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Main Content */}
        <section className="py-8 md:py-12">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="grid lg:grid-cols-3 gap-8">
              {/* Results */}
              <div className="lg:col-span-2 space-y-6">
                {/* Politicians */}
                {activeFilter === "TODOS" || activeFilter === "POLÍTICOS"
                  ? politicians.map((politician) => (
                      <div
                        key={politician.id}
                        className="bg-card border border-border rounded-lg p-6 hover:border-primary/50 transition"
                      >
                        <div className="flex gap-6">
                          {/* Image */}
                          <div className="flex-shrink-0">
                            <div className="w-20 h-20 md:w-24 md:h-24 bg-gradient-to-br from-blue-500 to-blue-700 rounded-lg flex items-center justify-center text-4xl">
                              {politician.image}
                            </div>
                          </div>

                          {/* Info */}
                          <div className="flex-1">
                            <div className="flex items-start justify-between mb-3">
                              <div>
                                <p className="text-xs text-muted-foreground uppercase tracking-wide">
                                  {politician.position}
                                </p>
                                <h3 className="text-xl md:text-2xl font-bold text-foreground">
                                  {politician.name}
                                </h3>
                                <p className="text-sm text-muted-foreground mt-1">
                                  {politician.party}
                                </p>
                              </div>
                              {politician.featured && (
                                <span className="px-3 py-1 bg-red-900/20 border border-red-500/30 text-red-400 text-xs font-semibold rounded">
                                  DESTAQUES
                                </span>
                              )}
                            </div>

                            {/* Stats */}
                            <div className="flex gap-6 text-sm">
                              <div>
                                <p className="text-muted-foreground">ÍNDICE DE TRANSPARÊNCIA</p>
                                <p className="text-2xl font-bold text-status-positive">
                                  {politician.transparency}
                                  <span className="text-lg text-muted-foreground">/10</span>
                                </p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">PRESENÇA EM VOTAÇÕES</p>
                                <p className="text-2xl font-bold text-foreground">
                                  {politician.votes}
                                  <span className="text-lg text-muted-foreground">%</span>
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Arrow */}
                          <div className="flex-shrink-0 flex items-center">
                            <svg
                              className="w-6 h-6 text-muted-foreground"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M9 5l7 7-7 7"
                              />
                            </svg>
                          </div>
                        </div>
                      </div>
                    ))
                  : null}

                {/* Bills */}
                {activeFilter === "TODOS" || activeFilter === "VOTAÇÕES"
                  ? bills.map((bill) => (
                      <div
                        key={bill.id}
                        className="bg-card border border-l-4 border-l-green-500 border-border rounded-lg p-6 hover:border-primary/50 transition relative"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex gap-4 flex-1">
                            <div className="flex-shrink-0 text-2xl">📋</div>
                            <div className="flex-1">
                              <p className="text-xs text-muted-foreground uppercase tracking-wide">
                                {bill.code}/{bill.year}
                              </p>
                              <h4 className="text-lg font-bold text-foreground">
                                {bill.title}
                              </h4>
                              <p className="text-xs text-muted-foreground mt-2">
                                VOTADO EM {bill.date}
                              </p>
                            </div>
                          </div>
                          <span className="px-4 py-2 bg-green-900/20 border border-green-500/30 text-green-400 text-xs font-bold rounded">
                            {bill.status}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-4 ml-12">
                          Projeto de lei que estabelece novas diretrizes para a divulgação de
                          dados orçamentários em tempo real por órgãos federais.
                        </p>
                        <button className="mt-4 ml-12 text-xs font-semibold text-primary hover:text-primary/80 transition flex items-center gap-2">
                          VER DETALHES
                          <svg
                            className="w-3 h-3"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M9 5l7 7-7 7"
                            />
                          </svg>
                        </button>
                      </div>
                    ))
                  : null}

                {/* Regions */}
                {activeFilter === "TODOS" || activeFilter === "REGIÕES"
                  ? regions.map((region) => (
                      <div
                        key={region.id}
                        className="bg-card border border-border rounded-lg overflow-hidden hover:border-primary/50 transition group"
                      >
                        {/* Region Image Background */}
                        <div className="h-32 bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 relative overflow-hidden group-hover:opacity-90 transition">
                          <div className="absolute inset-0 opacity-20 bg-pattern" />
                        </div>

                        {/* Region Info */}
                        <div className="p-6">
                          <h4 className="text-xl font-bold text-foreground">
                            {region.name}
                          </h4>
                          <p className="text-xs text-muted-foreground uppercase tracking-wide mt-1">
                            {region.subtitle}
                          </p>

                          {/* Stats */}
                          <div className="grid grid-cols-2 gap-4 mt-6">
                            <div>
                              <p className="text-muted-foreground text-xs uppercase">
                                Políticos Ativos
                              </p>
                              <p className="text-2xl font-bold text-foreground mt-1">
                                {region.politicians}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground text-xs uppercase">
                                Investimento 2024
                              </p>
                              <p className="text-2xl font-bold text-foreground mt-1">
                                {region.investment}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  : null}
              </div>

              {/* Sidebar */}
              <div className="space-y-6">
                {/* Popular Searches */}
                <div className="bg-card border border-border rounded-lg p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-bold text-foreground text-sm">🔥 BUSCAS POPULARES</h4>
                  </div>

                  <div className="space-y-3">
                    {popularSearches.map((item) => (
                      <button
                        key={item.title}
                        onClick={() => setSearchQuery(item.title)}
                        className="w-full text-left p-3 rounded hover:bg-secondary transition group"
                      >
                        <p className="text-sm font-medium text-foreground group-hover:text-primary transition">
                          {item.title}
                        </p>
                        <p className="text-xs text-muted-foreground">{item.count}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recent History */}
                <div className="bg-card border border-border rounded-lg p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-bold text-foreground text-sm">⏱️ HISTÓRICO RECENTE</h4>
                    <button className="text-xs text-primary hover:text-primary/80 transition">
                      Limpar
                    </button>
                  </div>

                  <div className="space-y-3">
                    {recentHistory.map((item) => (
                      <button
                        key={item.title}
                        onClick={() => setSearchQuery(item.title)}
                        className="w-full text-left p-3 rounded hover:bg-secondary transition group"
                      >
                        <p className="text-sm text-foreground group-hover:text-primary transition">
                          {item.title}
                        </p>
                        <p className="text-xs text-muted-foreground">{item.time}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search Tips */}
                <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-6">
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 text-xl">💡</div>
                    <div>
                      <h4 className="font-bold text-foreground text-sm mb-2">
                        Dica de Busca
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Você pode usar filtros como: <code>votos:sim</code>, <code>estado:SP</code> ou <code>estado:SP</code> para refinar seus resultados instantaneamente.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
