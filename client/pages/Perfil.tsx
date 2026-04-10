import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type RawUser = Record<string, unknown>;

function readAuthUser(): RawUser | null {
  try {
    const raw = localStorage.getItem("authUser");
    return raw ? (JSON.parse(raw) as RawUser) : null;
  } catch {
    return null;
  }
}

function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export default function Perfil() {
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    email: "",
    cpf: "",
    dataNascimento: "",
    cidade: "",
    uf: "",
    avatar: "",
  });

  useEffect(() => {
    const user = readAuthUser();
    if (!user) {
      navigate("/login");
      return;
    }

    const nome =
      String(user.nome || user.name || user.full_name || user.display_name || "").trim() || "Cidadão";
    const email = String(user.email || "").trim();
    const cpf = String(user.cpf || "").trim();
    const dataNascimento = String(user.birth_date || user.data_nascimento || "").trim();
    const cidade = String(user.city || user.cidade || "").trim();
    const uf = String(user.state || user.uf || "").trim();
    const avatar = String(
      user.photo_url || user.fotoUrl || user.avatar || user.avatarUrl || user.image || user.photo || "",
    ).trim();

    setForm({
      nome,
      email,
      cpf: cpf ? formatCpf(cpf) : "",
      dataNascimento,
      cidade,
      uf,
      avatar,
    });
    setLoaded(true);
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

  const handleSave = () => {
    const current = readAuthUser() || {};
    const updated = {
      ...current,
      nome: form.nome,
      full_name: form.nome,
      email: form.email,
      cpf: form.cpf.replace(/\D/g, ""),
      birth_date: form.dataNascimento,
      city: form.cidade,
      state: form.uf,
      photo_url: form.avatar,
      avatar: form.avatar,
    };

    localStorage.setItem("authUser", JSON.stringify(updated));
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  if (!loaded) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="mx-auto max-w-6xl px-4 pb-12 pt-24 md:px-6 md:pt-28">
        <section className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight">Perfil</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Gerencie seus dados públicos da conta e mantenha seu cadastro atualizado.
          </p>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="p-6 lg:col-span-1">
            <div className="flex flex-col items-center text-center">
              <Avatar className="h-24 w-24 border border-border">
                <AvatarImage src={form.avatar || undefined} alt={form.nome} />
                <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">{initials}</AvatarFallback>
              </Avatar>
              <h2 className="mt-4 text-xl font-semibold">{form.nome || "Sem nome"}</h2>
              <p className="text-sm text-muted-foreground">{form.email || "Sem e-mail"}</p>
              <Badge variant="outline" className="mt-3">Conta verificada</Badge>
            </div>

            <div className="mt-6 space-y-3 border-t border-border pt-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Cidade</span>
                <span>{form.cidade || "-"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Estado</span>
                <span>{form.uf || "-"}</span>
              </div>
            </div>
          </Card>

          <Card className="p-6 lg:col-span-2">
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
                <Label htmlFor="perfil-email">E-mail</Label>
                <Input
                  id="perfil-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="voce@email.com"
                />
              </div>

              <div>
                <Label htmlFor="perfil-cpf">CPF</Label>
                <Input
                  id="perfil-cpf"
                  value={form.cpf}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cpf: formatCpf(e.target.value),
                    }))
                  }
                  placeholder="000.000.000-00"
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
                <Label htmlFor="perfil-avatar">URL da foto de perfil</Label>
                <Input
                  id="perfil-avatar"
                  value={form.avatar}
                  onChange={(e) => setForm((prev) => ({ ...prev, avatar: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => navigate("/dashboard")}>Voltar ao dashboard</Button>
              <Button onClick={handleSave}>Salvar alterações</Button>
            </div>
            {saved ? (
              <p className="mt-3 text-right text-sm text-emerald-500">Perfil salvo com sucesso.</p>
            ) : null}
          </Card>
        </div>
      </main>
    </div>
  );
}
