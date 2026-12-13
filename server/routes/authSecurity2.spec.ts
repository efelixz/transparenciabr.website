// @vitest-environment node
/**
 * Rodada 2 de segurança — conta: cadastro anti-enumeração, verificação
 * de e-mail (token hasheado, uso único), 2FA TOTP admin (desligado por
 * padrão, anti-replay, recuperação) e exclusão LGPD. Banco falso em
 * memória implementando só as consultas que as rotas fazem.
 */
import { createHash } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { totpCodeAt } from "../security/totp";

type User = Record<string, any>;
const db = vi.hoisted(() => ({
  users: [] as User[],
  sessions: [] as Array<{ token_hash: string; user_id: number }>,
  verificationTokens: [] as Array<Record<string, any>>,
  recoveryCodes: [] as Array<Record<string, any>>,
  deletedTables: [] as string[],
  nextId: 1,
}));

const sendVerification = vi.hoisted(() =>
  vi.fn(async (_params: { to: string; verifyUrl: string; expiresHours: number }) => ({
    status: "enviado" as const,
    detail: "ok",
  })),
);

vi.mock("../dispatch/channels", () => ({
  emailConfigured: () => true,
  sendEmailVerificationEmail: sendVerification,
  sendPasswordResetEmail: vi.fn(async () => ({ status: "enviado", detail: "ok" })),
}));

vi.mock("../security/loginAttempts", () => ({
  LOGIN_ACCOUNT_FAILURE_LIMIT: 25,
  LoginAttemptStoreUnavailableError: class extends Error {},
  readLoginFailure: vi.fn(async () => undefined),
  recordLoginFailure: vi.fn(async () => ({ count: 1, blockedUntil: 0 })),
  clearLoginFailures: vi.fn(async () => undefined),
  claimPasswordResetSlot: vi.fn(async () => true),
  claimEmailSlot: vi.fn(async () => true),
}));

