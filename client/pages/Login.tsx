import React, { useState } from "react";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setTimeout(() => {
      setLoading(false);
      if (email === "admin@demo.com" && password === "123456") {
        // Simula login
        alert("Login realizado!");
      } else {
        setError("E-mail ou senha inválidos.");
      }
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28 flex items-center justify-center min-h-[60vh]">
        <section className="w-full max-w-md px-4 md:px-0">
          <Card className="p-8 md:p-10 shadow-lg border border-border">
            <h1 className="text-3xl md:text-4xl font-bold mb-2 text-center">Entrar</h1>
            <p className="text-muted-foreground mb-8 text-center">
              Acesse sua conta para acompanhar votações, políticos e personalizar alertas.
            </p>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium mb-1" htmlFor="email">E-mail</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  className="w-full bg-secondary border border-border rounded-lg px-4 py-2 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" htmlFor="password">Senha</label>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  className="w-full bg-secondary border border-border rounded-lg px-4 py-2 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
              </div>
              {error && <div className="text-destructive text-sm text-center">{error}</div>}
              <Button type="submit" className="w-full mt-2" disabled={loading}>
                {loading ? "Entrando..." : "Entrar"}
              </Button>
            </form>
            <div className="text-xs text-muted-foreground text-center mt-6">
              Esqueceu a senha? <a href="#" className="text-primary hover:underline">Recuperar acesso</a>
            </div>
          </Card>
        </section>
      </main>
      <footer className="border-t border-border/30 py-12 md:py-16 bg-secondary/20 mt-12 text-xs text-muted-foreground text-center">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <p>© 2024 TRANSPARÊNCIA BRASIL. O PODER DO CONTROLE SOCIAL.</p>
        </div>
      </footer>
    </div>
  );
}
