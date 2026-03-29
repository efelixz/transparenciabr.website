import Header from "@/components/Header";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, Filter, Star } from "lucide-react";

interface Politician {
  id: string;
  name: string;
  position: string;
  party: string;
  state: string;
  image: string;
  transparency: number;
  voting: number;
  featured: boolean;
  mandateExpiry: string;
}

type SortBy = "relevancia" | "transparencia" | "votacoes" | "nome";

export default function Politicos() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedParty, setSelectedParty] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>("relevancia");
  const [viewType, setViewType] = useState<"list" | "grid">("list");

  // Mock data
  const politicians: Politician[] = [
    {
      id: "1",
      name: "Luiz Inácio Lula da Silva",
      position: "Presidente da República",
      party: "PT",
      state: "SP",
      image: "👤",
      transparency: 8.4,
      voting: 92,
      featured: true,
      mandateExpiry: "2026",
    },
    {
      id: "2",
      name: "Kamala Harris",
      position: "Vice-Presidente",
      party: "PT",
      state: "RJ",
      image: "👩",
      transparency: 7.9,
      voting: 88,
      featured: false,
      mandateExpiry: "2026",
    },
    {
      id: "3",
      name: "Arthur Lira",
      position: "Presidente da Câmara",
      party: "PP",
      state: "AL",
      image: "👨",
      transparency: 6.5,
      voting: 85,
      featured: true,
      mandateExpiry: "2025",
    },
    {
      id: "4",
      name: "Marina Silva",
      position: "Ministra do Meio Ambiente",
      party: "REDE",
      state: "AC",
      image: "👩",
      transparency: 8.8,
      voting: 94,
      featured: false,
      mandateExpiry: "2026",
    },
    {
      id: "5",
      name: "Fernando Haddad",
      position: "Ministro da Fazenda",
      party: "PT",
      state: "SP",
      image: "👨",
      transparency: 8.1,
      voting: 90,
      featured: false,
      mandateExpiry: "2026",
    },
  ];

  const parties = ["PT", "PP", "MDB", "REDE", "PSD", "PSDB"];
  const states = [
    "SP",
    "RJ",
    "MG",
    "BA",
    "RS",
    "SC",
    "PR",
    "PE",
    "CE",
    "PA",
    "AL",
    "AC",
  ];

  const filteredPoliticians = politicians.filter((p) => {
    const matchesSearch = p.name
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    const matchesParty = !selectedParty || p.party === selectedParty;
    const matchesState = !selectedState || p.state === selectedState;
    return matchesSearch && matchesParty && matchesState;
  });

  const sortedPoliticians = [...filteredPoliticians].sort((a, b) => {
    switch (sortBy) {
      case "transparencia":
        return b.transparency - a.transparency;
      case "votacoes":
        return b.voting - a.voting;
      case "nome":
        return a.name.localeCompare(b.name);
      case "relevancia":
      default:
        return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
    }
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="pt-24 md:pt-28">
        {/* Hero Section */}
        <section className="border-b border-border/30 py-8 md:py-12 bg-secondary/30">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Políticos
            </h1>
            <p className="text-muted-foreground mb-8">
              Conheça os políticos brasileiros, seus gastos, votações e índices de
              transparência
            </p>

            {/* Search Bar */}
            <div className="relative max-w-2xl">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <input
                type="text"
                placeholder="Busque por nome, partido ou posição"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-input border border-border rounded-lg pl-12 pr-4 py-3 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary text-base"
              />
            </div>
          </div>
        </section>

        {/* Filters & Controls */}
        <section className="border-b border-border/30 py-6 bg-background sticky top-24 md:top-28 z-40">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="grid md:grid-cols-4 gap-4 mb-4">
              {/* Party Filter */}
              <div>
                <label className="text-sm font-semibold text-muted-foreground block mb-2">
                  Partido
                </label>
                <select
                  value={selectedParty || ""}
                  onChange={(e) =>
                    setSelectedParty(e.target.value || null)
                  }
                  className="w-full bg-card border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Todos os partidos</option>
                  {parties.map((party) => (
                    <option key={party} value={party}>
                      {party}
                    </option>
                  ))}
                </select>
              </div>

              {/* State Filter */}
              <div>
                <label className="text-sm font-semibold text-muted-foreground block mb-2">
                  Estado
                </label>
                <select
                  value={selectedState || ""}
                  onChange={(e) =>
                    setSelectedState(e.target.value || null)
                  }
                  className="w-full bg-card border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Todos os estados</option>
                  {states.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort */}
              <div>
                <label className="text-sm font-semibold text-muted-foreground block mb-2">
                  Ordenar por
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="w-full bg-card border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="relevancia">Relevância</option>
                  <option value="transparencia">Transparência</option>
                  <option value="votacoes">Votações</option>
                  <option value="nome">Nome (A-Z)</option>
                </select>
              </div>

              {/* View Type Toggle */}
              <div>
                <label className="text-sm font-semibold text-muted-foreground block mb-2">
                  Visualização
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewType("list")}
                    className={`flex-1 px-3 py-2 rounded-lg border text-sm font-medium transition ${
                      viewType === "list"
                        ? "bg-primary border-primary text-primary-foreground"
                        : "border-border hover:border-primary/50"
                    }`}
                  >
                    Lista
                  </button>
                  <button
                    onClick={() => setViewType("grid")}
                    className={`flex-1 px-3 py-2 rounded-lg border text-sm font-medium transition ${
                      viewType === "grid"
                        ? "bg-primary border-primary text-primary-foreground"
                        : "border-border hover:border-primary/50"
                    }`}
                  >
                    Grid
                  </button>
                </div>
              </div>
            </div>

            {/* Results Counter */}
            <div className="text-sm text-muted-foreground">
              {sortedPoliticians.length} político
              {sortedPoliticians.length !== 1 ? "s" : ""} encontrado
              {sortedPoliticians.length !== 1 ? "s" : ""}
            </div>
          </div>
        </section>

        {/* Results */}
        <section className="py-8 md:py-12">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            {sortedPoliticians.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-muted-foreground text-lg">
                  Nenhum político encontrado
                </p>
              </div>
            ) : viewType === "list" ? (
              // List View
              <div className="space-y-4">
                {sortedPoliticians.map((politician) => (
                  <Link
                    key={politician.id}
                    to={`/politicos/${politician.id}`}
                    className="bg-card border border-border rounded-lg p-6 hover:border-primary/50 transition cursor-pointer group block"
                  >
                    <div className="flex gap-6">
                      {/* Image */}
                      <div className="flex-shrink-0">
                        <div className="w-20 h-20 md:w-24 md:h-24 bg-gradient-to-br from-blue-500 to-blue-700 rounded-lg flex items-center justify-center text-4xl">
                          {politician.image}
                        </div>
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wide">
                              {politician.position}
                            </p>
                            <h3 className="text-lg md:text-xl font-bold text-foreground group-hover:text-primary transition">
                              {politician.name}
                            </h3>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-sm font-semibold px-2 py-1 bg-blue-900/20 border border-blue-500/30 text-blue-300 rounded">
                                {politician.party}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {politician.state}
                              </span>
                            </div>
                          </div>
                          {politician.featured && (
                            <div className="flex items-center gap-1 text-yellow-400 bg-yellow-900/20 px-3 py-1 rounded-full flex-shrink-0">
                              <Star className="h-3 w-3 fill-current" />
                              <span className="text-xs font-semibold">Destaque</span>
                            </div>
                          )}
                        </div>

                        {/* Stats */}
                        <div className="grid grid-cols-3 gap-4 md:gap-6 text-sm">
                          <div>
                            <p className="text-muted-foreground text-xs uppercase">
                              Transparência
                            </p>
                            <p className="text-2xl font-bold text-status-positive mt-1">
                              {politician.transparency}
                              <span className="text-lg text-muted-foreground">/10</span>
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs uppercase">
                              Votações
                            </p>
                            <p className="text-2xl font-bold text-foreground mt-1">
                              {politician.voting}
                              <span className="text-lg text-muted-foreground">%</span>
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs uppercase">
                              Mandato
                            </p>
                            <p className="text-lg font-bold text-foreground mt-1">
                              até {politician.mandateExpiry}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Arrow */}
                      <div className="flex-shrink-0 flex items-center">
                        <svg
                          className="w-6 h-6 text-muted-foreground group-hover:text-primary transition"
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
                  </Link>
                ))}
              </div>
            ) : (
              // Grid View
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {sortedPoliticians.map((politician) => (
                  <Link
                    key={politician.id}
                    to={`/politicos/${politician.id}`}
                    className="bg-card border border-border rounded-lg overflow-hidden hover:border-primary/50 transition cursor-pointer group block"
                  >
                    {/* Card Header */}
                    <div className="h-32 bg-gradient-to-r from-blue-500 to-blue-700 flex items-center justify-center">
                      <div className="text-6xl">{politician.image}</div>
                    </div>

                    {/* Card Content */}
                    <div className="p-4 md:p-6">
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">
                        {politician.position}
                      </p>
                      <h3 className="text-lg font-bold text-foreground mt-2 line-clamp-2 group-hover:text-primary transition">
                        {politician.name}
                      </h3>

                      <div className="flex items-center gap-2 mt-3 mb-4">
                        <span className="text-xs font-semibold px-2 py-1 bg-blue-900/20 border border-blue-500/30 text-blue-300 rounded">
                          {politician.party}
                        </span>
                        {politician.featured && (
                          <div className="text-yellow-400 text-lg">⭐</div>
                        )}
                      </div>

                      {/* Stats Grid */}
                      <div className="space-y-2 border-t border-border/30 pt-4">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Transparência</span>
                          <span className="font-bold text-status-positive">
                            {politician.transparency}/10
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Votações</span>
                          <span className="font-bold">{politician.voting}%</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Estado</span>
                          <span className="font-bold">{politician.state}</span>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
