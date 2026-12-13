import { Router } from "express";
import type { Request } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
import { buildSessionCookie, clearSessionCookies, createSession, hashCpf, hashPassword, verifyPassword, revokeSession, sessionUser, requireUser } from "../security/auth";
import { isPrivateOrReservedIp } from "../security/remoteImage";
import { emailConfigured, sendPasswordResetEmail } from "../dispatch/channels";
import { claimPasswordResetSlot, clearLoginFailures, LOGIN_ACCOUNT_FAILURE_LIMIT, LoginAttemptStoreUnavailableError, readLoginFailure, recordLoginFailure } from "../security/loginAttempts";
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
router.post("/register", async (req, res, next) => {
  const parsed = registration.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados invalidos. Use uma senha de 12 a 128 caracteres." });
  const { email, password, full_name, cpf, birth_date, city, state } = parsed.data;
  try {
    const { rows } = await getPgPool().query(
      `INSERT INTO users (email, password_hash, full_name, cpf_hash, birth_date, city, state)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, email, full_name, role`,
      [email, await hashPassword(password), full_name, cpf ? hashCpf(cpf) : null, birth_date || null, city || null, state || null]);
    res.setHeader("Cache-Control", "no-store");
    const token = await createSession(rows[0].id);
    res.setHeader("Set-Cookie", sessionCookie(token));
    return res.status(201).json({ user: rows[0] });
  } catch (error: any) {
    // Não confirma qual dado colidiu (e-mail ou CPF): enumeração menor.
    if (error.code === "23505") return res.status(409).json({ error: "Não foi possível concluir o cadastro com estes dados. Se já tiver conta, faça login ou recupere a senha." });
    next(error);
  }
});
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
  try {
    const { rows } = await getPgPool().query(
      "SELECT id, email, full_name, avatar_url, role, password_hash FROM users WHERE lower(email) = $1", [parsed.data.email]);
    const user = rows[0];
    const encoded = user?.password_hash?.startsWith("scrypt$") ? user.password_hash : `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;
    if (!(await verifyPassword(parsed.data.password, encoded)) || !user) {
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
    const { password_hash: _, ...publicUser } = user;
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

router.post("/logout", async (req, res, next) => {
  try {
    await revokeSession(req);
    res.setHeader("Set-Cookie", clearSessionCookies());
    res.status(204).end();
  } catch (error) { next(error); }
});
export const authRoutes = router;
