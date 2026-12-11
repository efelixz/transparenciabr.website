import { Router } from "express";
import type { Request } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
import { createSession, hashCpf, hashPassword, verifyPassword, revokeSession, sessionUser } from "../security/auth";
import { getRedisClient } from "../cache/redis";
import { createHash } from "node:crypto";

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
router.get("/me", async (req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const session = await sessionUser(req);
    if (!session) {
      return res.status(401).json({ error: "Autenticação necessária." });
    }
    const { rows } = await getPgPool().query(
      "SELECT id, email, full_name, avatar_url, role FROM users WHERE id = $1 LIMIT 1",
      [session.id],
    );
    if (!rows[0]) {
      return res.status(401).json({ error: "Sessão inválida." });
    }
    return res.json({ user: rows[0] });
  } catch (error) {
    next(error);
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
