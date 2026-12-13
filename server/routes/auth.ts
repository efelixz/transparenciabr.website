import { Router } from "express";
import type { Request } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
import { buildSessionCookie, clearSessionCookies, createSession, hashCpf, hashPassword, verifyPassword, revokeSession, sessionUser, requireUser, requireAdmin, sessionTokenHash } from "../security/auth";
import { isPrivateOrReservedIp } from "../security/remoteImage";
import { emailConfigured, sendEmailVerificationEmail, sendPasswordResetEmail } from "../dispatch/channels";
import { claimEmailSlot, claimPasswordResetSlot, clearLoginFailures, LOGIN_ACCOUNT_FAILURE_LIMIT, LoginAttemptStoreUnavailableError, readLoginFailure, recordLoginFailure } from "../security/loginAttempts";
import { deleteAccountData, hashAccountToken, issueEmailVerificationToken, EMAIL_VERIFICATION_TTL_HOURS, type Queryable } from "../security/accountSecurity";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  totpEncryptionConfigured,
  totpOtpAuthUri,
  verifyTotpCode,
  TotpEncryptionKeyError,
} from "../security/totp";
import { initialRoleForEmail, promoteIfAdminEmail } from "../security/adminBootstrap";
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";

const router = Router();
const sessionCookie = buildSessionCookie;
function loginKey(req: Request, email: string) {
  return `${req.ip || "unknown"}:${email}`;
}
const credentials = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
  totp_code: z.string().regex(/^\d{6}$/).optional(),
  recovery_code: z.string().trim().min(8).max(32).optional(),
}).strict();

/** Data real, entre 1900 e hoje — regex sozinha aceitava 9999-99-99. */
const birthDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return year >= 1900
      && date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day
      && date.getTime() <= Date.now();
  }, "Data de nascimento inválida.");

// .strict(): campo extra (ex.: role=admin) é recusado, nunca ignorado
// em silêncio — mass assignment não depende de lembrar de descartar.
const registration = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
  full_name: z.string().trim().min(2).max(150),
  cpf: z.string().trim().regex(/^\d{11}$/).optional().or(z.literal("")),
  birth_date: birthDateSchema.optional().or(z.literal("")),
  city: z.string().trim().max(150).optional(),
  state: z.string().regex(/^[A-Z]{2}$/).optional().or(z.literal("")),
}).strict();
const NEUTRAL_REGISTER_MESSAGE =
  "Se os dados estiverem corretos, enviaremos um e-mail para confirmar a conta. Se já tiver conta, faça login ou recupere a senha.";

/**
 * Cadastro anti-enumeração: e-mail novo e e-mail já cadastrado recebem
 * exatamente a mesma resposta (202, mesmo corpo, sem cookie de sessão).
 * A senha é hasheada (scrypt) nos dois caminhos, então o tempo também
 * não distingue. Quem já tem conta não ganha sessão nem token novo;
 * quem é novo recebe o link de verificação por e-mail (se houver SMTP).
 */
