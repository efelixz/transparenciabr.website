// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  totpCodeAt,
  totpEncryptionConfigured,
  verifyTotpCode,
  TotpEncryptionKeyError,
} from "./totp";

// Vetores RFC 4226: segredo ASCII "12345678901234567890".
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

describe("TOTP RFC 4226/6238", () => {
  it("reproduz os vetores oficiais", () => {
    expect(RFC_SECRET).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode(RFC_SECRET).toString("ascii")).toBe("12345678901234567890");
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676"];
    expected.forEach((code, counter) => {
      expect(totpCodeAt(RFC_SECRET, counter)).toBe(code);
    });
  });

  it("aceita janela de ±1 passo e recusa replay do contador já usado", () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const counter = Math.floor(now / 1000 / 30);
    const code = totpCodeAt(secret, counter);
    expect(verifyTotpCode(secret, code, now)).toBe(counter);
    expect(verifyTotpCode(secret, totpCodeAt(secret, counter - 1), now)).toBe(counter - 1);
    expect(verifyTotpCode(secret, totpCodeAt(secret, counter + 1), now)).toBe(counter + 1);
    // Replay: mesmo código depois de gravado o contador não passa de novo.
    expect(verifyTotpCode(secret, code, now, counter)).toBeNull();
    expect(verifyTotpCode(secret, "000000", now)).toBeNull();
    expect(verifyTotpCode(secret, "12345", now)).toBeNull();
    expect(verifyTotpCode(secret, "abcdef", now)).toBeNull();
  });
});

describe("segredo TOTP cifrado", () => {
  const env = { TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64") } as NodeJS.ProcessEnv;

  it("cifra com AES-GCM ligado ao usuário e nunca guarda o segredo em claro", () => {
    const secret = generateTotpSecret();
    const stored = encryptTotpSecret(secret, 42, env);
    expect(stored).not.toContain(secret);
    expect(decryptTotpSecret(stored, 42, env)).toBe(secret);
    // AAD: segredo de um usuário não decifra como de outro.
    expect(() => decryptTotpSecret(stored, 43, env)).toThrow();
    // Adulteração quebra a tag GCM.
    const tampered = stored.slice(0, -2) + (stored.endsWith("A") ? "B" : "A") + stored.slice(-1);
    expect(() => decryptTotpSecret(tampered, 42, env)).toThrow();
  });

  it("sem chave válida falha fechado, sem cair para texto puro", () => {
    expect(totpEncryptionConfigured({} as NodeJS.ProcessEnv)).toBe(false);
    expect(totpEncryptionConfigured({ TOTP_ENCRYPTION_KEY: "curta" } as NodeJS.ProcessEnv)).toBe(false);
    expect(totpEncryptionConfigured(env)).toBe(true);
    expect(() => encryptTotpSecret(generateTotpSecret(), 1, {} as NodeJS.ProcessEnv))
      .toThrow(TotpEncryptionKeyError);
  });
});

describe("códigos de recuperação", () => {
  it("gera códigos únicos e o hash ignora formatação/caixa", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    expect(hashRecoveryCode(codes[0])).toBe(hashRecoveryCode(codes[0].toLowerCase().replace(/-/g, " ")));
    expect(hashRecoveryCode(codes[0])).not.toContain(codes[0].replace(/-/g, ""));
  });
});
