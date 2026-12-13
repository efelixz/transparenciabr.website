/**
 * TOTP (RFC 6238 / RFC 4226) sem biblioteca nova: HMAC-SHA1 do
 * node:crypto, passo de 30 s, 6 dígitos, janela de ±1 passo para
 * relógio do celular. O segredo nunca é guardado em claro: cifrado
 * com AES-256-GCM e chave vinda do ambiente (TOTP_ENCRYPTION_KEY,
 * 32 bytes em base64 ou hex). Sem chave válida o setup/verificação
 * falha fechado — nunca cai para texto puro.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(text: string): Buffer {
  const normalized = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of normalized) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Segredo TOTP inválido.");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Segredo novo de 160 bits em base32 (formato dos apps autenticadores). */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function totpCodeAt(secretBase32: string, counter: number): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", base32Decode(secretBase32))
    .update(counterBuffer)
    .digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/**
 * Verifica o código e devolve o contador que casou (para gravar como
 * último usado e recusar replay do mesmo código dentro da janela),
 * ou null. Comparação em tempo constante para cada candidato.
 */
export function verifyTotpCode(
  secretBase32: string,
  code: string,
  nowMs: number = Date.now(),
  lastUsedCounter: number = -1,
): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  for (const counter of [current - 1, current, current + 1]) {
    if (counter < 0 || counter <= lastUsedCounter) continue;
    const expected = Buffer.from(totpCodeAt(secretBase32, counter));
    const received = Buffer.from(code);
    if (expected.length === received.length && timingSafeEqual(expected, received)) {
      return counter;
    }
  }
  return null;
}

export function totpOtpAuthUri(secretBase32: string, accountLabel: string): string {
  const issuer = "TransparenciaBR";
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
}

/* ------------------------------------------------- segredo cifrado */

export class TotpEncryptionKeyError extends Error {
  constructor() {
    super("TOTP_ENCRYPTION_KEY ausente ou inválida (32 bytes em base64 ou hex).");
    this.name = "TotpEncryptionKeyError";
  }
}

function encryptionKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const raw = env.TOTP_ENCRYPTION_KEY?.trim() || "";
  const key = /^[a-f0-9]{64}$/i.test(raw)
    ? Buffer.from(raw, "hex")
    : Buffer.from(raw, "base64");
  if (key.length !== 32) throw new TotpEncryptionKeyError();
  return key;
}

export function totpEncryptionConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  try {
    encryptionKey(env);
    return true;
  } catch {
    return false;
  }
}

/** Formato: v1.<iv>.<tag>.<ciphertext> em base64url; AAD liga ao usuário. */
export function encryptTotpSecret(
  secretBase32: string,
  userId: string | number,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(env), iv);
  cipher.setAAD(Buffer.from(`totp:${userId}`));
  const ciphertext = Buffer.concat([cipher.update(secretBase32, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv, tag, ciphertext]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

export function decryptTotpSecret(
  stored: string,
  userId: string | number,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const [version, iv, tag, ciphertext] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !ciphertext) {
    throw new Error("Segredo TOTP armazenado em formato desconhecido.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(env),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(`totp:${userId}`));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/* ---------------------------------------------- códigos de recuperação */

/** 8 códigos de uso único, ~60 bits cada; só o SHA-256 vai ao banco. */
export function generateRecoveryCodes(count = 8): string[] {
  return Array.from({ length: count }, () => {
    const raw = base32Encode(randomBytes(8)).slice(0, 12);
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  });
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z2-7]/g, "");
}

export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(normalizeRecoveryCode(code)).digest("hex");
}