router.post("/register", async (req, res, next) => {
  const parsed = registration.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados invalidos. Use uma senha de 12 a 128 caracteres." });
  const { email, password, full_name, cpf, birth_date, city, state } = parsed.data;
  try {
    const passwordHash = await hashPassword(password);
    const pool = getPgPool();
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, cpf_hash, birth_date, city, state, role)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT DO NOTHING
       RETURNING id, email`,
      // Papel decidido só pelo servidor via ADMIN_EMAILS; o cliente
      // não tem campo para pedir admin (schema .strict() recusa).
      [email, passwordHash, full_name, cpf ? hashCpf(cpf) : null, birth_date || null, city || null, state || null, initialRoleForEmail(email)]);
    if (rows[0]) {
      const token = await issueEmailVerificationToken(pool, rows[0].id);
      const base = resolvePublicBaseUrl(req);
      if (emailConfigured() && base) {
        // Sem aguardar o SMTP: latência não pode revelar cadastro novo.
        void sendEmailVerificationEmail({
          to: rows[0].email,
          verifyUrl: `${base}/confirmar-email?token=${token}`,
          expiresHours: EMAIL_VERIFICATION_TTL_HOURS,
        }).then((result) => {
          if (result.status !== "enviado") console.error("[auth] falha ao enviar e-mail de verificação");
        }).catch(() => console.error("[auth] falha ao enviar e-mail de verificação"));
      }
    } else {
      // Mesmo número de idas ao banco do caminho novo (token), sem efeito.
      await pool.query("SELECT 1");
    }
    res.setHeader("Cache-Control", "no-store");
    return res.status(202).json({ ok: true, message: NEUTRAL_REGISTER_MESSAGE });
  } catch (error) {
    next(error);
  }
});

type TotpUserRow = {
  id: string | number;
  totp_enabled_at?: string | null;
  totp_secret_encrypted?: string | null;
  totp_last_counter?: string | number | null;
};

/**
 * Segundo fator: TOTP (com anti-replay pelo contador gravado) ou
 * código de recuperação de uso único. Consome/grava atomicamente;
 * retorna false para código ausente, errado ou já usado.
 */
async function verifySecondFactor(
  db: Queryable,
  user: TotpUserRow,
  totpCode?: string,
  recoveryCode?: string,
): Promise<boolean> {
  if (totpCode && user.totp_secret_encrypted) {
    let secret: string;
    try {
      secret = decryptTotpSecret(user.totp_secret_encrypted, user.id);
    } catch (error) {
      if (error instanceof TotpEncryptionKeyError) throw error;
      return false;
    }
    const counter = verifyTotpCode(secret, totpCode, Date.now(), Number(user.totp_last_counter ?? -1));
    if (counter === null) return false;
    const updated = await db.query(
      "UPDATE users SET totp_last_counter = $1 WHERE id = $2 AND totp_last_counter < $1 RETURNING id",
      [counter, user.id],
    );
    return updated.rows.length > 0;
  }
  if (recoveryCode) {
    const consumed = await db.query(
      `UPDATE user_recovery_codes SET used_at = now()
        WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL
        RETURNING id`,
      [user.id, hashRecoveryCode(recoveryCode)],
    );
    return consumed.rows.length > 0;
  }
  return false;
}

router.post("/login", async (req, res, next) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(401).json({ error: "Credenciais invalidas." });
  const key = loginKey(req, parsed.data.email);
  const accountKey = `account:${parsed.data.email}`;
  let attempt;
  try {
    const [byIp, byAccount] = await Promise.all([
      readLoginFailure(key),
      readLoginFailure(accountKey, LOGIN_ACCOUNT_FAILURE_LIMIT),
    ]);
    attempt = (byAccount?.blockedUntil ?? 0) > (byIp?.blockedUntil ?? 0) ? byAccount : byIp;
  } catch (error) {
    if (error instanceof LoginAttemptStoreUnavailableError) {
      return res.status(503).json({ error: "Serviço temporariamente indisponível. Tente novamente mais tarde." });
    }
    throw error;
  }
  if (attempt && attempt.blockedUntil > Date.now()) {
    res.setHeader("Retry-After", String(Math.ceil((attempt.blockedUntil - Date.now()) / 1000)));
    return res.status(429).json({ error: "Muitas tentativas. Tente novamente mais tarde." });
  }
  const failLogin = async () => {
    try {
      await recordLoginFailure(key);
      await recordLoginFailure(accountKey, LOGIN_ACCOUNT_FAILURE_LIMIT);
    } catch (error) {
      if (error instanceof LoginAttemptStoreUnavailableError) {
        return res.status(503).json({ error: "Serviço temporariamente indisponível. Tente novamente mais tarde." });
      }
      throw error;
    }
    return res.status(401).json({ error: "Credenciais invalidas." });
  };
  try {
    const { rows } = await getPgPool().query(
      `SELECT id, email, full_name, avatar_url, role, password_hash,
              email_verified_at, totp_enabled_at, totp_secret_encrypted, totp_last_counter
         FROM users WHERE lower(email) = $1`, [parsed.data.email]);
    const user = rows[0];
    const encoded = user?.password_hash?.startsWith("scrypt$") ? user.password_hash : `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;
    if (!(await verifyPassword(parsed.data.password, encoded)) || !user) {
      return failLogin();
    }
    // Verificação de e-mail só barra login quando Jefferson ligar a
    // exigência (após SMTP ativo); sem provedor, conta não fica trancada.
    if (process.env.REQUIRE_EMAIL_VERIFICATION === "true" && !user.email_verified_at) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(403).json({ error: "Confirme seu e-mail para entrar. Use o link enviado ou peça um novo em reenviar confirmação." });
    }
    // 2FA vale para quem ativou (setup é só de admin, mas rebaixar o
    // papel não pode desligar o segundo fator em silêncio).
    if (user.totp_enabled_at) {
      let secondFactorOk = false;
      try {
        secondFactorOk = await verifySecondFactor(getPgPool(), user, parsed.data.totp_code, parsed.data.recovery_code);
      } catch (error) {
        if (error instanceof TotpEncryptionKeyError) {
          return res.status(503).json({ error: "Segundo fator indisponível neste servidor. Contate o administrador." });
        }
        throw error;
      }
      if (!secondFactorOk) return failLogin();
    }
    try {
      await clearLoginFailures(key);
      await clearLoginFailures(accountKey);
    } catch (error) {
      if (error instanceof LoginAttemptStoreUnavailableError) {
        return res.status(503).json({ error: "Serviço temporariamente indisponível. Tente novamente mais tarde." });
      }
      throw error;
    }
    // Bootstrap de admin: conta antiga cujo e-mail entrou em
    // ADMIN_EMAILS é promovida neste login (senha e 2FA já conferidos).
    if (await promoteIfAdminEmail(getPgPool(), user)) user.role = "admin";
    const {
      password_hash: _,
      totp_secret_encrypted: __,
      totp_last_counter: ___,
      totp_enabled_at,
      email_verified_at,
      ...restUser
    } = user;
    const publicUser = {
      ...restUser,
      email_verified: Boolean(email_verified_at),
      totp_enabled: Boolean(totp_enabled_at),
    };
    res.setHeader("Cache-Control", "no-store");
    const token = await createSession(user.id);
    res.setHeader("Set-Cookie", sessionCookie(token));
    return res.json({ user: publicUser });
  } catch (error) { next(error); }
});
const DEFAULT_USER_SETTINGS = {
  emailAlerts: true,
  pushAlerts: false,
  weeklySummary: true,
  privacyProfilePublic: false,
  autoPlayMedia: false,
};