function fakeQuery(sqlRaw: string, params: any[] = []): Promise<{ rows: any[]; rowCount: number }> {
  const sql = sqlRaw.replace(/\s+/g, " ").trim();
  const done = (rows: any[] = []) => Promise.resolve({ rows, rowCount: rows.length });

  if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)) return done();
  if (sql === "SELECT 1") return done([{ "?column?": 1 }]);
  if (sql.includes("to_regclass")) return done([{ outbox: null, assinaturas: null }]);

  if (sql.startsWith("INSERT INTO users")) {
    const [email, password_hash, full_name, cpf_hash, birth_date, city, state, role] = params;
    if (db.users.some((u) => u.email === email || (cpf_hash && u.cpf_hash === cpf_hash))) {
      return done([]);
    }
    const user: User = {
      id: db.nextId++, email, password_hash, full_name, cpf_hash, birth_date, city, state,
      role: role || "user", avatar_url: null, email_verified_at: null,
      totp_enabled_at: null, totp_secret_encrypted: null,
      totp_pending_secret_encrypted: null, totp_pending_expires_at: null,
      totp_last_counter: -1, settings_json: {},
    };
    db.users.push(user);
    return done([{ id: user.id, email: user.email }]);
  }
  if (sql.startsWith("DELETE FROM email_verification_tokens WHERE user_id = $1 AND")) {
    db.deletedTables.push("email_verification_tokens");
    db.verificationTokens = db.verificationTokens.filter(
      (t) => !(t.user_id === params[0] && t.token_hash !== params[1]),
    );
    return done();
  }
  if (sql.startsWith("DELETE FROM email_verification_tokens")) {
    db.deletedTables.push("email_verification_tokens");
    db.verificationTokens = db.verificationTokens.filter((t) => t.user_id !== params[0]);
    return done();
  }
  if (sql.startsWith("INSERT INTO email_verification_tokens")) {
    db.verificationTokens.push({
      token_hash: params[0], user_id: params[1],
      expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(), used_at: null,
    });
    return done();
  }
  if (sql.includes("FROM email_verification_tokens") && sql.includes("token_hash = $1")) {
    const token = db.verificationTokens.find(
      (t) => t.token_hash === params[0] && !t.used_at && Date.parse(t.expires_at) > Date.now(),
    );
    return done(token ? [{ user_id: token.user_id }] : []);
  }
  if (sql.startsWith("UPDATE email_verification_tokens SET used_at")) {
    const token = db.verificationTokens.find((t) => t.token_hash === params[0]);
    if (token) token.used_at = new Date().toISOString();
    return done();
  }
  if (sql.startsWith("UPDATE users SET role = 'admin'")) {
    const user = db.users.find((u) => u.id === params[0] && u.role !== "admin");
    if (!user) return done([]);
    user.role = "admin";
    return done([{ id: user.id }]);
  }
  if (sql.startsWith("UPDATE users SET email_verified_at")) {
    const user = db.users.find((u) => u.id === params[0]);
    if (user && !user.email_verified_at) user.email_verified_at = new Date().toISOString();
    return done();
  }
  if (sql.includes("FROM users WHERE lower(email) = $1 AND email_verified_at IS NULL")) {
    const user = db.users.find((u) => u.email === params[0] && !u.email_verified_at);
    return done(user ? [{ id: user.id, email: user.email }] : []);
  }
  if (sql.includes("FROM users WHERE lower(email) = $1")) {
    const user = db.users.find((u) => u.email === params[0]);
    return done(user ? [{ ...user }] : []);
  }
  if (sql.includes("count(*)::int AS total FROM users WHERE role = 'admin'")) {
    return done([{ total: db.users.filter((u) => u.role === "admin").length }]);
  }
  if (sql.includes("recovery_codes_remaining")) {
    const user = db.users.find((u) => u.id === params[0]);
    return done([{
      enabled: Boolean(user?.totp_enabled_at),
      recovery_codes_remaining: db.recoveryCodes.filter((c) => c.user_id === params[0] && !c.used_at).length,
    }]);
  }
  if (sql.includes("FROM user_sessions s JOIN users u")) {
    const session = db.sessions.find((s) => s.token_hash === params[0]);
    const user = session && db.users.find((u) => u.id === session.user_id);
    return done(user ? [{ id: user.id, role: user.role }] : []);
  }
  if (sql.startsWith("DELETE FROM user_sessions WHERE user_id = $1 AND (expires_at")) return done();
  if (sql.startsWith("INSERT INTO user_sessions")) {
    db.sessions.push({ token_hash: params[0], user_id: params[1] });
    return done();
  }
  if (sql.startsWith("DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <>")) {
    db.sessions = db.sessions.filter((s) => !(s.user_id === params[0] && s.token_hash !== params[1]));
    return done();
  }
  if (sql.startsWith("DELETE FROM user_sessions WHERE token_hash")) {
    db.sessions = db.sessions.filter((s) => s.token_hash !== params[0]);
    return done();
  }
  if (sql.startsWith("UPDATE users SET totp_pending_secret_encrypted")) {
    const user = db.users.find((u) => u.id === params[1]);
    if (user) {
      user.totp_pending_secret_encrypted = params[0];
      user.totp_pending_expires_at = new Date(Date.now() + 10 * 60_000).toISOString();
    }
    return done();
  }
  if (sql.startsWith("UPDATE users SET totp_secret_encrypted = totp_pending_secret_encrypted")) {
    const user = db.users.find((u) => u.id === params[1]);
    if (user) {
      user.totp_secret_encrypted = user.totp_pending_secret_encrypted;
      user.totp_pending_secret_encrypted = null;
      user.totp_pending_expires_at = null;
      user.totp_enabled_at = new Date().toISOString();
      user.totp_last_counter = params[0];
    }
    return done();
  }
  if (sql.startsWith("UPDATE users SET totp_secret_encrypted = NULL")) {
    const user = db.users.find((u) => u.id === params[0]);
    if (user) {
      user.totp_secret_encrypted = null;
      user.totp_pending_secret_encrypted = null;
      user.totp_pending_expires_at = null;
      user.totp_enabled_at = null;
      user.totp_last_counter = -1;
    }
    return done();
  }
  if (sql.startsWith("UPDATE users SET totp_last_counter")) {
    const user = db.users.find((u) => u.id === params[1]);
    if (user && user.totp_last_counter < params[0]) {
      user.totp_last_counter = params[0];
      return done([{ id: user.id }]);
    }
    return done([]);
  }
  if (sql.startsWith("DELETE FROM user_recovery_codes")) {
    db.deletedTables.push("user_recovery_codes");
    db.recoveryCodes = db.recoveryCodes.filter((c) => c.user_id !== params[0]);
    return done();
  }
  if (sql.startsWith("INSERT INTO user_recovery_codes")) {
    db.recoveryCodes.push({ user_id: params[0], code_hash: params[1], used_at: null });
    return done();
  }
  if (sql.startsWith("UPDATE user_recovery_codes SET used_at")) {
    const code = db.recoveryCodes.find(
      (c) => c.user_id === params[0] && c.code_hash === params[1] && !c.used_at,
    );
    if (!code) return done([]);
    code.used_at = new Date().toISOString();
    return done([{ id: 1 }]);
  }
  if (sql.startsWith("SELECT") && sql.includes("FROM users WHERE id = $1")) {
    const user = db.users.find((u) => u.id === params[0]);
    return done(user ? [{ ...user, has_cpf: Boolean(user.cpf_hash), email_verified: Boolean(user.email_verified_at), totp_enabled: Boolean(user.totp_enabled_at) }] : []);
  }
  const deleteMatch = sql.match(/^DELETE FROM (\w+)/);
  if (deleteMatch) {
    db.deletedTables.push(deleteMatch[1]);
    if (deleteMatch[1] === "users") db.users = db.users.filter((u) => u.id !== params[0]);
    if (deleteMatch[1] === "user_sessions") db.sessions = db.sessions.filter((s) => s.user_id !== params[0]);
    return done();
  }
  throw new Error(`Consulta não prevista no banco falso: ${sql}`);
}

