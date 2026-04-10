import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, CalendarClock, CheckCircle2, Eye, Filter, ShieldCheck, User } from "lucide-react";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Progress } from "../components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type RawUser = Record<string, unknown>;

const monitoringItems = [
  {
    tipo: "Votação",
    titulo: "PEC da Reforma Administrativa",
    status: "Em análise",
    data: "Sessão prevista para amanhã",
  },
  {
    tipo: "Político",
    titulo: "Comissão de Fiscalização Orçamentária",
    status: "72 parlamentares monitorados",
    data: "Atualizado há 3h",
  },
  {
    tipo: "Regional",
    titulo: "Radar de gastos estaduais",
    status: "Cobertura ativa em 27 UFs",
    data: "Última ingestão hoje",
  },
];

const alerts = [
  {
    titulo: "Nova pauta de votação crítica",
    desc: "Uma pauta com alto impacto fiscal entrou na agenda da semana.",
    severity: "high",
  },
  {
    titulo: "Atualização de dossiê disponível",
    desc: "Dados de fontes oficiais foram consolidados para 124 perfis.",
    severity: "normal",
  },
  {
    titulo: "Resumo semanal pronto",
    desc: "Seu panorama personalizado de movimentações já está disponível.",
    severity: "normal",
  },
];

function readAuthUser(): RawUser | null {
  try {
    const raw = localStorage.getItem("authUser");
    return raw ? (JSON.parse(raw) as RawUser) : null;
  } catch {
    return null;
  }
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [authUser, setAuthUser] = useState<RawUser | null>(null);

  useEffect(() => {
    const user = readAuthUser();
    if (!user) {
      navigate("/login");
      return;
    }

    setAuthUser(user);
  }, [navigate]);

  const profile = useMemo(() => {
    const nome = String(authUser?.nome || authUser?.name || authUser?.full_name || "Cidadão").trim();
    const email = String(authUser?.email || "sem-email@transparenciabr.com").trim();
    const avatar = String(
      authUser?.photo_url || authUser?.fotoUrl || authUser?.avatar || authUser?.avatarUrl || authUser?.image || "",
    ).trim();

    return {
      nome,
      email,
      avatar,
    };
  }, [authUser]);

  const initials = useMemo(() => {
    return (
      profile.nome
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((chunk) => chunk[0]?.toUpperCase())
        .join("") || "U"
    );
  }, [profile.nome]);

  if (!authUser) return null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="mx-auto max-w-6xl px-4 pb-12 pt-24 md:px-6 md:pt-28">
        <section className="space-y-6">
          <Card className="overflow-hidden border-border/70 bg-gradient-to-r from-secondary/60 via-background to-background p-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <Avatar className="h-20 w-20 border border-border">
                  <AvatarImage src={profile.avatar || undefined} alt={profile.nome} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">{initials}</AvatarFallback>
                </Avatar>
                <div>
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Olá, {profile.nome}</h1>
                    <Badge variant="outline">Conta ativa</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{profile.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button variant="outline" asChild>
                  <Link to="/perfil">
                    <User className="mr-2 h-4 w-4" /> Editar perfil
                  </Link>
                </Button>
                <Button asChild>
                  <Link to="/configuracoes">
                    <Filter className="mr-2 h-4 w-4" /> Ajustar preferências
                  </Link>
                </Button>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs uppercase tracking-wide text-muted-foreground">Saúde da conta</span>
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-bold">98%</p>
              <p className="mt-1 text-xs text-muted-foreground">Cadastro completo e com alta confiabilidade.</p>
              <Progress className="mt-4 h-2" value={98} />
            </Card>

            <Card className="p-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs uppercase tracking-wide text-muted-foreground">Itens monitorados</span>
                <Eye className="h-4 w-4 text-blue-500" />
              </div>
              <p className="text-2xl font-bold">{monitoringItems.length * 7}</p>
              <p className="mt-1 text-xs text-muted-foreground">Fontes, pautas e políticos em observação contínua.</p>
            </Card>

            <Card className="p-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs uppercase tracking-wide text-muted-foreground">Alertas recentes</span>
                <Bell className="h-4 w-4 text-amber-500" />
              </div>
              <p className="text-2xl font-bold">{alerts.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Atualizações relevantes para sua conta e monitoramento.</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <h2 className="mb-4 text-lg font-semibold">Acompanhamento estratégico</h2>
              <div className="space-y-3">
                {monitoringItems.map((item) => (
                  <div key={item.titulo} className="rounded-lg border border-border/70 p-4">
                    <div className="mb-1 flex items-center justify-between gap-3">
                      <span className="text-xs uppercase tracking-wide text-muted-foreground">{item.tipo}</span>
                      <span className="text-xs text-muted-foreground">{item.data}</span>
                    </div>
                    <h3 className="font-semibold">{item.titulo}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{item.status}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="mb-4 text-lg font-semibold">Próximas ações</h2>
              <ul className="space-y-3 text-sm">
                <li className="flex items-start gap-2">
                  <CalendarClock className="mt-0.5 h-4 w-4 text-primary" />
                  Revisar a agenda legislativa da semana.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-500" />
                  Confirmar preferências de alerta em Configurações.
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 text-blue-500" />
                  Atualizar dados de perfil para melhorar personalização.
                </li>
              </ul>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {alerts.map((alerta) => (
              <Card
                key={alerta.titulo}
                className={
                  alerta.severity === "high"
                    ? "border-l-4 border-l-amber-500 p-4"
                    : "border-l-4 border-l-primary p-4"
                }
              >
                <h3 className="font-semibold">{alerta.titulo}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{alerta.desc}</p>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border/30 py-12 md:py-16 bg-secondary/20 mt-12 text-xs text-muted-foreground text-center">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <p>© {new Date().getFullYear()} TRANSPARÊNCIABR — O PODER DO CONTROLE SOCIAL.</p>
        </div>
      </footer>
    </div>
  );
}
