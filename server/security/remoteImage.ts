import axios from "axios";
import { lookup } from "node:dns/promises";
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

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  if (!normalized) return true;

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }

  const family = isIP(normalized);
  if (family === 4) {
    const parts = normalized.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 192 && b === 0) return true; // IETF protocol / TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (family === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA fc00::/7
    if (/^fe[89ab]/.test(normalized)) return true; // Link-local fe80::/10
    if (normalized.startsWith("ff")) return true; // Multicast
    return false;
  }

  return true;
}

export function isSafeRemoteImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;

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

export function sanitizeRasterImageContentType(rawHeader: unknown): string | null {
  if (typeof rawHeader !== "string") return null;
  const mime = rawHeader.split(";")[0]?.trim().toLowerCase() || "";
  return ALLOWED_IMAGE_MIME.get(mime) ?? null;
}

async function assertHostResolvesToPublicIp(hostname: string) {
  const cleanHost = hostname.replace(/^\[|\]$/g, "");
  if (isIP(cleanHost) !== 0) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new Error("Endereço IP privado ou reservado bloqueado.");
    }
    return;
  }
  const records = await lookup(cleanHost, { all: true });
  if (records.length === 0 || records.some((record) => isPrivateOrReservedIp(record.address))) {
    throw new Error("Host resolveu para endereço privado ou reservado.");
  }
}

export async function fetchSafeRemoteImage(initialUrl: string): Promise<{ buffer: Buffer; contentType: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isSafeRemoteImageUrl(currentUrl)) {
      throw new Error("URL de imagem remota não permitida.");
    }
    const parsed = new URL(currentUrl);
    await assertHostResolvesToPublicIp(parsed.hostname);

    const upstream = await axios.get<ArrayBuffer>(currentUrl, {
      responseType: "arraybuffer",
      timeout: 15_000,
      maxRedirects: 0,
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

    return { buffer, contentType };
  }

  throw new Error("Não foi possível obter a imagem remota.");
}