vi.mock("../postgres/client", () => ({
  getPgPool: () => ({
    query: fakeQuery,
    connect: async () => ({ query: fakeQuery, release: () => undefined }),
  }),
}));

let server: Server;
let base: string;
const PASSWORD = "senha-muito-forte-123";

async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : null };
}
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  call(path, { method: "POST", body: JSON.stringify(body), headers });
function cookieOf(res: Response): string {
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(/transparencia_session=([a-f0-9]{64})/);
  if (!match) throw new Error(`sem cookie de sessão: ${setCookie}`);
  return `transparencia_session=${match[1]}`;
}

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.CORS_ORIGINS = "https://transparenciabr.example";
  process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
  const { authRoutes } = await import("./auth");
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("endereço inesperado");
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
});

describe("cadastro anti-enumeração + verificação de e-mail", () => {
  const payload = {
    email: "Pessoa@Exemplo.org",
    password: PASSWORD,
    full_name: "Pessoa Teste",
  };

  it("e-mail novo e já cadastrado: mesma resposta, sem cookie, sem sessão", async () => {
    const first = await post("/api/auth/register", payload);
    const second = await post("/api/auth/register", payload);
    expect(first.res.status).toBe(202);
    expect(second.res.status).toBe(202);
    expect(second.body).toEqual(first.body);
    expect(first.res.headers.get("set-cookie")).toBeNull();
    expect(second.res.headers.get("set-cookie")).toBeNull();
    expect(db.users).toHaveLength(1);
    expect(db.sessions).toHaveLength(0);
    // Só o cadastro novo gera token/e-mail; o repetido não vaza nada.
    expect(sendVerification).toHaveBeenCalledTimes(1);
    expect(db.verificationTokens).toHaveLength(1);
    // Token guardado só como hash.
    const verifyUrl = sendVerification.mock.calls[0][0].verifyUrl;
    const token = new URL(verifyUrl).searchParams.get("token")!;
    expect(db.verificationTokens[0].token_hash).toBe(
      createHash("sha256").update(token).digest("hex"),
    );
    expect(JSON.stringify(db.verificationTokens)).not.toContain(token);
  });

  it("reenvio neutro para existente e inexistente", async () => {
    const existing = await post("/api/auth/resend-verification", { email: "pessoa@exemplo.org" });
    const missing = await post("/api/auth/resend-verification", { email: "ninguem@exemplo.org" });
    expect(existing.res.status).toBe(202);
    expect(missing.res.status).toBe(202);
    expect(missing.body).toEqual(existing.body);
  });

  it("login barrado só com REQUIRE_EMAIL_VERIFICATION; token é de uso único", async () => {
    process.env.REQUIRE_EMAIL_VERIFICATION = "true";
    try {
      const blocked = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD });
      expect(blocked.res.status).toBe(403);

      const lastCall = sendVerification.mock.calls[sendVerification.mock.calls.length - 1][0];
      const token = new URL(lastCall.verifyUrl).searchParams.get("token")!;
      const wrong = await post("/api/auth/verify-email", { token: "0".repeat(64) });
      expect(wrong.res.status).toBe(400);
      const verified = await post("/api/auth/verify-email", { token });
      expect(verified.res.status).toBe(200);
      const reuse = await post("/api/auth/verify-email", { token });
      expect(reuse.res.status).toBe(400);

      const login = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD });
      expect(login.res.status).toBe(200);
      expect(login.body.user.email_verified).toBe(true);
      expect(login.body.user.totp_enabled).toBe(false);
      expect(login.body.user.password_hash).toBeUndefined();
      expect(login.body.user.totp_secret_encrypted).toBeUndefined();
    } finally {
      delete process.env.REQUIRE_EMAIL_VERIFICATION;
    }
  });
});