const userSettingsSchema = z.object({
  emailAlerts: z.boolean(),
  pushAlerts: z.boolean(),
  weeklySummary: z.boolean(),
  privacyProfilePublic: z.boolean(),
  autoPlayMedia: z.boolean(),
}).strict();

const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  birth_date: birthDateSchema.optional().or(z.literal("")),
  city: z.string().trim().max(150).optional().or(z.literal("")),
  state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional().or(z.literal("")),
  avatar_url: z
    .string()
    .trim()
    .max(500)
    .refine((value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        // HTTPS, sem credencial embutida e sem host interno/local: o
        // avatar é carregado no navegador de quem lê os comentários.
        return url.protocol === "https:"
          && !url.username && !url.password
          && url.hostname !== "localhost"
          && !url.hostname.endsWith(".local")
          && !(isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateOrReservedIp(url.hostname.replace(/^\[|\]$/g, "")));
      } catch {
        return false;
      }
    }, "Avatar deve usar URL HTTPS pública, sem credenciais.")
    .optional()
    .or(z.literal("")),
}).strict();

const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
}).strict();

const resetPasswordSchema = z.object({
  token: z.string().trim().regex(/^[a-f0-9]{64}$/),
  newPassword: z.string().min(12).max(128),
}).strict();

/**
 * Base dos links enviados por e-mail. Em produção vem só da configuração
 * (CORS_ORIGINS https): confiar no Host permitiria envenenar o link de
 * recuperação apontando para o domínio do atacante. Sem configuração,
 * retorna null e a rota falha fechada.
 */
