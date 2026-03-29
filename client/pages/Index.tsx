import Header from "@/components/Header";
import AlertCard from "@/components/AlertCard";
import EconomicCard from "@/components/EconomicCard";
import TrendingItem from "@/components/TrendingItem";
import {
  Search,
  Radio,
  Users,
  Vote,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Index() {
  // Mock data for alerts
  const alerts = [
    {
      id: "1",
      title: "PEC Emergencial em Votação",
      description:
        "Votação nominal iniciada na Câmara pode alterar o teto de gastos permanentemente.",
      region: "Brasília",
      time: "há 2h",
      severity: "critical" as const,
    },
    {
      id: "2",
      title: "Atualização de Patrimônio",
      description:
        "Prazo para declaração de bens de legisladores municipais encerra em 48 horas.",
      region: "São Paulo",
      time: "há 4h",
      severity: "medium" as const,
    },
    {
      id: "3",
      title: "Novo Dataset: Saúde",
      description:
        "Dados de repasses federais para o SUS agora disponíveis na API Transparência.",
      region: "Nacional",
      time: "há 6h",
      severity: "info" as const,
    },
  ];

  // Mock economic data
  const economicData = [
    {
      label: "PIB",
      value: "2.9",
      change: 2.9,
      unit: "%",
      icon: "📊",
    },
    {
      label: "Inflação",
      value: "4.62",
      change: -0.8,
      unit: "%",
      icon: "📈",
    },
    {
      label: "Desemprego",
      value: "7.8",
      change: 0.5,
      unit: "%",
      icon: "👥",
    },
    {
      label: "Selic",
      value: "11.25",
      change: 1.5,
      unit: "%",
      icon: "🏦",
    },
    {
      label: "Dólar",
      value: "R$ 4.96",
      change: 2.1,
      unit: "%",
      icon: "💵",
    },
    {
      label: "Câmbio",
      value: "Estável",
      change: 0,
      unit: "",
      icon: "📊",
    },
  ];

  // Mock trending data
  const trendingItems = [
    {
      rank: 1,
      title: "Arthur Lira",
      subtitle: "Político • Presidente da Câmara",
      type: "político" as const,
      region: "Alagoas",
      badge: "Explodindo" as const,
    },
    {
      rank: 2,
      title: "PL-33",
      subtitle: "Votação • Meio Ambiente",
      type: "votação" as const,
      region: "Nacional",
      badge: "Subindo" as const,
    },
    {
      rank: 3,
      title: "Amazonas",
      subtitle: "Região • Gastos Públicos",
      type: "region" as const,
      region: "Norte",
      badge: "Explodindo" as const,
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* Main content with padding for fixed header */}
      <main className="pt-24 md:pt-28">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-border/30">
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-16 md:py-24">
            <div className="text-center max-w-3xl mx-auto">
              <h2 className="text-4xl md:text-5xl font-bold text-foreground mb-4">
                Acompanhe o Poder em Tempo Real
              </h2>
              <p className="text-lg text-muted-foreground mb-8">
                Dados abertos, análises precisas e transparência radical sobre as
                instituições brasileiras.
              </p>
            </div>
          </div>
        </section>

        {/* Alertas Importantes */}
        <section className="border-b border-border/30 py-12 md:py-16">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-2xl md:text-3xl font-bold text-foreground">
                Alertas Importantes
              </h3>
            </div>

            {/* Horizontal Scroll Container */}
            <div className="overflow-x-auto pb-4 -mx-4 px-4 md:-mx-6 md:px-6">
              <div className="flex gap-4 min-w-min">
                {alerts.map((alert) => (
                  <AlertCard key={alert.id} {...alert} />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Resumo Rápido do País */}
        <section className="border-b border-border/30 py-12 md:py-16">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <h3 className="text-2xl md:text-3xl font-bold text-foreground mb-8">
              Resumo Rápido do País
            </h3>

            {/* Economic Cards Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-6 mb-8">
              {economicData.map((item) => (
                <EconomicCard
                  key={item.label}
                  label={item.label}
                  value={item.value}
                  change={item.change}
                  unit={item.unit}
                  icon={item.icon}
                />
              ))}
            </div>

            {/* AI Summary */}
            <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-6 md:p-8">
              <div className="flex items-start gap-4">
                <div className="text-3xl flex-shrink-0">🤖</div>
                <div>
                  <h4 className="font-bold text-foreground mb-2 flex items-center gap-2">
                    <span>ANÁLISE IA</span>
                  </h4>
                  <p className="text-muted-foreground text-sm md:text-base leading-relaxed">
                    "Economia em crescimento moderado com pressão inflacionária controlada.
                    O setor de serviços continua sendo o principal motor, enquanto a
                    volatilidade cambial reflete incertezas externas."
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Trending & Quick Actions */}
        <section className="py-12 md:py-16">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="grid md:grid-cols-2 gap-8 md:gap-12">
              {/* Trending Agora */}
              <div>
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-2xl md:text-3xl font-bold text-foreground">
                    Trending Agora
                  </h3>
                  <span className="text-xs text-muted-foreground">
                    🔄 Atualização em tempo real
                  </span>
                </div>

                <div className="space-y-2">
                  {trendingItems.map((item) => (
                    <TrendingItem key={item.rank} {...item} />
                  ))}
                </div>
              </div>

              {/* Ações Rápidas */}
              <div>
                <h3 className="text-2xl md:text-3xl font-bold text-foreground mb-8">
                  Ações Rápidas
                </h3>

                <div className="grid grid-cols-2 gap-4 md:gap-6">
                  {/* Verificar Informação */}
                  <button className="bg-card border border-border rounded-lg p-6 md:p-8 hover:border-primary/50 hover:bg-secondary transition-all group">
                    <div className="text-4xl mb-3">🔍</div>
                    <h4 className="font-bold text-foreground text-sm md:text-base group-hover:text-primary transition">
                      Verificar Informação
                    </h4>
                    <p className="text-xs text-muted-foreground mt-2">
                      Valide gastos e discursos
                    </p>
                  </button>

                  {/* Radar Regional */}
                  <button className="bg-card border border-border rounded-lg p-6 md:p-8 hover:border-primary/50 hover:bg-secondary transition-all group">
                    <div className="text-4xl mb-3">📡</div>
                    <h4 className="font-bold text-foreground text-sm md:text-base group-hover:text-primary transition">
                      Radar Regional
                    </h4>
                    <p className="text-xs text-muted-foreground mt-2">
                      Monitore seu estado/município
                    </p>
                  </button>

                  {/* Buscar Político */}
                  <button className="bg-card border border-border rounded-lg p-6 md:p-8 hover:border-primary/50 hover:bg-secondary transition-all group">
                    <div className="text-4xl mb-3">🧍</div>
                    <h4 className="font-bold text-foreground text-sm md:text-base group-hover:text-primary transition">
                      Buscar Político
                    </h4>
                    <p className="text-xs text-muted-foreground mt-2">
                      Ficha completa e antecedentes
                    </p>
                  </button>

                  {/* Votações */}
                  <button className="bg-card border border-border rounded-lg p-6 md:p-8 hover:border-primary/50 hover:bg-secondary transition-all group">
                    <div className="text-4xl mb-3">🗳️</div>
                    <h4 className="font-bold text-foreground text-sm md:text-base group-hover:text-primary transition">
                      Votações
                    </h4>
                    <p className="text-xs text-muted-foreground mt-2">
                      Entenda o impacto de cada lei
                    </p>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-border/30 py-12 md:py-16 bg-secondary/20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="grid md:grid-cols-3 gap-8 mb-8">
              <div>
                <h4 className="font-bold text-foreground mb-4">Sobre</h4>
                <p className="text-sm text-muted-foreground">
                  Transparência Brasil é uma iniciativa de código aberto para
                  análise de dados públicos.
                </p>
              </div>
              <div>
                <h4 className="font-bold text-foreground mb-4">Recursos</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>
                    <a href="#" className="hover:text-primary transition">
                      Documentação
                    </a>
                  </li>
                  <li>
                    <a href="#" className="hover:text-primary transition">
                      API
                    </a>
                  </li>
                  <li>
                    <a href="#" className="hover:text-primary transition">
                      GitHub
                    </a>
                  </li>
                </ul>
              </div>
              <div>
                <h4 className="font-bold text-foreground mb-4">Legal</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>
                    <a href="#" className="hover:text-primary transition">
                      Privacidade
                    </a>
                  </li>
                  <li>
                    <a href="#" className="hover:text-primary transition">
                      Termos de Uso
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="border-t border-border/30 pt-8 text-center text-sm text-muted-foreground">
              <p>
                © 2024 TRANSPARÊNCIA BRASIL. O PODER DO CONTROLE SOCIAL.
              </p>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
