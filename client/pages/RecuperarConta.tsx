import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";

type Step = "email" | "sent" | "newPassword" | "done";

export default function RecuperarConta() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialToken = (searchParams.get("token") || "").trim();

  const [step, setStep] = useState<Step>(initialToken ? "newPassword" : "email");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  useEffect(() => {
    const paramToken = (searchParams.get("token") || "").trim();
    if (paramToken) {
      setToken(paramToken);
      setStep("newPassword");
    }
  }, [searchParams]);

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMessage("");
    if (!email.trim()) {
      setError("Informe um e-mail válido.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Não foi possível enviar o e-mail de recuperação.");
        return;
      }
      setInfoMessage(
        data.message ||
          "Se o e-mail estiver cadastrado, enviaremos um link de redefinição válido por 30 minutos.",
      );
      setStep("sent");
    } catch {
      setError("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const normalizedToken = token.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(normalizedToken)) {
      setError("Informe o código/token válido recebido por e-mail.");
      return;
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      setError("A nova senha deve ter entre 12 e 128 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: normalizedToken, newPassword }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Não foi possível redefinir a senha. Verifique se o link não expirou.");
        return;
      }
      setStep("done");
    } catch {
      setError("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const visibleSteps: Step[] = ["email", "sent", "newPassword"];
  const activeIndex = step === "done" ? visibleSteps.length : visibleSteps.indexOf(step);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center pt-24 md:pt-28 pb-12">
        <section className="w-full max-w-md px-4 md:px-0">
          <Card className="border border-border p-8 shadow-xl md:p-10">
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <svg className="h-7 w-7 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                </svg>
              </div>
              <h1 className="text-3xl font-bold md:text-4xl">Recuperar Acesso</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {step === "email"
                  ? "Informe seu e-mail para receber o link de redefinição de senha"
                  : step === "sent"
                  ? "Verifique sua caixa de entrada"
                  : step === "newPassword"
                  ? "Crie uma nova senha forte (12 a 128 caracteres)"
                  : "Senha redefinida com sucesso"}
              </p>
            </div>

            <div className="mb-8 flex items-center gap-2">
              {visibleSteps.map((s, i) => (
                <React.Fragment key={s}>
                  <div
                    className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all ${
                      activeIndex === i
                        ? "bg-primary text-primary-foreground"
                        : activeIndex > i
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {activeIndex > i ? (
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </div>
                  {i < visibleSteps.length - 1 && (
                    <div
                      className={`h-px flex-1 transition-all ${
                        activeIndex > i ? "bg-emerald-500/40" : "bg-border/40"
                      }`}
                    />
                  )}
                </React.Fragment>
              ))}
            </div>

            {step === "email" && (
              <form onSubmit={handleSendEmail} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium" htmlFor="recuperar-email">
                    E-mail cadastrado
                  </label>
                  <input
                    id="recuperar-email"
                    type="email"
                    autoComplete="email"
                    className="w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Enviaremos um link de uso único válido por 30 minutos.
                  </p>
                </div>

                {error && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Enviando..." : "Enviar link de recuperação"}
                </Button>
              </form>
            )}

            {step === "sent" && (
              <div className="space-y-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10">
                  <svg className="h-8 w-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>

                <div>
                  <p className="font-semibold text-foreground">Solicitação registrada</p>
                  <p className="mt-2 text-sm text-muted-foreground">{infoMessage}</p>
                </div>

                <div className="rounded-lg border border-border/50 bg-secondary/20 p-4 text-left text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">Não recebeu?</p>
                  <ul className="mt-2 list-inside list-disc space-y-1">
                    <li>Verifique sua pasta de spam</li>
                    <li>Confira se o e-mail está correto</li>
                    <li>
                      <button
                        type="button"
                        onClick={() => setStep("email")}
                        className="text-primary hover:underline"
                      >
                        Tentar com outro e-mail
                      </button>
                    </li>
                  </ul>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => setStep("newPassword")}
                >
                  Já tenho o token do e-mail
                </Button>
              </div>
            )}

            {step === "newPassword" && (
              <form onSubmit={handleNewPassword} className="space-y-4">
                {!initialToken && (
                  <div>
                    <label className="mb-1.5 block text-sm font-medium" htmlFor="recuperar-token">
                      Token recebido por e-mail
                    </label>
                    <input
                      id="recuperar-token"
                      type="text"
                      className="w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 font-mono text-xs text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Cole o token de 64 caracteres do link"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-sm font-medium" htmlFor="nova-senha">
                    Nova senha
                  </label>
                  <input
                    id="nova-senha"
                    type="password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="Mínimo 12 caracteres"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={12}
                    maxLength={128}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium" htmlFor="confirmar-nova-senha">
                    Confirmar nova senha
                  </label>
                  <input
                    id="confirmar-nova-senha"
                    type="password"
                    autoComplete="new-password"
                    className={`w-full rounded-lg border px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 ${
                      confirmPassword && confirmPassword !== newPassword
                        ? "border-destructive/60 bg-destructive/5 focus:ring-destructive"
                        : confirmPassword && confirmPassword === newPassword
                        ? "border-emerald-500/50 bg-emerald-500/5 focus:ring-emerald-500"
                        : "border-border bg-secondary/40 focus:ring-primary"
                    }`}
                    placeholder="Repita a nova senha"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  {confirmPassword && confirmPassword !== newPassword && (
                    <p className="mt-1.5 text-xs text-destructive">As senhas não coincidem.</p>
                  )}
                </div>

                {error && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Salvando..." : "Redefinir senha"}
                </Button>
              </form>
            )}

            {step === "done" && (
              <div className="space-y-4 text-center">
                <p className="text-sm text-emerald-400">
                  Sua senha foi atualizada e todas as sessões anteriores foram encerradas por segurança.
                </p>
                <Button type="button" className="w-full" onClick={() => navigate("/login")}>
                  Ir para o login
                </Button>
              </div>
            )}

            <p className="mt-6 text-center text-sm text-muted-foreground">
              Lembrou a senha?{" "}
              <Link to="/login" className="font-medium text-primary hover:underline">
                Voltar ao login
              </Link>
            </p>
          </Card>
        </section>
      </main>

      <footer className="border-t border-border/30 bg-secondary/20 py-8 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <p>© {new Date().getFullYear()} TRANSPARÊNCIABR — O PODER DO CONTROLE SOCIAL.</p>
        </div>
      </footer>
    </div>
  );
}