export function resolvePublicBaseUrl(req: Request): string | null {
  const configured = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .find((value) => /^https:\/\//i.test(value) || (process.env.NODE_ENV !== "production" && /^http:\/\//i.test(value)));
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") return null;
  const host = req.headers.host || "localhost:8080";
  return `${req.protocol || "http"}://${host}`;
}

router.get("/me", async (req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const session = await sessionUser(req);
    if (!session) {
      return res.status(401).json({ error: "Autenticação necessária." });
    }
    const { rows } = await getPgPool().query(
      `SELECT id, email, full_name, birth_date, city, state, avatar_url, role,
              (cpf_hash IS NOT NULL) AS has_cpf,
              (email_verified_at IS NOT NULL) AS email_verified,
              (totp_enabled_at IS NOT NULL) AS totp_enabled,
              COALESCE(settings_json, '{}'::jsonb) AS settings_json
         FROM users WHERE id = $1 LIMIT 1`,
      [session.id],
    );
    if (!rows[0]) {
      return res.status(401).json({ error: "Sessão inválida." });
    }
    return res.json({
      user: {
        ...rows[0],
        settings: { ...DEFAULT_USER_SETTINGS, ...(rows[0].settings_json || {}) },
      },
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/profile", requireUser, async (req, res, next) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Dados de perfil inválidos. Informe nome válido (e avatar HTTPS, se preenchido)." });
  }
  const { full_name, birth_date, city, state, avatar_url } = parsed.data;
  try {
    const { rows } = await getPgPool().query(
      `UPDATE users
          SET full_name = $1,
              birth_date = $2,
              city = $3,
              state = $4,
              avatar_url = $5,
              updated_at = now()
        WHERE id = $6
      RETURNING id, email, full_name, birth_date, city, state, avatar_url, role, (cpf_hash IS NOT NULL) AS has_cpf`,
      [full_name, birth_date || null, city || null, state || null, avatar_url || null, req.user.id],
    );
    if (!rows[0]) {
      return res.status(404).json({ error: "Usuário não encontrado." });
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({ user: rows[0] });
  } catch (error) {
    next(error);
  }
});

router.get("/settings", requireUser, async (req, res, next) => {
  try {
    const { rows } = await getPgPool().query(
      "SELECT COALESCE(settings_json, '{}'::jsonb) AS settings_json FROM users WHERE id = $1 LIMIT 1",
      [req.user.id],
    );
    if (!rows[0]) {
      return res.status(404).json({ error: "Usuário não encontrado." });
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({ settings: { ...DEFAULT_USER_SETTINGS, ...(rows[0].settings_json || {}) } });
  } catch (error) {
    next(error);
  }
});

router.patch("/settings", requireUser, async (req, res, next) => {
  const parsed = userSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Preferências inválidas." });
  }
  try {
    const { rows } = await getPgPool().query(
      `UPDATE users
          SET settings_json = $1::jsonb,
              updated_at = now()
        WHERE id = $2
      RETURNING settings_json`,
      [JSON.stringify(parsed.data), req.user.id],
    );
    if (!rows[0]) {
      return res.status(404).json({ error: "Usuário não encontrado." });
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({ settings: { ...DEFAULT_USER_SETTINGS, ...(rows[0].settings_json || {}) } });
  } catch (error) {
    next(error);
  }
});

router.post("/forgot-password", async (req, res, next) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Informe um e-mail válido." });
  }
  if (!emailConfigured()) {
    return res.status(503).json({
      error: "Envio de e-mail (SMTP) não configurado neste servidor. Contate o administrador.",
    });
  }
  if (!resolvePublicBaseUrl(req)) {
    return res.status(503).json({ error: "Recuperação de senha indisponível neste servidor. Contate o administrador." });
  }
  const neutralMessage = "Se o e-mail estiver cadastrado, enviaremos um link de redefinição válido por 30 minutos.";
  try {
    const pool = getPgPool();
    const { rows } = await pool.query(
      "SELECT id, email FROM users WHERE lower(email) = $1 LIMIT 1",
      [parsed.data.email],
    );
    const user = rows[0];
    // Cooldown por endereço: sem ele, pedidos repetidos inundam a caixa
    // da vítima e invalidam o link legítimo (token anterior é apagado).
    let slotClaimed = false;
    if (user) {
      try {
        slotClaimed = await claimPasswordResetSlot(parsed.data.email);
      } catch (error) {
        if (error instanceof LoginAttemptStoreUnavailableError) {
          return res.status(503).json({ error: "Serviço temporariamente indisponível. Tente novamente mais tarde." });
        }
        throw error;
      }
    }
    if (user && slotClaimed) {
      const token = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      await pool.query(
        "DELETE FROM password_reset_tokens WHERE user_id = $1 OR expires_at <= now()",
        [user.id],
      );
      await pool.query(
        "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '30 minutes')",
        [tokenHash, user.id],
      );
      const resetUrl = `${resolvePublicBaseUrl(req)}/recuperar-conta?token=${token}`;
      // Não aguarda o SMTP: a latência da resposta não deve revelar se o
      // e-mail existe. Falha de envio é registrada sem detalhe do provedor.
      void sendPasswordResetEmail({ to: user.email, resetUrl, expiresMinutes: 30 })
        .then((result) => {
          if (result.status !== "enviado") console.error("[auth] falha ao enviar e-mail de recuperação");
        })
        .catch(() => console.error("[auth] falha ao enviar e-mail de recuperação"));
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({ ok: true, message: neutralMessage });
  } catch (error) {
    next(error);
  }
});

router.post("/reset-password", async (req, res, next) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Token inválido ou senha fora do padrão (12 a 128 caracteres)." });
  }
  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const client = await getPgPool().connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{ user_id: string }>(
      `SELECT user_id FROM password_reset_tokens
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [tokenHash],
    );
    const row = found.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Link de recuperação inválido ou expirado." });
    }
    const newHash = await hashPassword(parsed.data.newPassword);
    await client.query("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2", [newHash, row.user_id]);
    await client.query("UPDATE password_reset_tokens SET used_at = now() WHERE token_hash = $1", [tokenHash]);
    await client.query("DELETE FROM password_reset_tokens WHERE user_id = $1 AND token_hash <> $2", [row.user_id, tokenHash]);
    await client.query("DELETE FROM user_sessions WHERE user_id = $1", [row.user_id]);
    await client.query("COMMIT");
    res.setHeader("Cache-Control", "no-store");
    return res.json({ ok: true, message: "Senha redefinida com sucesso. Faça login com sua nova senha." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

const verifyEmailSchema = z.object({
  token: z.string().trim().regex(/^[a-f0-9]{64}$/),
}).strict();

router.post("/verify-email", async (req, res, next) => {
  const parsed = verifyEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Link de confirmação inválido ou expirado." });
  }
  const tokenHash = hashAccountToken(parsed.data.token);
  const client = await getPgPool().connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{ user_id: string }>(
      `SELECT user_id FROM email_verification_tokens
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [tokenHash],
    );
    const row = found.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Link de confirmação inválido ou expirado." });
    }
    await client.query(
      "UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = $1",
      [row.user_id],
    );
    await client.query("UPDATE email_verification_tokens SET used_at = now() WHERE token_hash = $1", [tokenHash]);
    await client.query("DELETE FROM email_verification_tokens WHERE user_id = $1 AND token_hash <> $2", [row.user_id, tokenHash]);
    await client.query("COMMIT");
    res.setHeader("Cache-Control", "no-store");
    return res.json({ ok: true, message: "E-mail confirmado. Faça login para continuar." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

router.post("/resend-verification", async (req, res, next) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Informe um e-mail válido." });
  }
  if (!emailConfigured() || !resolvePublicBaseUrl(req)) {
    return res.status(503).json({ error: "Envio de e-mail não configurado neste servidor. Contate o administrador." });
  }
  const neutralMessage = "Se o e-mail estiver cadastrado e ainda não confirmado, enviaremos um novo link de confirmação.";
  try {
    const pool = getPgPool();
    // Cooldown reservado exista ou não a conta: resposta e tempo neutros,
    // e ninguém inunda a caixa da vítima nem invalida o link legítimo.
    let slotClaimed = false;
    try {
      slotClaimed = await claimEmailSlot(parsed.data.email, "email-verification");
    } catch (error) {
      if (error instanceof LoginAttemptStoreUnavailableError) {
        return res.status(503).json({ error: "Serviço temporariamente indisponível. Tente novamente mais tarde." });
      }
      throw error;
    }
    const { rows } = await pool.query(
      "SELECT id, email FROM users WHERE lower(email) = $1 AND email_verified_at IS NULL LIMIT 1",
      [parsed.data.email],
    );
    const user = rows[0];
    if (user && slotClaimed) {
      const token = await issueEmailVerificationToken(pool, user.id);
      void sendEmailVerificationEmail({
        to: user.email,
        verifyUrl: `${resolvePublicBaseUrl(req)}/confirmar-email?token=${token}`,
        expiresHours: EMAIL_VERIFICATION_TTL_HOURS,
      }).then((result) => {
        if (result.status !== "enviado") console.error("[auth] falha ao enviar e-mail de verificação");
      }).catch(() => console.error("[auth] falha ao enviar e-mail de verificação"));
    }
    res.setHeader("Cache-Control", "no-store");
    return res.status(202).json({ ok: true, message: neutralMessage });
  } catch (error) {
    next(error);
  }
});

