import { createHash } from "node:crypto";
import { getRedisClient, isRedisRequired } from "../cache/redis";

export const LOGIN_FAILURE_LIMIT = 8;
/** Teto por conta somando todos os IPs (credential stuffing distribuído). */
export const LOGIN_ACCOUNT_FAILURE_LIMIT = 25;
export const LOGIN_BLOCK_MS = 15 * 60 * 1000;
/** Intervalo mínimo entre e-mails de recuperação para o mesmo endereço. */
export const PASSWORD_RESET_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_LOCAL_LOGIN_KEYS = 10_000;

export type LoginFailureState = { count: number; blockedUntil: number; windowEndsAt?: number };

export class LoginAttemptStoreUnavailableError extends Error {
  constructor() {
    super("Controle de tentativas de login indisponível.");
    this.name = "LoginAttemptStoreUnavailableError";
  }
}

const localFailures = new Map<string, LoginFailureState>();

function redisKey(key: string) {
  return `security:login:${createHash("sha256").update(key).digest("hex")}`;
}

function pruneLocalFailures() {
  const now = Date.now();
  for (const [key, value] of localFailures) {
    if ((value.windowEndsAt ?? value.blockedUntil) <= now) localFailures.delete(key);
  }
  if (localFailures.size > MAX_LOCAL_LOGIN_KEYS) {
    const oldest = [...localFailures.entries()]
      .sort(([, a], [, b]) => a.blockedUntil - b.blockedUntil)
      .slice(0, localFailures.size - MAX_LOCAL_LOGIN_KEYS);
    for (const [key] of oldest) localFailures.delete(key);
  }
}

function localState(key: string): LoginFailureState | undefined {
  const state = localFailures.get(key);
  if (state && (state.windowEndsAt ?? state.blockedUntil) <= Date.now()) {
    localFailures.delete(key);
    return undefined;
  }
  return state;
}

function recordLocalFailure(key: string, limit: number): LoginFailureState {
  pruneLocalFailures();
  const previous = localState(key);
  const count = previous ? previous.count + 1 : 1;
  const windowEndsAt = previous?.windowEndsAt ?? Date.now() + LOGIN_BLOCK_MS;
  const state = {
    count,
    blockedUntil: count >= limit ? windowEndsAt : 0,
    windowEndsAt,
  };
  localFailures.set(key, state);
  return state;
}

const RECORD_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if hits >= tonumber(ARGV[2]) or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {hits, ttl}
`;

/**
 * Bloqueio de login compartilhado via Redis quando habilitado.
 * Em produção o Redis é obrigatório: se ele falhar, a operação lança
 * LoginAttemptStoreUnavailableError e o login é recusado (fail-closed),
 * em vez de cair para memória local de uma única instância.
 * Em dev sem Redis, usa memória do processo.
 */
export async function readLoginFailure(key: string, limit: number = LOGIN_FAILURE_LIMIT): Promise<LoginFailureState | undefined> {
  try {
    const redis = await getRedisClient();
    if (!redis) {
      if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
      return localState(key);
    }
    const stored = await redis.get(redisKey(key));
    if (!stored) return undefined;
    const count = Number(stored);
    const ttlMs = Number(await redis.pTTL(redisKey(key)));
    return {
      count,
      blockedUntil: count >= limit && ttlMs > 0 ? Date.now() + ttlMs : 0,
    };
  } catch (error) {
    if (error instanceof LoginAttemptStoreUnavailableError) throw error;
    if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
    return localState(key);
  }
}

export async function recordLoginFailure(key: string, limit: number = LOGIN_FAILURE_LIMIT): Promise<LoginFailureState> {
  try {
    const redis = await getRedisClient();
    if (!redis) {
      if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
      return recordLocalFailure(key, limit);
    }
    const result = (await redis.eval(RECORD_SCRIPT, {
      keys: [redisKey(key)],
      arguments: [String(LOGIN_BLOCK_MS), String(limit)],
    })) as [number, number];
    const count = Number(result[0]);
    const ttlMs = Number(result[1]);
    return { count, blockedUntil: count >= limit ? Date.now() + Math.max(ttlMs, 0) : 0 };
  } catch (error) {
    if (error instanceof LoginAttemptStoreUnavailableError) throw error;
    if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
    return recordLocalFailure(key, limit);
  }
}

export async function clearLoginFailures(key: string) {
  localFailures.delete(key);
  try {
    const redis = await getRedisClient();
    if (!redis) {
      if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
      return;
    }
    await redis.del(redisKey(key));
  } catch (error) {
    if (error instanceof LoginAttemptStoreUnavailableError) throw error;
    if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
  }
}

const localResetClaims = new Map<string, number>();

/**
 * Reserva o direito de enviar um e-mail de recuperação para o endereço.
 * Sem isso, qualquer um podia inundar a caixa da vítima e invalidar o
 * link legítimo a cada novo pedido (o token anterior é apagado).
 * Retorna false dentro do cooldown; em produção sem Redis, falha fechado.
 */
export async function claimPasswordResetSlot(email: string): Promise<boolean> {
  return claimEmailSlot(email, "password-reset");
}

/** Mesmo cooldown, por finalidade: verificação não bloqueia recuperação. */
export async function claimEmailSlot(email: string, purpose: "password-reset" | "email-verification"): Promise<boolean> {
  const key = `security:${purpose}:${createHash("sha256").update(email).digest("hex")}`;
  try {
    const redis = await getRedisClient();
    if (!redis) {
      if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
      const now = Date.now();
      if ((localResetClaims.get(key) ?? 0) > now) return false;
      localResetClaims.set(key, now + PASSWORD_RESET_COOLDOWN_MS);
      return true;
    }
    const result = await redis.set(key, "1", { NX: true, PX: PASSWORD_RESET_COOLDOWN_MS });
    return result === "OK";
  } catch (error) {
    if (error instanceof LoginAttemptStoreUnavailableError) throw error;
    if (isRedisRequired()) throw new LoginAttemptStoreUnavailableError();
    const now = Date.now();
    if ((localResetClaims.get(key) ?? 0) > now) return false;
    localResetClaims.set(key, now + PASSWORD_RESET_COOLDOWN_MS);
    return true;
  }
}
