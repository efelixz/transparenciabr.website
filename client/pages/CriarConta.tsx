import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";

// ─── Lista completa de estados ────────────────────────────────────────────────
const ESTADOS_BR = [
  { sigla: "AC", nome: "Acre" },
  { sigla: "AL", nome: "Alagoas" },
  { sigla: "AM", nome: "Amazonas" },
  { sigla: "AP", nome: "Amapá" },
  { sigla: "BA", nome: "Bahia" },
  { sigla: "CE", nome: "Ceará" },
  { sigla: "DF", nome: "Distrito Federal" },
  { sigla: "ES", nome: "Espírito Santo" },
  { sigla: "GO", nome: "Goiás" },
  { sigla: "MA", nome: "Maranhão" },
  { sigla: "MG", nome: "Minas Gerais" },
  { sigla: "MS", nome: "Mato Grosso do Sul" },
  { sigla: "MT", nome: "Mato Grosso" },
  { sigla: "PA", nome: "Pará" },
  { sigla: "PB", nome: "Paraíba" },
  { sigla: "PE", nome: "Pernambuco" },
  { sigla: "PI", nome: "Piauí" },
  { sigla: "PR", nome: "Paraná" },
  { sigla: "RJ", nome: "Rio de Janeiro" },
  { sigla: "RN", nome: "Rio Grande do Norte" },
  { sigla: "RO", nome: "Rondônia" },
  { sigla: "RR", nome: "Roraima" },
  { sigla: "RS", nome: "Rio Grande do Sul" },
  { sigla: "SC", nome: "Santa Catarina" },
  { sigla: "SE", nome: "Sergipe" },
  { sigla: "SP", nome: "São Paulo" },
  { sigla: "TO", nome: "Tocantins" },
];

// ─── Validação de CPF (algoritmo Receita Federal) ────────────────────────────
function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function validateCpf(cpf: string): boolean {
  const digits = cpf.replace(/\D/g, "");
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(digits[i]) * (10 - i);
  let rem = (sum * 10) % 11;
  if (rem === 10 || rem === 11) rem = 0;
  if (rem !== parseInt(digits[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(digits[i]) * (11 - i);
  rem = (sum * 10) % 11;
  if (rem === 10 || rem === 11) rem = 0;
  return rem === parseInt(digits[10]);
}

// ─── Indicador de força da senha ─────────────────────────────────────────────
function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const checks = [
    { label: "8+ caracteres", ok: password.length >= 12 },
    { label: "Maiúscula", ok: /[A-Z]/.test(password) },
    { label: "Minúscula", ok: /[a-z]/.test(password) },
    { label: "Número", ok: /\d/.test(password) },
  ];
  const score = checks.filter((c) => c.ok).length;
  const barColor = ["bg-destructive", "bg-orange-500", "bg-yellow-500", "bg-emerald-500", "bg-emerald-500"][score];
  const label = ["", "Fraca", "Razoável", "Boa", "Forte"][score];
  return (
    <div className="mt-2 space-y-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-all ${i < score ? barColor : "bg-border/50"}`} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {checks.map((c) => (
          <span key={c.label} className={c.ok ? "text-emerald-400" : "text-muted-foreground/60"}>
            {c.ok ? "✓" : "○"} {c.label}
          </span>
        ))}
        {score > 0 && <span className={`ml-auto font-semibold ${barColor.replace("bg-", "text-")}`}>{label}</span>}
      </div>
    </div>
  );
}

function Field({ label, htmlFor, children, hint }: { label: React.ReactNode; htmlFor: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted-foreground/70">{hint}</p>}
    </div>
  );
}

const inputCls = "min-h-11 w-full rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-foreground placeholder-muted-foreground transition focus:outline-none focus:ring-2 focus:ring-primary";
const selectCls = "min-h-11 w-full rounded-lg border border-border bg-card px-4 py-2.5 text-foreground appearance-none transition focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50";

