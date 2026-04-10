import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface UserSettings {
  emailAlerts: boolean;
  pushAlerts: boolean;
  weeklySummary: boolean;
  privacyProfilePublic: boolean;
  autoPlayMedia: boolean;
}

const DEFAULT_SETTINGS: UserSettings = {
  emailAlerts: true,
  pushAlerts: false,
  weeklySummary: true,
  privacyProfilePublic: false,
  autoPlayMedia: false,
};

function readSettings(): UserSettings {
  try {
    const raw = localStorage.getItem("userSettings");
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function Configuracoes() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const authUser = localStorage.getItem("authUser");
    if (!authUser) {
      navigate("/login");
      return;
    }

    setSettings(readSettings());
  }, [navigate]);

  const updateSetting = (key: keyof UserSettings, value: boolean) => {
    const next = { ...settings, [key]: value };
    setSettings(next);
    localStorage.setItem("userSettings", JSON.stringify(next));
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="mx-auto max-w-5xl px-4 pb-12 pt-24 md:px-6 md:pt-28">
        <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Ajuste notificações, privacidade e preferências da conta.
            </p>
          </div>
          <Badge variant="outline" className="w-fit">Conta padrão</Badge>
        </section>

        <div className="grid grid-cols-1 gap-6">
          <Card className="p-6">
            <h2 className="text-lg font-semibold">Notificações</h2>
            <p className="mb-5 text-sm text-muted-foreground">Defina como deseja receber atualizações da plataforma.</p>

            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="cfg-email">Alertas por e-mail</Label>
                  <p className="text-xs text-muted-foreground">Avisos sobre novas votações e movimentações de políticos monitorados.</p>
                </div>
                <Switch
                  id="cfg-email"
                  checked={settings.emailAlerts}
                  onCheckedChange={(checked) => updateSetting("emailAlerts", checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="cfg-push">Notificações push</Label>
                  <p className="text-xs text-muted-foreground">Notificações diretas no navegador em tempo quase real.</p>
                </div>
                <Switch
                  id="cfg-push"
                  checked={settings.pushAlerts}
                  onCheckedChange={(checked) => updateSetting("pushAlerts", checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="cfg-weekly">Resumo semanal</Label>
                  <p className="text-xs text-muted-foreground">Receba uma síntese semanal com destaques e indicadores.</p>
                </div>
                <Switch
                  id="cfg-weekly"
                  checked={settings.weeklySummary}
                  onCheckedChange={(checked) => updateSetting("weeklySummary", checked)}
                />
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold">Privacidade e Experiência</h2>
            <p className="mb-5 text-sm text-muted-foreground">Controle de exposição de dados e comportamento da interface.</p>

            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="cfg-privacy">Perfil público</Label>
                  <p className="text-xs text-muted-foreground">Permite que seu nome e preferências públicas apareçam em rankings comunitários.</p>
                </div>
                <Switch
                  id="cfg-privacy"
                  checked={settings.privacyProfilePublic}
                  onCheckedChange={(checked) => updateSetting("privacyProfilePublic", checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="cfg-autoplay">Reprodução automática de mídia</Label>
                  <p className="text-xs text-muted-foreground">Ativa vídeos e prévias automáticas em cards de conteúdo.</p>
                </div>
                <Switch
                  id="cfg-autoplay"
                  checked={settings.autoPlayMedia}
                  onCheckedChange={(checked) => updateSetting("autoPlayMedia", checked)}
                />
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold">Sessão e Segurança</h2>
            <p className="mb-5 text-sm text-muted-foreground">Ações rápidas de gerenciamento da sua conta.</p>

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => navigate("/perfil")}>Editar perfil</Button>
              <Button variant="outline" onClick={() => navigate("/dashboard")}>Ir para dashboard</Button>
            </div>
          </Card>
        </div>

        {saved ? <p className="mt-4 text-right text-sm text-emerald-500">Configurações salvas.</p> : null}
      </main>
    </div>
  );
}
