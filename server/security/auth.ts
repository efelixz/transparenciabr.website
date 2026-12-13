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

/**
 * Cookie de sessão. Em produção usa o prefixo __Host- (exige Secure,
 * Path=/ e nenhum Domain), o que impede um subdomínio de plantar um
 * cookie de sessão para o domínio pai (cookie tossing/fixação).
 * Fora de produção (HTTP local) mantém o nome simples com Path=/api.
 */
export function sessionCookieName() {
  return process.env.NODE_ENV === "production" ? "__Host-transparencia_session" : "transparencia_session";
}
export function parseSessionCookieToken(req: Request): string | undefined {
  const name = sessionCookieName().replace(/[-]/g, "\\-");
  return req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})(?:;|$)`))?.[1];
}
export function hasSessionCookie(req: Request) {
  return parseSessionCookieToken(req) !== undefined;
}
function parseSessionToken(req: Request) {
  return parseSessionCookieToken(req) || req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
}
/** Hash da sessão atual (para revogar as outras sem derrubar esta). */
export function sessionTokenHash(req: Request): string | null {
  const token = parseSessionToken(req);
  return token ? digest(token) : null;
}
export function buildSessionCookie(token: string) {
  return process.env.NODE_ENV === "production"
    ? `${sessionCookieName()}=${token}; HttpOnly; Path=/; Max-Age=43200; SameSite=Lax; Secure`
    : `${sessionCookieName()}=${token}; HttpOnly; Path=/api; Max-Age=43200; SameSite=Lax`;
}
export function clearSessionCookies(): string[] {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return [
    `${sessionCookieName()}=; HttpOnly; Path=${process.env.NODE_ENV === "production" ? "/" : "/api"}; Max-Age=0; SameSite=Lax${secure}`,
    // Limpa também o cookie legado (nome simples) de sessões anteriores.
    `transparencia_session=; HttpOnly; Path=/api; Max-Age=0; SameSite=Lax${secure}`,
    `transparencia_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure}`,
  ];
}

export async function createSession(userId: string | number) {
  const token = randomBytes(32).toString("hex");
  const pool = getPgPool();
  // Limpeza restrita ao próprio usuário: expirar sessões de todos a cada
  // login era escrita global desnecessária (custo/DoS) e sem benefício.
  await pool.query("DELETE FROM user_sessions WHERE user_id = $1 AND (expires_at <= now() OR token_hash NOT IN (SELECT token_hash FROM user_sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 9))", [userId]);
  await pool.query("INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '12 hours')", [digest(token), userId]);
  return token;
}
export async function sessionUser(req: Request): Promise<{ id: string; role: string } | null> {
  const token = parseSessionToken(req);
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
  const token = parseSessionToken(req);
  if (token) await getPgPool().query("DELETE FROM user_sessions WHERE token_hash = $1", [digest(token)]);
}
