import axios from "axios";
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const ALLOWED_IMAGE_MIME = new Map<string, string>([
  ["image/jpeg", "image/jpeg"],
  ["image/jpg", "image/jpeg"],
  ["image/png", "image/png"],
  ["image/webp", "image/webp"],
  ["image/gif", "image/gif"],
  ["image/avif", "image/avif"],
]);

function isPrivateOrReservedIpv4Parts(parts: number[]): boolean {
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 192 && b === 0) return true; // IETF protocol assignments 192.0.0.0/24
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay (deprecated)
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

/** Expande um IPv6 em 8 hextets; null se não parsear. */
function parseIpv6Hextets(ip: string): number[] | null {
  let value = ip.split("%")[0]; // zone id não muda o endereço
  if (value.includes(".")) {
    const lastColon = value.lastIndexOf(":");
    if (lastColon < 0) return null;
    const v4 = value.slice(lastColon + 1).split(".").map(Number);
    if (v4.length !== 4 || v4.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    value = `${value.slice(0, lastColon)}:${hi}:${lo}`;
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const parts = side.split(":").map((part) => (/^[0-9a-f]{1,4}$/.test(part) ? parseInt(part, 16) : NaN));
    return parts.some((n) => Number.isNaN(n)) ? null : parts;
  };
  const left = parseSide(halves[0]);
  const right = halves.length === 2 ? parseSide(halves[1]) : [];
  if (!left || !right) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  return [...left, ...Array(missing).fill(0), ...right];
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  if (!normalized) return true;

  const family = isIP(normalized.split("%")[0]);
  if (family === 4) {
    return isPrivateOrReservedIpv4Parts(normalized.split(".").map(Number));
  }

  if (family === 6) {
    const h = parseIpv6Hextets(normalized);
    if (!h) return true;
    const embeddedV4 = (hi: number, lo: number) =>
      isPrivateOrReservedIpv4Parts([hi >> 8, hi & 0xff, lo >> 8, lo & 0xff]);
    if (h.every((part) => part === 0)) return true; // ::
    if (h.slice(0, 7).every((part) => part === 0) && h[7] === 1) return true; // ::1
    // IPv4-mapped ::ffff:a.b.c.d (incl. forma hex ::ffff:7f00:1)
    if (h.slice(0, 5).every((part) => part === 0) && h[5] === 0xffff) return embeddedV4(h[6], h[7]);
    // NAT64 64:ff9b::/96 e 64:ff9b:1::/48 traduzem para um IPv4 embutido
    // (ex.: 64:ff9b::a9fe:a9fe = 169.254.169.254): bloquear o prefixo todo,
    // nenhuma fonte legítima precisa ser alcançada via tradutor NAT64.
    if (h[0] === 0x64 && h[1] === 0xff9b) return true;
    if (h[0] === 0x100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true; // discard 100::/64
    if (h[0] === 0x2001 && h[1] === 0) return true; // Teredo 2001::/32 (IPv4 embutido ofuscado)
    if (h[0] === 0x2001 && h[1] === 0x2) return true; // benchmarking 2001:2::/48
    if (h[0] === 0x2001 && h[1] === 0xdb8) return true; // documentação 2001:db8::/32
    if (h[0] === 0x2001 && (h[1] & 0xfff0) === 0x10) return true; // ORCHID 2001:10::/28
    if (h[0] === 0x2001 && (h[1] & 0xfff0) === 0x20) return true; // ORCHIDv2 2001:20::/28
    // 6to4 2002::/16 embute o IPv4 do relay nos bits 16-48.
    if (h[0] === 0x2002) return embeddedV4(h[1], h[2]);
    if ((h[0] & 0xfe00) === 0xfc00) return true; // ULA fc00::/7
    if ((h[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
    if ((h[0] & 0xffc0) === 0xfec0) return true; // site-local (deprecated) fec0::/10
    if ((h[0] & 0xff00) === 0xff00) return true; // multicast ff00::/8
    return false;
  }

  return true;
}

export function isSafeRemoteImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    // Só porta padrão do esquema: imagem remota não precisa de porta
    // arbitrária, e porta livre vira varredura de serviço em host público.
    if (parsed.port && parsed.port !== (parsed.protocol === "https:" ? "443" : "80")) return false;

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host) return false;
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }

    if (isIP(host) !== 0) {
      return !isPrivateOrReservedIp(host);
    }

    return true;
  } catch {
    return false;
  }
}

/** Assinatura real do arquivo confere com o tipo declarado? (anti content-type spoofing) */
export function imageBytesMatchContentType(buffer: Buffer, contentType: string): boolean {
  if (buffer.byteLength < 12) return false;
  switch (contentType) {
    case "image/jpeg":
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case "image/png":
      return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/gif":
      return buffer.subarray(0, 6).toString("ascii") === "GIF87a" || buffer.subarray(0, 6).toString("ascii") === "GIF89a";
    case "image/webp":
      return buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
    case "image/avif":
      return buffer.subarray(4, 8).toString("ascii") === "ftyp" && /^(avif|avis|mif1|msf1)/.test(buffer.subarray(8, 12).toString("ascii"));
    default:
      return false;
  }
}

export function sanitizeRasterImageContentType(rawHeader: unknown): string | null {
  if (typeof rawHeader !== "string") return null;
  const mime = rawHeader.split(";")[0]?.trim().toLowerCase() || "";
  return ALLOWED_IMAGE_MIME.get(mime) ?? null;
}

type ResolvedAddress = { address: string; family: number };

async function resolveHostToPublicIps(hostname: string): Promise<ResolvedAddress[]> {
  const cleanHost = hostname.replace(/^\[|\]$/g, "");
  const literalFamily = isIP(cleanHost);
  if (literalFamily !== 0) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new Error("Endereço IP privado ou reservado bloqueado.");
    }
    return [{ address: cleanHost, family: literalFamily }];
  }
  const records = await lookup(cleanHost, { all: true });
  if (records.length === 0 || records.some((record) => isPrivateOrReservedIp(record.address))) {
    throw new Error("Host resolveu para endereço privado ou reservado.");
  }
  return records;
}

