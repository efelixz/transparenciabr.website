import { safeImageSrc } from "@shared/safe-url";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarClock, CheckCircle2, Filter, ShieldCheck, User } from "lucide-react";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type RawUser = Record<string, unknown>;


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
    const email = typeof authUser?.email === "string" ? authUser.email.trim() : "";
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

  if (!authUser) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Header />
        <main id="main-content" className="mx-auto max-w-6xl px-4 pb-12 pt-24 md:px-6 md:pt-28">
          <p role="status" aria-busy="true" className="text-sm text-muted-foreground">Verificando sessão…</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-12 pt-24 md:px-6 md:pt-28">
        <section className="space-y-6">
          <Card className="overflow-hidden border-border/70 bg-gradient-to-r from-secondary/60 via-background to-background p-4 sm:p-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <Avatar className="h-14 w-14 shrink-0 border border-border sm:h-20 sm:w-20">
                  <AvatarImage src={safeImageSrc(profile.avatar)} alt={profile.nome} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">{initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h1 className="break-words text-xl font-bold tracking-tight sm:text-2xl md:text-3xl">Olá, {profile.nome}</h1>
                    <Badge variant="outline">Conta ativa</Badge>
                  </div>
                  <p className="break-all text-sm text-muted-foreground">{profile.email || "E-mail não informado na sessão"}</p>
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

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="p-5">
              <h2 className="text-base font-semibold">Monitoramento</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Nenhum item monitorado está ligado à sua conta nesta base ainda. Quando o
                monitoramento for ativado, os itens aparecem aqui com a fonte — sem números de exemplo.
              </p>
            </Card>
            <Card className="p-5">
              <h2 className="text-base font-semibold">Alertas</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Nenhum alerta para a sua conta nesta base ainda. Preferências de alerta ficam em
                Configurações; ausência de alerta aqui não significa que nada mudou nas fontes oficiais.
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <h2 className="mb-4 text-lg font-semibold">Acompanhamento</h2>
              <p className="text-sm text-muted-foreground">
                Ainda não há acompanhamento ligado à sua conta. Explore políticos, votações e o
                radar regional pelas páginas públicas — cada dado exibido lá traz a fonte oficial.
              </p>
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

        </section>
      </main>
    </div>
  );
}
