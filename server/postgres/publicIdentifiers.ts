export function normalizeCnpj(value: string) {
  const normalized = value.trim().toUpperCase().replace(/[.\/-]/g, "");
  if (!/^[A-Z0-9]{12}\d{2}$/.test(normalized) || /^(.)\1{13}$/.test(normalized)) throw new Error("CNPJ inválido");
  const digit = (base: string) => {
    let weight = 2; let total = 0;
    for (let index = base.length - 1; index >= 0; index--) { total += (base.charCodeAt(index) - 48) * weight; weight = weight === 9 ? 2 : weight + 1; }
    const remainder = total % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const first = digit(normalized.slice(0, 12));
  const second = digit(normalized.slice(0, 12) + first);
  if (normalized.slice(12) !== `${first}${second}`) throw new Error("Dígitos verificadores do CNPJ inválidos");
  return normalized;
}

export function normalizeCnjNumber(value: string) {
  const raw = value.trim();
  if (!/^\d{20}$/.test(raw) && !/^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/.test(raw)) throw new Error("Número CNJ inválido");
  const normalized = raw.replace(/[-.]/g, "");
  const base = normalized.slice(0, 7) + normalized.slice(9) + "00";
  const expected = String(98n - BigInt(base) % 97n).padStart(2, "0");
  if (normalized.slice(7, 9) !== expected) throw new Error("Dígito verificador do processo CNJ inválido");
  return normalized;
}

export function requireOfficialJudicialUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".jus.br") || url.username || url.password || url.port) throw new Error("Fonte judicial precisa ser uma URL HTTPS oficial .jus.br");
  return url.href;
}
