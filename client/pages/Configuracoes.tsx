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

export default function Configuracoes() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/settings", { credentials: "same-origin" })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 401) {
          localStorage.removeItem("authUser");
          navigate("/login");
          return;
        }
        if (response.ok) {
          const data = await response.json();
          const merged = { ...DEFAULT_SETTINGS, ...(data?.settings || {}) };
          setSettings(merged);
          localStorage.setItem("userSettings", JSON.stringify(merged));
        } else {
          setError("Não foi possível carregar suas configurações.");
        }
        setLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setError("Falha de conexão ao carregar configurações.");
        setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  const updateSetting = async (key: keyof UserSettings, value: boolean) => {
    const previous = settings;
    const next = { ...settings, [key]: value };
    setSettings(next);
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/auth/settings", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (response.status === 401) {
        localStorage.removeItem("authUser");
        navigate("/login");
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setSettings(previous);
        setError(data.error || "Não foi possível salvar a preferência.");
        return;
      }
      const persisted = { ...DEFAULT_SETTINGS, ...(data?.settings || next) };
      setSettings(persisted);
      localStorage.setItem("userSettings", JSON.stringify(persisted));
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch {
      setSettings(previous);
      setError("Erro de conexão ao salvar a preferência.");
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main id="main-content" className="mx-auto max-w-5xl px-4 pb-12 pt-24 md:px-6 md:pt-28">
        <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Ajuste notificações, privacidade e preferências persistidas na sua conta.
            </p>
          </div>
          <Badge variant="outline" className="w-fit">Sincronizado com servidor</Badge>
        </section>

        {error ? (
          <div role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6">
          <Card className="p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Notificações</h2>
            <p className="mb-5 text-sm text-muted-foreground">Defina como deseja receber atualizações da plataforma.</p>

            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="cfg-email">Alertas por e-mail</Label>
                  <p className="text-xs text-muted-foreground">Avisos sobre novas votações e movimentações de políticos monitorados.</p>
                </div>
                <Switch
                  id="cfg-email"
                  className="shrink-0"
                  disabled={saving}
                  checked={settings.emailAlerts}
                  onCheckedChange={(checked) => void updateSetting("emailAlerts", checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="cfg-push">Notificações push</Label>
                  <p className="text-xs text-muted-foreground">Notificações diretas no navegador em tempo quase real.</p>
                </div>
                <Switch
                  id="cfg-push"
                  className="shrink-0"
                  disabled={saving}
                  checked={settings.pushAlerts}
                  onCheckedChange={(checked) => void updateSetting("pushAlerts", checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="cfg-weekly">Resumo semanal</Label>
                  <p className="text-xs text-muted-foreground">Receba uma síntese semanal com destaques e indicadores.</p>
                </div>
                <Switch
                  id="cfg-weekly"
                  className="shrink-0"
                  disabled={saving}
                  checked={settings.weeklySummary}
                  onCheckedChange={(checked) => void updateSetting("weeklySummary", checked)}
                />
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Privacidade e Experiência</h2>
            <p className="mb-5 text-sm text-muted-foreground">Controle de exposição de dados e comportamento da interface.</p>

            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="cfg-privacy">Perfil público</Label>
                  <p className="text-xs text-muted-foreground">Permite que seu nome e preferências públicas apareçam em rankings comunitários.</p>
                </div>
                <Switch
                  id="cfg-privacy"
                  className="shrink-0"
                  disabled={saving}
                  checked={settings.privacyProfilePublic}
                  onCheckedChange={(checked) => void updateSetting("privacyProfilePublic", checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="cfg-autoplay">Reprodução automática de mídia</Label>
                  <p className="text-xs text-muted-foreground">Ativa vídeos e prévias automáticas em cards de conteúdo.</p>
                </div>
                <Switch
                  id="cfg-autoplay"
                  className="shrink-0"
                  disabled={saving}
                  checked={settings.autoPlayMedia}
                  onCheckedChange={(checked) => void updateSetting("autoPlayMedia", checked)}
                />
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Sessão e Segurança</h2>
            <p className="mb-5 text-sm text-muted-foreground">Ações rápidas de gerenciamento da sua conta.</p>

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => navigate("/perfil")}>Editar perfil</Button>
              <Button variant="outline" onClick={() => navigate("/recuperar-conta")}>Redefinir senha</Button>
              <Button variant="outline" onClick={() => navigate("/dashboard")}>Ir para dashboard</Button>
            </div>
          </Card>
        </div>

        {saved ? <p className="mt-4 text-right text-sm text-emerald-500">Configurações salvas no servidor.</p> : null}
      </main>
    </div>
  );
}
