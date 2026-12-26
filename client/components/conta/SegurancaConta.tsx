import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Segurança da conta no Perfil (rodada 2): status/reenvio da confirmação
 * de e-mail, 2FA TOTP (setup só para admin; segredo e códigos de
 * recuperação vivem só em memória e aparecem uma vez — nunca em
 * localStorage/sessionStorage) e exclusão LGPD com senha + EXCLUIR
 * (+ código quando o 2FA está ativo). Contratos: server/routes/auth.ts.
 */

/** 6 dígitos = código do autenticador; qualquer outra coisa = recuperação. */
export function corpoSegundoFator(codigo: string): { totp_code: string } | { recovery_code: string } | Record<string, never> {
  const limpo = codigo.replace(/\s+/g, "");
  if (!limpo) return {};
  return /^\d{6}$/.test(limpo) ? { totp_code: limpo } : { recovery_code: codigo.trim() };
}

async function chamar(url: string, init: RequestInit) {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

export default function SegurancaConta({
  email,
  role,
  emailVerified,
  totpEnabled,
}: {
  email: string;
  role: string;
  emailVerified: boolean;
  totpEnabled: boolean;
}) {
  const navigate = useNavigate();
  const isAdmin = role === "admin";

  // --- confirmação de e-mail
  const [reenvio, setReenvio] = useState("");
  const [reenvioErro, setReenvioErro] = useState("");
  const [reenviando, setReenviando] = useState(false);

  // --- 2FA
  const [doisFatoresAtivo, setDoisFatoresAtivo] = useState(totpEnabled);
  const [recuperacaoRestantes, setRecuperacaoRestantes] = useState<number | null>(null);
  const [cifragemConfigurada, setCifragemConfigurada] = useState<boolean | null>(null);
  const [senha2fa, setSenha2fa] = useState("");
  const [segredo, setSegredo] = useState("");
  const [otpAuthUri, setOtpAuthUri] = useState("");
  const [codigoConfirmacao, setCodigoConfirmacao] = useState("");
  const [codigosRecuperacao, setCodigosRecuperacao] = useState<string[]>([]);
  const [codigoDesativar, setCodigoDesativar] = useState("");
  const [erro2fa, setErro2fa] = useState("");
  const [aviso2fa, setAviso2fa] = useState("");
  const [ocupado2fa, setOcupado2fa] = useState(false);

  // --- exclusão LGPD
  const [senhaExclusao, setSenhaExclusao] = useState("");
  const [confirmacaoExclusao, setConfirmacaoExclusao] = useState("");
  const [codigoExclusao, setCodigoExclusao] = useState("");
  const [erroExclusao, setErroExclusao] = useState("");
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    setDoisFatoresAtivo(totpEnabled);
  }, [totpEnabled]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    chamar("/api/auth/2fa/status", { method: "GET" })
      .then(({ response, data }) => {
        if (!active || !response.ok) return;
        setDoisFatoresAtivo(Boolean(data.enabled));
        setRecuperacaoRestantes(
          typeof data.recovery_codes_remaining === "number" ? data.recovery_codes_remaining : null,
        );
        setCifragemConfigurada(Boolean(data.encryption_configured));
      })
      .catch(() => {
        /* status indisponível: a seção mostra o estado vindo do /me */
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const pedirNovoLink = async () => {
    setReenvio("");
    setReenvioErro("");
    setReenviando(true);
    try {
      const { response, data } = await chamar("/api/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      if (!response.ok) {
        setReenvioErro(data.error || "Não foi possível pedir um novo link agora.");
        return;
      }
      setReenvio(
        data.message ||
          "Se o e-mail estiver cadastrado e ainda não confirmado, enviaremos um novo link de confirmação.",
      );
    } catch {
      setReenvioErro("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setReenviando(false);
    }
  };

  const iniciarSetup = async () => {
    setErro2fa("");
    setAviso2fa("");
    setOcupado2fa(true);
    try {
      const { response, data } = await chamar("/api/auth/2fa/setup", {
        method: "POST",
        body: JSON.stringify({ password: senha2fa }),
      });
      if (!response.ok) {
        setErro2fa(data.error || "Não foi possível iniciar a configuração do segundo fator.");
        return;
      }
      // Só em memória, uma vez: sem confirmação em 10 min, nada muda no login.
      setSegredo(String(data.secret || ""));
      setOtpAuthUri(String(data.otpauth_uri || ""));
      setAviso2fa(data.message || "");
    } catch {
      setErro2fa("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setOcupado2fa(false);
    }
  };

  const confirmarSetup = async () => {
    setErro2fa("");
    setOcupado2fa(true);
    try {
      const { response, data } = await chamar("/api/auth/2fa/confirm", {
        method: "POST",
        body: JSON.stringify({ password: senha2fa, code: codigoConfirmacao.replace(/\s+/g, "") }),
      });
      if (!response.ok) {
        setErro2fa(data.error || "Código inválido. Confira o app autenticador e tente de novo.");
        return;
      }
      setSegredo("");
      setOtpAuthUri("");
      setCodigoConfirmacao("");
      setSenha2fa("");
      setDoisFatoresAtivo(true);
      setCodigosRecuperacao(Array.isArray(data.recovery_codes) ? data.recovery_codes : []);
      setRecuperacaoRestantes(Array.isArray(data.recovery_codes) ? data.recovery_codes.length : null);
      setAviso2fa(data.message || "Segundo fator ativado.");
    } catch {
      setErro2fa("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setOcupado2fa(false);
    }
  };

  const desativar = async () => {
    setErro2fa("");
    setAviso2fa("");
    setOcupado2fa(true);
    try {
      const { response, data } = await chamar("/api/auth/2fa/disable", {
        method: "POST",
        body: JSON.stringify({ password: senha2fa, ...corpoSegundoFator(codigoDesativar) }),
      });
      if (!response.ok) {
        setErro2fa(data.error || "Não foi possível desativar o segundo fator.");
        return;
      }
      setDoisFatoresAtivo(false);
      setRecuperacaoRestantes(0);
      setSenha2fa("");
      setCodigoDesativar("");
      setCodigosRecuperacao([]);
      setAviso2fa(data.message || "Segundo fator desativado.");
    } catch {
      setErro2fa("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setOcupado2fa(false);
    }
  };

  const podeExcluir =
    senhaExclusao.length >= 12 &&
    confirmacaoExclusao === "EXCLUIR" &&
    (!doisFatoresAtivo || codigoExclusao.trim().length >= 6) &&
    !excluindo;

  const excluirConta = async () => {
    setErroExclusao("");
    setExcluindo(true);
    try {
      const { response, data } = await chamar("/api/auth/account", {
        method: "DELETE",
        body: JSON.stringify({
          password: senhaExclusao,
          confirm: "EXCLUIR",
          ...corpoSegundoFator(codigoExclusao),
        }),
      });
      if (!response.ok) {
        setErroExclusao(data.error || "Não foi possível excluir a conta.");
        return;
      }
      localStorage.removeItem("authUser");
      navigate("/login");
    } catch {
      setErroExclusao("Erro de conexão ao servidor. Tente novamente.");
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <>
      <Card className="mt-6 p-6">
        <h2 className="text-xl font-semibold">Segurança da conta</h2>

        <div className="mt-4 space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">E-mail: </span>
            {emailVerified ? "confirmado" : "ainda não confirmado"}
          </p>
          {!emailVerified && (
            <>
              <p className="text-muted-foreground">
                Se o envio de e-mail estiver ativo no servidor, você pode pedir
                um novo link de confirmação (vale por 24 horas, uso único).
              </p>
              <Button type="button" variant="outline" onClick={pedirNovoLink} disabled={reenviando || !email}>
                {reenviando ? "Pedindo novo link…" : "Pedir novo link de confirmação"}
              </Button>
              {reenvio && <p role="status" className="text-muted-foreground">{reenvio}</p>}
              {reenvioErro && <p role="alert" className="text-destructive">{reenvioErro}</p>}
            </>
          )}
        </div>

        {isAdmin && (
          <div className="mt-6 space-y-4 border-t border-border pt-6">
            <h3 className="font-semibold">Verificação em duas etapas (admin)</h3>
            <p className="text-sm text-muted-foreground">
              {doisFatoresAtivo
                ? `Ativa: o login pede o código do app autenticador${recuperacaoRestantes !== null ? `; restam ${recuperacaoRestantes} código(s) de recuperação` : ""}.`
                : "Desativada. Ao ativar, o login passa a pedir também o código de um app autenticador (Google Authenticator, Authy etc.)."}
            </p>
            {cifragemConfigurada === false && !doisFatoresAtivo && (
              <p role="alert" className="text-sm text-destructive">
                O servidor ainda não tem a chave de cifragem do segundo fator
                configurada (TOTP_ENCRYPTION_KEY); a ativação só funciona
                depois que o administrador do servidor a definir.
              </p>
            )}

            {codigosRecuperacao.length > 0 && (
              <div className="space-y-3 rounded-lg border border-border bg-secondary/20 p-4">
                <p className="text-sm font-medium">
                  Códigos de recuperação — guarde fora do servidor. Eles só
                  aparecem agora e cada um vale uma única vez.
                </p>
                <ul className="grid grid-cols-1 gap-2 font-mono text-sm sm:grid-cols-2" aria-label="Códigos de recuperação">
                  {codigosRecuperacao.map((codigo) => (
                    <li key={codigo} className="break-all">{codigo}</li>
                  ))}
                </ul>
                <Button type="button" variant="outline" onClick={() => setCodigosRecuperacao([])}>
                  Já guardei os códigos
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="seguranca-senha-2fa">Senha atual</Label>
                <Input
                  id="seguranca-senha-2fa"
                  type="password"
                  autoComplete="current-password"
                  value={senha2fa}
                  onChange={(e) => setSenha2fa(e.target.value)}
                />
              </div>

              {!doisFatoresAtivo && !segredo && (
                <div className="flex items-end">
                  <Button type="button" onClick={iniciarSetup} disabled={ocupado2fa || senha2fa.length < 12}>
                    {ocupado2fa ? "Gerando…" : "Ativar verificação em duas etapas"}
                  </Button>
                </div>
              )}

              {doisFatoresAtivo && (
                <>
                  <div>
                    <Label htmlFor="seguranca-codigo-desativar">Código do autenticador ou de recuperação</Label>
                    <Input
                      id="seguranca-codigo-desativar"
                      type="text"
                      autoComplete="one-time-code"
                      inputMode="text"
                      value={codigoDesativar}
                      onChange={(e) => setCodigoDesativar(e.target.value)}
                      placeholder="000000 ou XXXX-XXXX-XXXX"
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={desativar}
                      disabled={ocupado2fa || senha2fa.length < 12 || codigoDesativar.trim().length < 6}
                    >
                      {ocupado2fa ? "Desativando…" : "Desativar verificação em duas etapas"}
                    </Button>
                  </div>
                </>
              )}
            </div>

            {segredo && !doisFatoresAtivo && (
              <div className="space-y-3 rounded-lg border border-border bg-secondary/20 p-4">
                <p className="text-sm">
                  Adicione esta chave no app autenticador (ela só aparece agora
                  e expira em 10 minutos sem confirmação):
                </p>
                <p className="break-all font-mono text-sm" aria-label="Chave secreta do autenticador">{segredo}</p>
                {otpAuthUri && (
                  <p className="break-all font-mono text-xs text-muted-foreground" aria-label="Endereço otpauth para o autenticador">
                    {otpAuthUri}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <Label htmlFor="seguranca-codigo-confirmacao">Código de 6 dígitos do autenticador</Label>
                    <Input
                      id="seguranca-codigo-confirmacao"
                      type="text"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      value={codigoConfirmacao}
                      onChange={(e) => setCodigoConfirmacao(e.target.value)}
                      placeholder="000000"
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      type="button"
                      onClick={confirmarSetup}
                      disabled={ocupado2fa || !/^\d{6}$/.test(codigoConfirmacao.replace(/\s+/g, ""))}
                    >
                      {ocupado2fa ? "Confirmando…" : "Confirmar e ativar"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {aviso2fa && <p role="status" className="text-sm text-muted-foreground">{aviso2fa}</p>}
            {erro2fa && <p role="alert" className="text-sm text-destructive">{erro2fa}</p>}
          </div>
        )}
      </Card>

      <Card className="mt-6 border-destructive/40 p-6">
        <h2 className="text-xl font-semibold">Excluir conta</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Exclusão definitiva e <strong>irreversível</strong>: apaga a conta e
          os dados pessoais ligados a ela (sessões, comentários, reações,
          progresso e alertas) e encerra o acesso. Não há como desfazer nem
          recuperar depois.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="excluir-senha">Senha atual</Label>
            <Input
              id="excluir-senha"
              type="password"
              autoComplete="current-password"
              value={senhaExclusao}
              onChange={(e) => setSenhaExclusao(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="excluir-confirmacao">Digite EXCLUIR para confirmar</Label>
            <Input
              id="excluir-confirmacao"
              type="text"
              autoComplete="off"
              value={confirmacaoExclusao}
              onChange={(e) => setConfirmacaoExclusao(e.target.value)}
              placeholder="EXCLUIR"
            />
          </div>
          {doisFatoresAtivo && (
            <div>
              <Label htmlFor="excluir-codigo">Código do autenticador ou de recuperação</Label>
              <Input
                id="excluir-codigo"
                type="text"
                autoComplete="one-time-code"
                value={codigoExclusao}
                onChange={(e) => setCodigoExclusao(e.target.value)}
                placeholder="000000 ou XXXX-XXXX-XXXX"
              />
            </div>
          )}
        </div>
        {erroExclusao && <p role="alert" className="mt-3 text-sm text-destructive">{erroExclusao}</p>}
        <div className="mt-4">
          <Button type="button" variant="destructive" onClick={excluirConta} disabled={!podeExcluir}>
            {excluindo ? "Excluindo…" : "Excluir minha conta definitivamente"}
          </Button>
        </div>
      </Card>
    </>
  );
}
