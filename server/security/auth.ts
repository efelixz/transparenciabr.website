import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Request, RequestHandler } from "express";
import { getPgPool } from "../postgres/client";

const deriveKey = promisify(scrypt);
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(password, salt, 64) as Buffer;
  return `scrypt$${salt}$${key.toString("hex")}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, salt, hex] = encoded.split("$");
  if (algorithm !== "scrypt" || !/^[a-f0-9]{32}$/.test(salt || "") || !/^[a-f0-9]{128}$/.test(hex || "")) return false;
  const key = await deriveKey(password, salt, 64) as Buffer;
  return timingSafeEqual(key, Buffer.from(hex, "hex"));
}
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export function hashCpf(cpf: string) {
  const normalized = cpf.replace(/\D/g, "");
  return createHmac("sha256", process.env.CPF_HASH_SECRET || "development-cpf-hash-secret-change-me")
    .update(normalized)
    .digest("hex");
}

/** Compara segredos sem vazar informação pelo tempo de execução. */
export function safeSecretEqual(received: unknown, expected: string | undefined) {
  if (typeof received !== "string" || !expected) return false;
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function createSession(userId: string | number) {
  const token = randomBytes(32).toString("hex");
  const pool = getPgPool();
  await pool.query("DELETE FROM user_sessions WHERE expires_at <= now() OR user_id = $1 AND token_hash NOT IN (SELECT token_hash FROM user_sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 9)", [userId]);
  await pool.query("INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '12 hours')", [digest(token), userId]);
  return token;
}
export async function sessionUser(req: Request): Promise<{ id: string; role: string } | null> {
  const cookieToken = req.headers.cookie?.match(/(?:^|;\s*)transparencia_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const token = cookieToken || req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) return null;
  const { rows } = await getPgPool().query(
    `SELECT u.id, u.role FROM user_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`, [digest(token)]);
  return rows[0] ?? null;
}
export const requireUser: RequestHandler = async (req, res, next) => {
  try {
    const user = await sessionUser(req);
    if (!user) { res.status(401).json({ error: "Autenticação necessária." }); return; }
    res.setHeader("Cache-Control", "no-store");
    req.user = user;
    next();
  } catch (error) { next(error); }
};
export const requireAdmin: RequestHandler = async (req, res, next) => {
  await requireUser(req, res, (error?: unknown) => {
    if (error) { next(error); return; }
    if (req.user?.role !== "admin") { res.status(403).json({ error: "Acesso administrativo necessário." }); return; }
    res.setHeader("Cache-Control", "no-store");
    next();
  });
};
export async function revokeSession(req: Request) {
  const cookieToken = req.headers.cookie?.match(/(?:^|;\s*)transparencia_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const token = cookieToken || req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (token) await getPgPool().query("DELETE FROM user_sessions WHERE token_hash = $1", [digest(token)]);
}