/* ------------------------------------------------------------ 2FA admin
 * Desligado por padrão: só passa a exigir código no login depois que o
 * próprio admin faz setup + confirmação. Setup exige senha atual e a
 * chave de cifragem no ambiente; sem ela, falha fechado (503).
 */
const twoFactorSetupSchema = z.object({
  password: z.string().min(12).max(128),
}).strict();
const twoFactorConfirmSchema = z.object({
  password: z.string().min(12).max(128),
  code: z.string().regex(/^\d{6}$/),
}).strict();
const twoFactorDisableSchema = z.object({
  password: z.string().min(12).max(128),
  totp_code: z.string().regex(/^\d{6}$/).optional(),
  recovery_code: z.string().trim().min(8).max(32).optional(),
}).strict();

async function loadUserForPasswordCheck(userId: string | number) {
  const { rows } = await getPgPool().query(
    `SELECT id, email, role, password_hash, totp_enabled_at,
            totp_secret_encrypted, totp_pending_secret_encrypted,
            totp_pending_expires_at, totp_last_counter
       FROM users WHERE id = $1 LIMIT 1`,
    [userId],
  );
  return rows[0] ?? null;
}

router.get("/2fa/status", requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await getPgPool().query(
      `SELECT (totp_enabled_at IS NOT NULL) AS enabled,
              (SELECT count(*)::int FROM user_recovery_codes
                WHERE user_id = users.id AND used_at IS NULL) AS recovery_codes_remaining
         FROM users WHERE id = $1 LIMIT 1`,
      [req.user.id],
    );
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      enabled: Boolean(rows[0]?.enabled),
      recovery_codes_remaining: rows[0]?.recovery_codes_remaining ?? 0,
      encryption_configured: totpEncryptionConfigured(),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/2fa/setup", requireAdmin, async (req, res, next) => {
  const parsed = twoFactorSetupSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Informe a senha atual." });
  try {
    const user = await loadUserForPasswordCheck(req.user.id);
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      return res.status(401).json({ error: "Credenciais invalidas." });
    }
    if (user.totp_enabled_at) {
      return res.status(409).json({ error: "Segundo fator já está ativo. Desative antes de reconfigurar." });
    }
    if (!totpEncryptionConfigured()) {
      return res.status(503).json({ error: "Segundo fator indisponível: defina TOTP_ENCRYPTION_KEY (32 bytes base64/hex) no servidor." });
    }
    const secret = generateTotpSecret();
    await getPgPool().query(
      `UPDATE users
          SET totp_pending_secret_encrypted = $1,
              totp_pending_expires_at = now() + interval '10 minutes',
              updated_at = now()
        WHERE id = $2`,
      [encryptTotpSecret(secret, user.id), user.id],
    );
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      secret,
      otpauth_uri: totpOtpAuthUri(secret, user.email),
      expires_in_minutes: 10,
      message: "Escaneie no app autenticador e confirme com um código para ativar. Sem confirmação, nada muda no login.",
    });
  } catch (error) {
    next(error);
  }
});

