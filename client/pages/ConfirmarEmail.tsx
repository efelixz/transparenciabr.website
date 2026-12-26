import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";

/**
 * Confirmação de e-mail (segurança rodada 2): consome o token de uso
 * único do link enviado por e-mail (POST /api/auth/verify-email) e
 * oferece reenvio neutro (POST /api/auth/resend-verification) — a
 * resposta do servidor é exibida como veio, sem afirmar que um e-mail
 * foi enviado (o servidor responde igual exista ou não a conta, e sem
 * SMTP configurado ele recusa com 503 honesto). Rota noindex via
 * ROTAS_NAO_INDEXAVEIS em shared/seo.ts.
 */
type Estado = "carregando" | "sucesso" | "erro" | "sem-token";

const inputCls =
  "min-h-11 w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary";

export default function ConfirmarEmail() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get("token") || "").trim().toLowerCase();
  const [estado, setEstado] = useState<Estado>(token ? "carregando" : "sem-token");
  const [mensagem, setMensagem] = useState("");
  const [email, setEmail] = useState("");
  const [reenviando, setReenviando] = useState(false);
  const [reenvioMensagem, setReenvioMensagem] = useState("");
  const [reenvioErro, setReenvioErro] = useState("");
  const tentouRef = useRef(false);

  useEffect(() => {
    if (!token || tentouRef.current) return;
    // Token é de uso único: uma só tentativa, mesmo com remontagem.
    tentouRef.current = true;
    // Tira o token da barra de endereço/histórico depois de lê-lo.
    try {
      window.history.replaceState(null, "", "/confirmar-email");
    } catch {
      /* ambiente sem history: segue sem limpar */
    }
    if (!/^[a-f0-9]{64}$/.test(token)) {
      setEstado("erro");
      setMensagem("Link de confirmação inválido ou expirado.");
      return;
    }
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          setEstado("sucesso");
          setMensagem(data.message || "E-mail confirmado. Faça login para continuar.");
        } else {
          setEstado("erro");
          setMensagem(data.error || "Link de confirmação inválido ou expirado.");
        }
      })
      .catch(() => {
        setEstado("erro");
        setMensagem("Erro de conexão ao confirmar o e-mail. Tente novamente pelo link ou peça um novo abaixo.");
      });
  }, [token]);

  const handleReenvio = async (e: React.FormEvent) => {
    e.preventDefault();
    setReenvioMensagem("");
    setReenvioErro("");
    if (!email.trim()) {
      setReenvioErro("Informe um e-mail válido.");
      return;
    }
    setReenviando(true);
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        // Inclui o 503 de SMTP não configurado: honesto, sem prometer envio.
        setReenvioErro(data.error || "Não foi possível pedir um novo link agora.");
        return;
      }
      setReenvioMensagem(
        data.message ||
          "Se o e-mail estiver cadastrado e ainda não confirmado, enviaremos um novo link de confirmação.",
      );
    } catch {
      setReenvioErro("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setReenviando(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="flex min-h-[calc(100vh-4rem)] items-center justify-center pb-12 pt-24 md:pt-28">
        <section className="w-full max-w-md px-4 md:px-0">
          <Card className="border border-border p-5 shadow-xl sm:p-8 md:p-10">
            <div className="mb-8 text-center">
              <h1 className="text-3xl font-bold md:text-4xl">Confirmar e-mail</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Confirmação da conta pelo link enviado ao seu e-mail
              </p>
            </div>

            {estado === "carregando" && (
              <p role="status" aria-busy="true" className="text-center text-sm text-muted-foreground">
                Confirmando seu e-mail…
              </p>
            )}

            {estado === "sucesso" && (
              <div className="space-y-4 text-center">
                <p role="status" className="text-sm text-emerald-400">{mensagem}</p>
                <Link to="/login" className="inline-block w-full">
                  <Button className="w-full">Ir para o login</Button>
                </Link>
              </div>
            )}

            {(estado === "erro" || estado === "sem-token") && (
              <div className="space-y-6">
                <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                  {estado === "sem-token"
                    ? "Este link não traz o código de confirmação. Abra o link completo do e-mail ou peça um novo abaixo."
                    : mensagem}
                </div>
                <p className="text-sm text-muted-foreground">
                  O link vale por 24 horas e só pode ser usado uma vez. Se ele
                  expirou ou já foi usado, peça um novo:
                </p>
                <form onSubmit={handleReenvio} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium" htmlFor="confirmar-email-reenvio">
                      E-mail da conta
                    </label>
                    <input
                      id="confirmar-email-reenvio"
                      type="email"
                      autoComplete="email"
                      className={inputCls}
                      placeholder="seu@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  {reenvioErro && (
                    <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                      {reenvioErro}
                    </div>
                  )}
                  {reenvioMensagem && (
                    <p role="status" className="rounded-lg border border-border/60 bg-secondary/20 px-4 py-2.5 text-sm text-muted-foreground">
                      {reenvioMensagem}
                    </p>
                  )}
                  <Button type="submit" className="w-full" disabled={reenviando}>
                    {reenviando ? "Pedindo novo link…" : "Pedir novo link de confirmação"}
                  </Button>
                </form>
                <p className="text-center text-sm text-muted-foreground">
                  Já confirmou?{" "}
                  <Link to="/login" className="font-medium text-primary hover:underline">Entrar</Link>
                </p>
              </div>
            )}
          </Card>
        </section>
      </main>
    </div>
  );
}