/**
 * Agents com DNS "pinado": a conexão só pode usar os IPs já validados
 * acima. Sem isso, validar com lookup() e deixar o cliente resolver de
 * novo abre TOCTOU/DNS rebinding (1ª resposta pública, 2ª privada).
 * O hostname continua na URL, então SNI e validação de certificado TLS
 * seguem conferindo o nome, não o IP.
 */
function pinnedAgents(records: ResolvedAddress[]) {
  const pinnedLookup = (
    _hostname: string,
    options: { all?: boolean } | ((...args: unknown[]) => void),
    callback?: (...args: unknown[]) => void,
  ) => {
    const cb = (typeof options === "function" ? options : callback) as (...args: unknown[]) => void;
    const wantsAll = typeof options === "object" && options !== null && options.all;
    if (wantsAll) cb(null, records);
    else cb(null, records[0].address, records[0].family);
  };
  return {
    httpAgent: new http.Agent({ lookup: pinnedLookup as never }),
    httpsAgent: new https.Agent({ lookup: pinnedLookup as never }),
  };
}

export async function fetchSafeRemoteImage(initialUrl: string): Promise<{ buffer: Buffer; contentType: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isSafeRemoteImageUrl(currentUrl)) {
      throw new Error("URL de imagem remota não permitida.");
    }
    const parsed = new URL(currentUrl);
    const records = await resolveHostToPublicIps(parsed.hostname);

    const upstream = await axios.get<ArrayBuffer>(currentUrl, {
      responseType: "arraybuffer",
      timeout: 15_000,
      maxRedirects: 0,
      // Proxy do ambiente resolveria o host por fora e furaria o pinning.
      proxy: false,
      ...pinnedAgents(records),
      maxContentLength: MAX_IMAGE_BYTES,
      maxBodyLength: MAX_IMAGE_BYTES,
      headers: {
        "User-Agent": "TransBrasil/1.0",
        Accept: "image/jpeg,image/png,image/webp,image/gif,image/avif;q=0.9,*/*;q=0.1",
      },
      validateStatus: (status) => status >= 200 && status < 400,
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.location;
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error("Redirecionamento inválido ou excessivo ao buscar imagem.");
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    const contentType = sanitizeRasterImageContentType(upstream.headers["content-type"]);
    if (!contentType) {
      throw new Error("Tipo de conteúdo remoto não é uma imagem raster permitida.");
    }

    const buffer = Buffer.from(upstream.data);
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error("Tamanho de imagem fora dos limites permitidos.");
    }
    // Header sozinho não basta: HTML/SVG disfarçado de image/png não sai
    // servido da nossa origem.
    if (!imageBytesMatchContentType(buffer, contentType)) {
      throw new Error("Conteúdo remoto não confere com o tipo de imagem declarado.");
    }

    return { buffer, contentType };
  }

  throw new Error("Não foi possível obter a imagem remota.");
}
