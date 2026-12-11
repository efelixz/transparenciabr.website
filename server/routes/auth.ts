import { Router } from "express";
import type { Request } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
import { createSession, hashCpf, hashPassword, verifyPassword, revokeSession, sessionUser, requireUser } from "../security/auth";
import { emailConfigured, sendPasswordResetEmail } from "../dispatch/channels";
import { getRedisClient } from "../cache/redis";
import { createHash, randomBytes } from "node:crypto";

const router = Router();
const sessionCookie = (token: string) => `transparencia_session=${token}; HttpOnly; Path=/api; Max-Age=43200; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
const loginFailures = new Map<string, { count: number; blockedUntil: number }>();
const LOGIN_FAILURE_LIMIT = 8;
const LOGIN_BLOCK_MS = 15 * 60 * 1000;
const MAX_LOCAL_LOGIN_KEYS = 10_000;

function loginKey(req: Request, email: string) {
  return `${req.ip || "unknown"}:${email}`;
}
function pruneLocalLoginFailures() {
  const now = Date.now();
  for (const [key, value] of loginFailures) {
    if (value.blockedUntil > 0 && value.blockedUntil <= now) loginFailures.delete(key);
  }
  if (loginFailures.size > MAX_LOCAL_LOGIN_KEYS) {
    const oldest = [...loginFailures.entries()]
      .sort(([, a], [, b]) => a.blockedUntil - b.blockedUntil)
      .slice(0, loginFailures.size - MAX_LOCAL_LOGIN_KEYS);
    for (const [key] of oldest) loginFailures.delete(key);
  }
}
async function readLoginFailure(key: string) {
  const local = loginFailures.get(key);
  try {
    const redis = await getRedisClient();
    if (!redis) return local;
    const redisKey = `security:login:${createHash("sha256").update(key).digest("hex")}`;
    const stored = await redis.get(redisKey);
    if (!stored) return local;
    const ttl = Number(await redis.ttl(redisKey));
    const count = Number(stored);
    return { count, blockedUntil: count >= LOGIN_FAILURE_LIMIT && ttl > 0 ? Date.now() + ttl * 1000 : 0 };
  } catch { return local; }
}
async function recordLoginFailure(key: string, count: number) {
  pruneLocalLoginFailures();
  const blockedUntil = count >= LOGIN_FAILURE_LIMIT ? Date.now() + LOGIN_BLOCK_MS : 0;
  loginFailures.set(key, { count, blockedUntil });
  try {
    const redis = await getRedisClient();
    if (redis) await redis.set(`security:login:${createHash("sha256").update(key).digest("hex")}`, String(count), { EX: Math.ceil(LOGIN_BLOCK_MS / 1000) });
  } catch { /* fallback local */ }
  return { count, blockedUntil };
}
async function clearLoginFailures(key: string) {
  loginFailures.delete(key);
  try {
    const redis = await getRedisClient();
    if (redis) await redis.del(`security:login:${createHash("sha256").update(key).digest("hex")}`);
  } catch { /* fallback local */ }
}
const credentials = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
});
const registration = credentials.extend({
  full_name: z.string().trim().min(2).max(150),
  cpf: z.string().trim().regex(/^\d{11}$/).optional().or(z.literal("")),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  city: z.string().trim().max(150).optional(),
  state: z.string().regex(/^[A-Z]{2}$/).optional().or(z.literal("")),
});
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
    if (error.code === "23505") return res.status(409).json({ error: "Cadastro ja existente." });
    next(error);
  }
});
router.post("/login", async (req, res, next) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(401).json({ error: "Credenciais invalidas." });
  const key = loginKey(req, parsed.data.email);
  const attempt = await readLoginFailure(key);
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
      const nextAttempt = attempt && attempt.blockedUntil <= Date.now() ? attempt.count + 1 : 1;
      await recordLoginFailure(key, nextAttempt);
      return res.status(401).json({ error: "Credenciais invalidas." });
    }
    await clearLoginFailures(key);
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
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  city: z.string().trim().max(150).optional().or(z.literal("")),
  state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional().or(z.literal("")),
  avatar_url: z
    .string()
    .trim()
    .max(500)
    .refine((value) => !value || /^https:\/\//i.test(value), "Avatar deve usar URL HTTPS.")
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

function resolvePublicBaseUrl(req: Request): string {
  const configured = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .find((value) => /^https?:\/\//i.test(value));
  if (configured) return configured.replace(/\/+$/, "");
  const proto = process.env.NODE_ENV === "production" ? "https" : (req.protocol || "http");
  const host = req.headers.host || "localhost:8080";
  return `${proto}://${host}`;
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
  const neutralMessage = "Se o e-mail estiver cadastrado, enviaremos um link de redefinição válido por 30 minutos.";
  try {
    const pool = getPgPool();
    const { rows } = await pool.query(
      "SELECT id, email FROM users WHERE lower(email) = $1 LIMIT 1",
      [parsed.data.email],
    );
    const user = rows[0];
    if (user) {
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
      const result = await sendPasswordResetEmail({
        to: user.email,
        resetUrl,
        expiresMinutes: 30,
      });
      if (result.status !== "enviado") {
        console.error("[auth] falha ao enviar e-mail de recuperação:", result.detail);
      }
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
    res.setHeader("Set-Cookie", `transparencia_session=; HttpOnly; Path=/api; Max-Age=0; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
    res.status(204).end();
  } catch (error) { next(error); }
});
export const authRoutes = router;