let adminSecret = "";
let adminRecoveryCodes: string[] = [];

describe("2FA TOTP admin", () => {
  let cookie: string;
  let secret: string;
  let recoveryCodes: string[];

  it("desligado por padrão; setup exige senha e não ativa sozinho", async () => {
    db.users[0].role = "admin";
    const login = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD });
    cookie = cookieOf(login.res);

    const status = await call("/api/auth/2fa/status", { headers: { cookie } });
    expect(status.body).toMatchObject({ enabled: false, encryption_configured: true });

    const wrongPassword = await post("/api/auth/2fa/setup", { password: "senha-errada-12345" }, { cookie });
    expect(wrongPassword.res.status).toBe(401);

    const setup = await post("/api/auth/2fa/setup", { password: PASSWORD }, { cookie });
    expect(setup.res.status).toBe(200);
    secret = setup.body.secret;
    adminSecret = secret;
    expect(setup.body.otpauth_uri).toContain("otpauth://totp/");
    // Segredo pendente guardado cifrado, nunca em claro.
    expect(db.users[0].totp_pending_secret_encrypted).not.toContain(secret);

    // Sem confirmação, login continua sem código.
    const loginNoCode = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD });
    expect(loginNoCode.res.status).toBe(200);
  });

  it("confirmação ativa, devolve recuperação uma vez e login passa a exigir código", async () => {
    const wrong = await post("/api/auth/2fa/confirm", { password: PASSWORD, code: "000000" }, { cookie });
    expect(wrong.res.status).toBe(401);

    const counter = Math.floor(Date.now() / 1000 / 30);
    const code = totpCodeAt(secret, counter);
    const confirm = await post("/api/auth/2fa/confirm", { password: PASSWORD, code }, { cookie });
    expect(confirm.res.status).toBe(200);
    recoveryCodes = confirm.body.recovery_codes;
    adminRecoveryCodes = recoveryCodes;
    expect(recoveryCodes).toHaveLength(8);
    // Recuperação guardada só como hash.
    expect(JSON.stringify(db.recoveryCodes)).not.toContain(recoveryCodes[0].replace(/-/g, ""));

    const noCode = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD });
    expect(noCode.res.status).toBe(401);
    // Replay do código usado na confirmação não entra.
    const replay = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD, totp_code: code });
    expect(replay.res.status).toBe(401);
    // Próximo passo da janela entra uma vez; repetir, não.
    const nextCode = totpCodeAt(secret, counter + 1);
    const ok = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD, totp_code: nextCode });
    expect(ok.res.status).toBe(200);
    expect(ok.body.user.totp_enabled).toBe(true);
    const replayNext = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD, totp_code: nextCode });
    expect(replayNext.res.status).toBe(401);
    // Código de recuperação entra uma vez só.
    const recovery = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD, recovery_code: recoveryCodes[0] });
    expect(recovery.res.status).toBe(200);
    const recoveryReuse = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD, recovery_code: recoveryCodes[0] });
    expect(recoveryReuse.res.status).toBe(401);
  });

  it("usuário comum não faz setup de 2FA", async () => {
    await post("/api/auth/register", { email: "comum@exemplo.org", password: PASSWORD, full_name: "Comum Teste" });
    const login = await post("/api/auth/login", { email: "comum@exemplo.org", password: PASSWORD });
    const commonCookie = cookieOf(login.res);
    const setup = await post("/api/auth/2fa/setup", { password: PASSWORD }, { cookie: commonCookie });
    expect(setup.res.status).toBe(403);
  });
});

