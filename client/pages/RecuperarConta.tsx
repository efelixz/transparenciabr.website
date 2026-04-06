import React, { useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";

type Step = "email" | "sent" | "newPassword";

export default function RecuperarConta() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email) {
      setError("Informe um e-mail válido.");
      return;
    }
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStep("sent");
    }, 1400);
  };

  const handleNewPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      alert("Senha redefinida com sucesso! Faça login com a nova senha.");
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center pt-24 md:pt-28 pb-12">
        <section className="w-full max-w-md px-4 md:px-0">
          <Card className="border border-border p-8 shadow-xl md:p-10">
            {/* Icon */}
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
                  : "Crie uma nova senha"}
              </p>
            </div>

            {/* Steps indicator */}
            <div className="mb-8 flex items-center gap-2">
              {(["email", "sent", "newPassword"] as Step[]).map((s, i, arr) => (
                <React.Fragment key={s}>
                  <div
                    className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all ${
                      step === s
                        ? "bg-primary text-primary-foreground"
                        : arr.indexOf(step) > i
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {arr.indexOf(step) > i ? (
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </div>
                  {i < arr.length - 1 && (
                    <div
                      className={`h-px flex-1 transition-all ${
                        arr.indexOf(step) > i ? "bg-emerald-500/40" : "bg-border/40"
                      }`}
                    />
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Step 1: Enter email */}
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
                    Enviaremos um link de redefinição para este endereço.
                  </p>
                </div>

                {error && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                      Enviando...
                    </span>
                  ) : (
                    "Enviar link de recuperação"
                  )}
                </Button>
              </form>
            )}

            {/* Step 2: Email sent */}
            {step === "sent" && (
              <div className="space-y-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10">
                  <svg className="h-8 w-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>

                <div>
                  <p className="font-semibold text-foreground">E-mail enviado!</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Enviamos um link de redefinição para{" "}
                    <strong className="text-foreground">{email}</strong>.
                    <br />O link expira em <strong>30 minutos</strong>.
                  </p>
                </div>

                <div className="rounded-lg border border-border/50 bg-secondary/20 p-4 text-left text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">Não recebeu?</p>
                  <ul className="mt-2 list-inside list-disc space-y-1">
                    <li>Verifique sua pasta de spam</li>
                    <li>Confira se o e-mail está correto</li>
                    <li>
                      <button
                        onClick={() => setStep("email")}
                        className="text-primary hover:underline"
                      >
                        Tentar com outro e-mail
                      </button>
                    </li>
                  </ul>
                </div>

                {/* Demo: allow simulating the token link */}
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setStep("newPassword")}
                >
                  Simular clique no link do e-mail →
                </Button>
              </div>
            )}

            {/* Step 3: New password */}
            {step === "newPassword" && (
              <form onSubmit={handleNewPassword} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium" htmlFor="nova-senha">
                    Nova senha
                  </label>
                  <input
                    id="nova-senha"
                    type="password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="Mínimo 8 caracteres"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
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
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                      Salvando...
                    </span>
                  ) : (
                    "Redefinir senha"
                  )}
                </Button>
              </form>
            )}

            {/* Back to login */}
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
