import React, { useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Segundo fator: o servidor não revela se a conta usa 2FA (401 é
  // genérico), então o campo é opcional/expansível — 6 dígitos vão como
  // totp_code, qualquer outro formato como recovery_code.
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState("");
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNeedsEmailConfirmation(false);

    try {
      const limpo = code.replace(/\s+/g, "");
      const segundoFator = !limpo
        ? {}
        : /^\d{6}$/.test(limpo)
          ? { totp_code: limpo }
          : { recovery_code: code.trim() };
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...segundoFator }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 403) setNeedsEmailConfirmation(true);
        // Falha genérica pode ser falta do código: revela o campo sem
        // afirmar que esta conta usa 2FA.
        if (response.status === 401) setShowCode(true);
        throw new Error(data.error || "E-mail ou senha incorretos.");
      }

      if (data.user) {
        localStorage.setItem("authUser", JSON.stringify(data.user));
      }

      // Em produção real, este redirecionamento seria com React Router useNavigate
      window.location.href = "/dashboard";
    } catch (err: any) {
      setError(err.message || "Erro de conexão ao servidor");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="flex min-h-[calc(100vh-4rem)] items-center justify-center pt-24 md:pt-28 pb-12">
        <section className="w-full max-w-md px-4 md:px-0">
          <Card className="border border-border p-5 shadow-xl sm:p-8 md:p-10">
            {/* Header */}
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <svg className="h-7 w-7 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <h1 className="text-3xl font-bold md:text-4xl">Entrar</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Acesse sua conta para acompanhar votações e políticos
              </p>
            </div>

            {/* Social Login */}
            <div className="space-y-3">
              <button
                disabled
                type="button"
                className="flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-secondary/70 active:scale-[0.99]"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Entrar com Google (em breve)
              </button>

              <button
                disabled
                type="button"
                className="flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-[#1877F2]/40 bg-[#1877F2]/10 px-4 py-2.5 text-sm font-medium text-[#4ea8f8] transition hover:bg-[#1877F2]/20 active:scale-[0.99]"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="#1877F2">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                </svg>
                Entrar com Facebook (em breve)
              </button>
            </div>

            {/* Divider */}
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border/60" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-card px-3 text-xs text-muted-foreground">ou acesse com e-mail</span>
              </div>
            </div>

            {/* Email/Password Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium" htmlFor="login-email">
                  E-mail
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  className="min-h-11 w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-medium" htmlFor="login-password">
                    Senha
                  </label>
                  <Link
                    to="/recuperar-conta"
                    className="inline-flex min-h-11 items-center text-xs text-primary hover:underline"
                  >
                    Esqueceu a senha?
                  </Link>
                </div>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  className="min-h-11 w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {!showCode ? (
                <button
                  type="button"
                  onClick={() => setShowCode(true)}
                  className="inline-flex min-h-11 items-center text-left text-xs text-primary hover:underline"
                >
                  Minha conta usa verificação em duas etapas
                </button>
              ) : (
                <div>
                  <label className="mb-1.5 block text-sm font-medium" htmlFor="login-codigo">
                    Código de verificação (se sua conta usa 2FA)
                  </label>
                  <input
                    id="login-codigo"
                    type="text"
                    autoComplete="one-time-code"
                    className="min-h-11 w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="000000 ou código de recuperação"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Código de 6 dígitos do app autenticador, ou um código de
                    recuperação (XXXX-XXXX-XXXX). Deixe vazio se sua conta não
                    usa verificação em duas etapas.
                  </p>
                </div>
              )}

              {error && (
                <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                  {error}
                  {needsEmailConfirmation && (
                    <>
                      {" "}
                      <Link to="/confirmar-email" className="font-medium underline">
                        Pedir novo link de confirmação
                      </Link>
                    </>
                  )}
                </div>
              )}

              <Button type="submit" className="mt-1 w-full" disabled={loading}>
                {loading ? (
                  <span className="flex items-center gap-2">
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Entrando...
                  </span>
                ) : (
                  "Entrar"
                )}
              </Button>
            </form>

            {/* Footer links */}
            <p className="mt-6 text-center text-sm text-muted-foreground">
              Não tem conta?{" "}
              <Link to="/criar-conta" className="font-medium text-primary hover:underline">
                Criar conta gratuita
              </Link>
            </p>
          </Card>
        </section>
      </main>
    </div>
  );
}
