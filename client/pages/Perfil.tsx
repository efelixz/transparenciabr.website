import { safeImageSrc } from "@shared/safe-url";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SegurancaConta from "@/components/conta/SegurancaConta";

export default function Perfil() {
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [hasCpf, setHasCpf] = useState(false);
  const [conta, setConta] = useState({ role: "", emailVerified: false, totpEnabled: false });
  const [form, setForm] = useState({
    nome: "",
    email: "",
    dataNascimento: "",
    cidade: "",
    uf: "",
    avatar: "",
  });

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 401) {
          localStorage.removeItem("authUser");
          navigate("/login");
          return;
        }
        if (!response.ok) {
          setError("Não foi possível carregar os dados da conta.");
          setLoaded(true);
          return;
        }
        const data = await response.json();
        const user = data?.user;
        if (!user) {
          navigate("/login");
          return;
        }
        localStorage.setItem("authUser", JSON.stringify(user));
        setHasCpf(Boolean(user.has_cpf));
        setConta({
          role: String(user.role || ""),
          emailVerified: Boolean(user.email_verified),
          totpEnabled: Boolean(user.totp_enabled),
        });
        setForm({
          nome: String(user.full_name || "").trim(),
          email: String(user.email || "").trim(),
          dataNascimento: String(user.birth_date || "").trim(),
          cidade: String(user.city || "").trim(),
          uf: String(user.state || "").trim(),
          avatar: String(user.avatar_url || "").trim(),
        });
        setLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setError("Falha de conexão ao carregar o perfil.");
        setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  const initials = useMemo(() => {
    return (
      form.nome
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((chunk) => chunk[0]?.toUpperCase())
        .join("") || "U"
    );
  }, [form.nome]);

  const handleSave = async () => {
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: form.nome.trim(),
          birth_date: form.dataNascimento.trim(),
          city: form.cidade.trim(),
          state: form.uf.trim().toUpperCase(),
          avatar_url: form.avatar.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        localStorage.removeItem("authUser");
        navigate("/login");
        return;
      }
      if (!response.ok) {
        setError(data.error || "Não foi possível salvar o perfil.");
        return;
      }
      if (data.user) {
        localStorage.setItem("authUser", JSON.stringify(data.user));
        window.dispatchEvent(new Event("storage"));
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setError("Erro de conexão ao salvar o perfil.");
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

      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-12 pt-24 md:px-6 md:pt-28">
        <section className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight">Perfil</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Gerencie seus dados da conta salvos no servidor.
          </p>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="p-4 sm:p-6 lg:col-span-1">
            <div className="flex flex-col items-center text-center">
              <Avatar className="h-24 w-24 border border-border">
                <AvatarImage src={safeImageSrc(form.avatar)} alt={form.nome} />
                <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">{initials}</AvatarFallback>
              </Avatar>
              <h2 className="mt-4 break-words text-xl font-semibold">{form.nome || "Sem nome"}</h2>
              <p className="break-all text-sm text-muted-foreground">{form.email || "Sem e-mail"}</p>
              <Badge variant="outline" className="mt-3">Conta ativa</Badge>
            </div>

            <div className="mt-6 space-y-3 border-t border-border pt-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">CPF</span>
                <span>{hasCpf ? "Cadastrado (pseudonimizado)" : "Não informado"}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Cidade</span>
                <span>{form.cidade || "-"}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Estado</span>
                <span>{form.uf || "-"}</span>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-6 lg:col-span-2">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <Label htmlFor="perfil-nome">Nome completo</Label>
                <Input
                  id="perfil-nome"
                  value={form.nome}
                  onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
                  placeholder="Seu nome completo"
                />
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="perfil-email">E-mail (identificador da conta)</Label>
                <Input
                  id="perfil-email"
                  type="email"
                  value={form.email}
                  disabled
                  readOnly
                />
              </div>

              <div>
                <Label htmlFor="perfil-nascimento">Data de nascimento</Label>
                <Input
                  id="perfil-nascimento"
                  type="date"
                  value={form.dataNascimento}
                  onChange={(e) => setForm((prev) => ({ ...prev, dataNascimento: e.target.value }))}
                />
              </div>

              <div>
                <Label htmlFor="perfil-cidade">Cidade</Label>
                <Input
                  id="perfil-cidade"
                  value={form.cidade}
                  onChange={(e) => setForm((prev) => ({ ...prev, cidade: e.target.value }))}
                  placeholder="Sua cidade"
                />
              </div>

              <div>
                <Label htmlFor="perfil-uf">Estado (UF)</Label>
                <Input
                  id="perfil-uf"
                  value={form.uf}
                  onChange={(e) => setForm((prev) => ({ ...prev, uf: e.target.value.toUpperCase().slice(0, 2) }))}
                  placeholder="SP"
                />
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="perfil-avatar">URL da foto de perfil (HTTPS)</Label>
                <Input
                  id="perfil-avatar"
                  value={form.avatar}
                  onChange={(e) => setForm((prev) => ({ ...prev, avatar: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
            </div>

            {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => navigate("/dashboard")}>Voltar ao dashboard</Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? "Salvando..." : "Salvar alterações"}
              </Button>
            </div>
            {saved ? (
              <p className="mt-3 text-right text-sm text-emerald-500">Perfil salvo no servidor com sucesso.</p>
            ) : null}
          </Card>
        </div>

        <SegurancaConta
          email={form.email}
          role={conta.role}
          emailVerified={conta.emailVerified}
          totpEnabled={conta.totpEnabled}
        />
      </main>
    </div>
  );
}