describe("exclusão de conta LGPD", () => {
  const del = (body: unknown, cookie: string) =>
    call("/api/auth/account", { method: "DELETE", body: JSON.stringify(body), headers: { cookie } });

  it("único admin não se exclui; senha errada não exclui; exclusão apaga e revoga sessões", async () => {
    expect(adminSecret).not.toBe("");
    const login = await post("/api/auth/login", {
      email: "pessoa@exemplo.org", password: PASSWORD, recovery_code: adminRecoveryCodes[1],
    });
    expect(login.res.status).toBe(200);
    const cookie = cookieOf(login.res);
    const adminId = db.users.find((u) => u.email === "pessoa@exemplo.org")!.id;

    const wrongPassword = await del(
      { password: "senha-errada-12345", confirm: "EXCLUIR", recovery_code: adminRecoveryCodes[2] }, cookie,
    );
    expect(wrongPassword.res.status).toBe(401);
    expect(db.users.some((u) => u.id === adminId)).toBe(true);

    const soleAdmin = await del(
      { password: PASSWORD, confirm: "EXCLUIR", recovery_code: adminRecoveryCodes[2] }, cookie,
    );
    expect(soleAdmin.res.status).toBe(409);
    expect(db.users.some((u) => u.id === adminId)).toBe(true);

    // Com outro admin promovido, a exclusão prossegue.
    db.users.find((u) => u.email === "comum@exemplo.org")!.role = "admin";
    const deleted = await del(
      { password: PASSWORD, confirm: "EXCLUIR", recovery_code: adminRecoveryCodes[3] }, cookie,
    );
    expect(deleted.res.status).toBe(200);
    expect(db.users.some((u) => u.id === adminId)).toBe(false);
    expect(db.sessions.some((s) => s.user_id === adminId)).toBe(false);
    for (const table of [
      "user_sessions", "password_reset_tokens", "email_verification_tokens",
      "user_recovery_codes", "comments", "reactions",
      "scandal_learning_progress", "user_alerts", "alert_subscriptions", "users",
    ]) {
      expect(db.deletedTables).toContain(table);
    }
    const loginAfter = await post("/api/auth/login", { email: "pessoa@exemplo.org", password: PASSWORD });
    expect(loginAfter.res.status).toBe(401);
  });

  it("sem confirmação EXCLUIR não exclui; com, exclui usuário comum", async () => {
    const login = await post("/api/auth/login", { email: "comum@exemplo.org", password: PASSWORD });
    const cookie = cookieOf(login.res);
    const noConfirm = await del({ password: PASSWORD, confirm: "excluir" }, cookie);
    expect(noConfirm.res.status).toBe(400);
    // Virou o único admin no teste anterior: também não se exclui.
    const soleAdmin = await del({ password: PASSWORD, confirm: "EXCLUIR" }, cookie);
    expect(soleAdmin.res.status).toBe(409);
    db.users[0].role = "user";
    const deleted = await del({ password: PASSWORD, confirm: "EXCLUIR" }, cookie);
    expect(deleted.res.status).toBe(200);
    expect(db.users).toHaveLength(0);
  });
});

describe("bootstrap de admin via ADMIN_EMAILS", () => {
  it("cadastro com e-mail da lista nasce admin; fora da lista, user", async () => {
    process.env.ADMIN_EMAILS = " Dono@Exemplo.org , segundo@exemplo.org ";
    try {
      await post("/api/auth/register", {
        email: "dono@exemplo.org", password: PASSWORD, full_name: "Dono Teste",
      });
      await post("/api/auth/register", {
        email: "visitante@exemplo.org", password: PASSWORD, full_name: "Visitante Teste",
      });
      expect(db.users.find((u) => u.email === "dono@exemplo.org")!.role).toBe("admin");
      expect(db.users.find((u) => u.email === "visitante@exemplo.org")!.role).toBe("user");
    } finally {
      delete process.env.ADMIN_EMAILS;
    }
  });

  it("campo role=admin do cliente continua recusado", async () => {
    process.env.ADMIN_EMAILS = "esperto@exemplo.org";
    try {
      const res = await post("/api/auth/register", {
        email: "esperto@exemplo.org", password: PASSWORD,
        full_name: "Esperto Teste", role: "admin",
      });
      expect(res.res.status).toBe(400);
      expect(db.users.some((u) => u.email === "esperto@exemplo.org")).toBe(false);
    } finally {
      delete process.env.ADMIN_EMAILS;
    }
  });

  it("conta antiga é promovida no login; lista vazia não promove ninguém", async () => {
    await post("/api/auth/register", {
      email: "antiga@exemplo.org", password: PASSWORD, full_name: "Conta Antiga",
    });
    expect(db.users.find((u) => u.email === "antiga@exemplo.org")!.role).toBe("user");

    const semLista = await post("/api/auth/login", {
      email: "antiga@exemplo.org", password: PASSWORD,
    });
    expect(semLista.body.user.role).toBe("user");

    process.env.ADMIN_EMAILS = "antiga@exemplo.org";
    try {
      const login = await post("/api/auth/login", {
        email: "antiga@exemplo.org", password: PASSWORD,
      });
      expect(login.res.status).toBe(200);
      expect(login.body.user.role).toBe("admin");
      expect(db.users.find((u) => u.email === "antiga@exemplo.org")!.role).toBe("admin");
    } finally {
      delete process.env.ADMIN_EMAILS;
    }
    // Remoção da lista não rebaixa automaticamente.
    const depois = await post("/api/auth/login", {
      email: "antiga@exemplo.org", password: PASSWORD,
    });
    expect(depois.body.user.role).toBe("admin");
  });
});