export default function CriarConta() {
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [cpfError, setCpfError] = useState("");
  const [email, setEmail] = useState("");
  const [dataNasc, setDataNasc] = useState("");
  const [uf, setUf] = useState("");
  const [cidade, setCidade] = useState("");
  const [cidades, setCidades] = useState<string[]>([]);
  const [loadingCidades, setLoadingCidades] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termos, setTermos] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Cadastro neutro (202): a mensagem é a do servidor, igual para e-mail
  // novo ou já cadastrado; nada aqui afirma conta criada/e-mail enviado.
  const [successMessage, setSuccessMessage] = useState("");

  // Busca cidades do IBGE quando UF muda
  useEffect(() => {
    if (!uf) { setCidades([]); setCidade(""); return; }
    setLoadingCidades(true);
    setCidade("");
    fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`)
      .then((r) => r.ok ? r.json() : [])
      .then((data: Array<{ nome: string }>) => {
        setCidades(data.map((m) => m.nome));
      })
      .catch(() => setCidades([]))
      .finally(() => setLoadingCidades(false));
  }, [uf]);

  const handleCpfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCpf(e.target.value);
    setCpf(formatted);
    if (formatted.replace(/\D/g, "").length === 11)
      setCpfError(validateCpf(formatted) ? "" : "CPF inválido. Verifique os dígitos informados.");
    else setCpfError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!nome.trim()) { setError("O nome completo é obrigatório."); return; }
    if (!validateCpf(cpf)) { setError("CPF inválido. Corrija o campo CPF antes de continuar."); return; }
    if (!email.trim()) { setError("O e-mail é obrigatório."); return; }
    if (!dataNasc) { setError("A data de nascimento é obrigatória."); return; }
    if (!uf) { setError("Selecione o seu estado (UF)."); return; }
    if (!cidade) { setError("Selecione a sua cidade."); return; }
    if (password.length < 12) { setError("A senha deve ter no mínimo 12 caracteres."); return; }
    if (password !== confirmPassword) { setError("As senhas não coincidem."); return; }
    if (!termos) { setError("Você precisa aceitar os Termos de Uso para criar uma conta."); return; }
    
    setLoading(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          full_name: nome,
          cpf: cpf.replace(/\D/g, ""), // Limpa a formatação ao enviar
          birth_date: dataNasc,
          city: cidade,
          state: uf
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Erro ao registrar conta");
      }

      // Sem login automático e sem guardar usuário: o servidor responde
      // 202 neutro exista ou não a conta (anti-enumeração).
      setSuccessMessage(
        data.message ||
          "Se os dados estiverem corretos, enviaremos um e-mail para confirmar a conta. Se já tiver conta, faça login ou recupere a senha.",
      );
    } catch (err: any) {
      setError(err.message || "Erro de conexão ao servidor");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="flex min-h-[calc(100vh-4rem)] items-center justify-center pb-12 pt-24 md:pt-28">
        <section className="w-full max-w-lg px-4 md:px-0">
          <Card className="border border-border p-5 shadow-xl sm:p-8 md:p-10">
            {/* Cabeçalho */}
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <svg className="h-7 w-7 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                </svg>
              </div>
              <h1 className="text-3xl font-bold md:text-4xl">Criar Conta</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Monitore políticos, votações e receba alertas personalizados
              </p>
            </div>

            {successMessage ? (
              <div className="py-6 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10">
                  <svg className="h-8 w-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-emerald-400">Solicitação registrada</h2>
                <p role="status" className="mt-2 text-sm text-muted-foreground">
                  {successMessage}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Por segurança, esta tela não confirma se o e-mail já tinha
                  conta. Se um link de confirmação chegar, ele vale por 24
                  horas; se não chegar, você pode pedir um novo em{" "}
                  <Link to="/confirmar-email" className="text-primary hover:underline">confirmar e-mail</Link>.
                </p>
                <Link to="/login" className="mt-6 inline-block w-full">
                  <Button variant="outline" className="w-full">Ir para o Login</Button>
                </Link>
              </div>
            ) : (
              <>
                {/* Login social */}
                <div className="space-y-3">
                  <button disabled type="button"
                    className="flex w-full items-center justify-center gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-sm font-medium transition hover:bg-secondary/70 active:scale-[0.99]">
                    <svg className="h-5 w-5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Continuar com Google (em breve)
                  </button>
                  <button disabled type="button"
                    className="flex w-full items-center justify-center gap-3 rounded-lg border border-[#1877F2]/40 bg-[#1877F2]/10 px-4 py-2.5 text-sm font-medium text-[#4ea8f8] transition hover:bg-[#1877F2]/20 active:scale-[0.99]">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="#1877F2">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                    </svg>
                    Continuar com Facebook (em breve)
                  </button>
                </div>

                <div className="relative my-6">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-border/60" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-card px-3 text-xs text-muted-foreground">ou cadastre-se com e-mail</span>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">

                  <Field htmlFor="criar-nome" label={<>Nome completo <span className="text-rose-400 ml-0.5">*</span></>}>
                    <input id="criar-nome" type="text" autoComplete="name" required
                      className={inputCls} placeholder="Seu nome completo"
                      value={nome} onChange={(e) => setNome(e.target.value)} />
                  </Field>

                  <Field htmlFor="criar-cpf"
                    label={<>CPF <span className="text-rose-400 ml-0.5">*</span> <span className="ml-1 text-xs font-normal text-muted-foreground">— evita fraudes e duplicidades</span></>}
                    hint="Usado apenas para garantir que cada pessoa tenha somente uma conta. Seus dados são protegidos pela LGPD."
                  >
                    <input id="criar-cpf" type="text" inputMode="numeric" autoComplete="off" required
                      className={`${inputCls} ${
                        cpfError ? "border-destructive/60 bg-destructive/5 focus:ring-destructive"
                          : cpf.replace(/\D/g, "").length === 11 && !cpfError ? "border-emerald-500/50 bg-emerald-500/5 focus:ring-emerald-500"
                          : ""
                      }`}
                      placeholder="000.000.000-00" value={cpf} onChange={handleCpfChange} />
                    {cpfError && <p className="mt-1 text-xs text-destructive">⚠ {cpfError}</p>}
                    {!cpfError && cpf.replace(/\D/g, "").length === 11 && (
                      <p className="mt-1 text-xs text-emerald-400">✓ CPF válido</p>
                    )}
                  </Field>

                  <Field htmlFor="criar-email" label={<>E-mail <span className="text-rose-400 ml-0.5">*</span></>}>
                    <input id="criar-email" type="email" autoComplete="email" required
                      className={inputCls} placeholder="seu@email.com"
                      value={email} onChange={(e) => setEmail(e.target.value)} />
                  </Field>

                  <Field htmlFor="criar-nascimento" label={<>Data de nascimento <span className="text-rose-400 ml-0.5">*</span></>}>
                    <input id="criar-nascimento" type="date" autoComplete="bday" required
                      className={inputCls}
                      max={new Date(new Date().setFullYear(new Date().getFullYear() - 16)).toISOString().split("T")[0]}
                      value={dataNasc} onChange={(e) => setDataNasc(e.target.value)} />
                  </Field>

                  {/* UF primeiro → cidades carregadas do IBGE */}
                  <Field htmlFor="criar-uf" label={<>Estado (UF) <span className="text-rose-400 ml-0.5">*</span></>}>
                    <select
                      id="criar-uf"
                      required
                      className={selectCls}
                      value={uf}
                      onChange={(e) => setUf(e.target.value)}
                    >
                      <option value="">Selecione o estado</option>
                      {ESTADOS_BR.map((s) => (
                        <option key={s.sigla} value={s.sigla}>{s.sigla} — {s.nome}</option>
                      ))}
                    </select>
                  </Field>

                  <Field htmlFor="criar-cidade" label={<>Cidade <span className="text-rose-400 ml-0.5">*</span></>}>
                    <select
                      id="criar-cidade"
                      required
                      disabled={!uf || loadingCidades}
                      className={selectCls}
                      value={cidade}
                      onChange={(e) => setCidade(e.target.value)}
                    >
                      <option value="">
                        {!uf ? "Selecione o estado primeiro" : loadingCidades ? "Carregando cidades…" : "Selecione a cidade"}
                      </option>
                      {cidades.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    {loadingCidades && (
                      <p className="mt-1 text-xs text-muted-foreground">Buscando municípios do IBGE…</p>
                    )}
                  </Field>

                  <Field htmlFor="criar-password" label={<>Senha <span className="text-rose-400 ml-0.5">*</span></>}>
                    <input id="criar-password" type="password" autoComplete="new-password" required
                      className={inputCls} placeholder="Crie uma senha segura"
                      value={password} onChange={(e) => setPassword(e.target.value)} />
                    <PasswordStrength password={password} />
                  </Field>

                  <Field htmlFor="criar-confirm-password" label={<>Confirmar senha <span className="text-rose-400 ml-0.5">*</span></>}>
                    <input id="criar-confirm-password" type="password" autoComplete="new-password" required
                      className={`${inputCls} ${
                        confirmPassword && confirmPassword !== password ? "border-destructive/60 bg-destructive/5 focus:ring-destructive"
                          : confirmPassword && confirmPassword === password ? "border-emerald-500/50 bg-emerald-500/5 focus:ring-emerald-500" : ""
                      }`}
                      placeholder="Repita a senha"
                      value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                    {confirmPassword && confirmPassword !== password && (
                      <p className="mt-1 text-xs text-destructive">As senhas não coincidem.</p>
                    )}
                  </Field>

                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/60 bg-secondary/20 p-3 transition hover:bg-secondary/40">
                    <input type="checkbox" id="criar-termos" checked={termos}
                      onChange={(e) => setTermos(e.target.checked)}
                      className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-border accent-primary" />
                    <span className="text-sm text-muted-foreground">
                      Li e concordo com os{" "}
                      <Link to="/termos" target="_blank" className="text-primary hover:underline">Termos de Uso</Link>
                      {" "}e a{" "}
                      <Link to="/privacidade" target="_blank" className="text-primary hover:underline">Política de Privacidade</Link>.
                      Declaro que sou o titular do CPF informado e tenho 16 anos ou mais.
                    </span>
                  </label>

                  {error && (
                    <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                      {error}
                    </div>
                  )}

                  <Button type="submit" className="mt-1 w-full" disabled={loading || Boolean(cpfError)}>
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Criando conta...
                      </span>
                    ) : "Criar conta"}
                  </Button>
                </form>

                <p className="mt-6 text-center text-sm text-muted-foreground">
                  Já tem conta?{" "}
                  <Link to="/login" className="font-medium text-primary hover:underline">Entrar</Link>
                </p>
              </>
            )}
          </Card>
        </section>
      </main>
    </div>
  );
}