router.post("/2fa/confirm", requireAdmin, async (req, res, next) => {
  const parsed = twoFactorConfirmSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Informe a senha atual e o código de 6 dígitos." });
  try {
    const user = await loadUserForPasswordCheck(req.user.id);
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      return res.status(401).json({ error: "Credenciais invalidas." });
    }
    if (user.totp_enabled_at) {
      return res.status(409).json({ error: "Segundo fator já está ativo." });
    }
    if (
      !user.totp_pending_secret_encrypted ||
      !user.totp_pending_expires_at ||
      Date.parse(user.totp_pending_expires_at) <= Date.now()
    ) {
      return res.status(400).json({ error: "Setup expirado. Comece de novo." });
    }
    let secret: string;
    try {
      secret = decryptTotpSecret(user.totp_pending_secret_encrypted, user.id);
    } catch (error) {
      if (error instanceof TotpEncryptionKeyError) {
        return res.status(503).json({ error: "Segundo fator indisponível neste servidor. Contate o administrador." });
      }
      return res.status(400).json({ error: "Setup inválido. Comece de novo." });
    }
    const counter = verifyTotpCode(secret, parsed.data.code);
    if (counter === null) {
      return res.status(401).json({ error: "Código inválido." });
    }
    const recoveryCodes = generateRecoveryCodes();
    const pool = getPgPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE users
            SET totp_secret_encrypted = totp_pending_secret_encrypted,
                totp_pending_secret_encrypted = NULL,
                totp_pending_expires_at = NULL,
                totp_enabled_at = now(),
                totp_last_counter = $1,
                updated_at = now()
          WHERE id = $2`,
        [counter, user.id],
      );
      await client.query("DELETE FROM user_recovery_codes WHERE user_id = $1", [user.id]);
      for (const code of recoveryCodes) {
        await client.query(
          "INSERT INTO user_recovery_codes (user_id, code_hash) VALUES ($1, $2)",
          [user.id, hashRecoveryCode(code)],
        );
      }
      // Outras sessões caem: ativar 2FA não pode manter sessão antiga viva.
      await client.query(
        "DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <> $2",
        [user.id, sessionTokenHash(req) ?? ""],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ok: true,
      recovery_codes: recoveryCodes,
      message: "Segundo fator ativado. Guarde os códigos de recuperação fora do servidor; eles só aparecem agora.",
    });
  } catch (error) {
    next(error);
  }
});

router.post("/2fa/disable", requireAdmin, async (req, res, next) => {
  const parsed = twoFactorDisableSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Informe a senha atual e um código válido." });
  try {
    const user = await loadUserForPasswordCheck(req.user.id);
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      return res.status(401).json({ error: "Credenciais invalidas." });
    }
    if (!user.totp_enabled_at) {
      return res.status(409).json({ error: "Segundo fator não está ativo." });
    }
    let secondFactorOk = false;
    try {
      secondFactorOk = await verifySecondFactor(getPgPool(), user, parsed.data.totp_code, parsed.data.recovery_code);
    } catch (error) {
      if (error instanceof TotpEncryptionKeyError) {
        // Chave perdida: código de recuperação ainda desativa.
        secondFactorOk = parsed.data.recovery_code
          ? await verifySecondFactor(getPgPool(), user, undefined, parsed.data.recovery_code)
          : false;
      } else {
        throw error;
      }
    }
    if (!secondFactorOk) {
      return res.status(401).json({ error: "Código inválido." });
    }
    const pool = getPgPool();
    await pool.query(
      `UPDATE users
          SET totp_secret_encrypted = NULL,
              totp_pending_secret_encrypted = NULL,
              totp_pending_expires_at = NULL,
              totp_enabled_at = NULL,
              totp_last_counter = -1,
              updated_at = now()
        WHERE id = $1`,
      [user.id],
    );
    await pool.query("DELETE FROM user_recovery_codes WHERE user_id = $1", [user.id]);
    await pool.query(
      "DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <> $2",
      [user.id, sessionTokenHash(req) ?? ""],
    );
    res.setHeader("Cache-Control", "no-store");
    return res.json({ ok: true, message: "Segundo fator desativado." });
  } catch (error) {
    next(error);
  }
});

/* ------------------------------------------------------- exclusão LGPD */
const deleteAccountSchema = z.object({
  password: z.string().min(12).max(128),
  confirm: z.literal("EXCLUIR"),
  totp_code: z.string().regex(/^\d{6}$/).optional(),
  recovery_code: z.string().trim().min(8).max(32).optional(),
}).strict();

router.delete("/account", requireUser, async (req, res, next) => {
  const parsed = deleteAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Para excluir, informe a senha atual e confirme com EXCLUIR." });
  }
  const client = await getPgPool().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT id, email, role, password_hash, totp_enabled_at,
              totp_secret_encrypted, totp_last_counter
         FROM users WHERE id = $1 FOR UPDATE`,
      [req.user.id],
    );
    const user = rows[0];
    if (!user) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Usuário não encontrado." });
    }
    if (!(await verifyPassword(parsed.data.password, user.password_hash))) {
      await client.query("ROLLBACK");
      return res.status(401).json({ error: "Credenciais invalidas." });
    }
    if (user.totp_enabled_at) {
      let secondFactorOk = false;
      try {
        secondFactorOk = await verifySecondFactor(client, user, parsed.data.totp_code, parsed.data.recovery_code);
      } catch (error) {
        if (!(error instanceof TotpEncryptionKeyError)) throw error;
        secondFactorOk = parsed.data.recovery_code
          ? await verifySecondFactor(client, user, undefined, parsed.data.recovery_code)
          : false;
      }
      if (!secondFactorOk) {
        await client.query("ROLLBACK");
        return res.status(401).json({ error: "Código inválido." });
      }
    }
    if (user.role === "admin") {
      const admins = await client.query(
        "SELECT count(*)::int AS total FROM users WHERE role = 'admin'",
      );
      if ((admins.rows[0]?.total ?? 0) <= 1) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Você é o único administrador. Promova outro administrador antes de excluir esta conta." });
      }
    }
    await deleteAccountData(client, user);
    await client.query("COMMIT");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Set-Cookie", clearSessionCookies());
    return res.json({ ok: true, message: "Conta e dados pessoais excluídos. Sessões revogadas." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

router.post("/logout", async (req, res, next) => {
  try {
    await revokeSession(req);
    res.setHeader("Set-Cookie", clearSessionCookies());
    res.status(204).end();
  } catch (error) { next(error); }
});
export const authRoutes = router;
