/**
 * Requisição a fonte oficial externa, com retry em falha transitória.
 *
 * Segurança (SSRF): a URL inicial e CADA redirect são validados como
 * https público (sem credencial, porta 443, host resolvendo só para IP
 * público — ver server/security/safeUrl.ts). Antes, fetch seguia
 * redirect para qualquer lugar, inclusive IP privado/metadata, e o
 * corpo não tinha teto. Header de autenticação não atravessa redirect
 * para outro host. Erro de validação não é retentado.
 */
import {
  assertPublicHttpsUrl,
  capResponseBody,
  UnsafeExternalUrlError,
  type LookupImpl,
} from "../security/safeUrl";

export interface OfficialRequestOptions {
  attempts?: number;
  delayMs?: number;
  /** Teto do corpo da resposta (padrão 128 MB: ZIP oficial grande cabe). */
  maxBytes?: number;
  maxRedirects?: number;
  fetchImpl?: typeof fetch;
  lookupImpl?: LookupImpl;
}

const DEFAULT_MAX_BYTES = 128 * 1024 * 1024;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

async function fetchFollowingSafeRedirects(
  url: string,
  init: RequestInit,
  options: OfficialRequestOptions,
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const maxRedirects = options.maxRedirects ?? 5;
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  // Um único prazo para a cadeia inteira de redirects + leitura do corpo.
  const signal = init.signal ?? AbortSignal.timeout(20_000);
  let currentUrl = url;

  for (let hop = 0; ; hop++) {
    const parsed = await assertPublicHttpsUrl(currentUrl, options.lookupImpl);
    const response = await fetchImpl(parsed.toString(), {
      ...init,
      method,
      headers,
      redirect: "manual",
      signal,
    });
    if (!REDIRECT_STATUSES.has(response.status)) return response;

    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => undefined);
    if (!location || hop >= maxRedirects) {
      throw new UnsafeExternalUrlError("Redirecionamento inválido ou excessivo da fonte oficial.");
    }
    if (method !== "GET" && method !== "HEAD") {
      throw new UnsafeExternalUrlError("Fonte oficial redirecionou uma requisição que não é GET/HEAD.");
    }
    const next = new URL(location, parsed);
    if (next.hostname !== parsed.hostname) {
      // Credencial da fonte não vaza para o host do redirect.
      headers.delete("authorization");
      headers.delete("cookie");
      headers.delete("proxy-authorization");
      headers.delete("x-api-key");
      headers.delete("x-goog-api-key");
      headers.delete("api-key");
      headers.delete("busca-api-key");
    }
    currentUrl = next.toString();
  }
}

export async function officialRequest(
  url: string,
  init: RequestInit = {},
  options: OfficialRequestOptions = {},
) {
  const attempts = options.attempts ?? 3;
  let failure: Error = new Error("Fonte indisponível");
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetchFollowingSafeRedirects(url, init, options);
      if (response.status !== 429 && response.status < 500) {
        return capResponseBody(response, options.maxBytes ?? DEFAULT_MAX_BYTES);
      }
      failure = new Error(`Fonte ${new URL(url).hostname}: HTTP ${response.status}`);
      if (attempt + 1 >= attempts) {
        await response.body?.cancel();
        break;
      }
      const retryHeader = response.headers.get("Retry-After");
      const retryAfter = retryHeader === null ? Number.NaN : Number(retryHeader);
      await response.body?.cancel();
      const delay =
        Number.isFinite(retryAfter) && retryAfter >= 0
          ? Math.min(retryAfter * 1000, 10000)
          : (options.delayMs ?? 1000) * 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, delay));
    } catch (error: any) {
      // URL insegura / corpo acima do teto: repetir não muda nada.
      if (error instanceof UnsafeExternalUrlError) throw error;
      failure = new Error(
        `Fonte ${new URL(url).hostname} indisponível (${error.cause?.code || error.message})`,
      );
      if (attempt + 1 < attempts)
        await new Promise((resolve) => setTimeout(resolve, (options.delayMs ?? 1000) * 2 ** attempt));
    }
  }
  throw failure;
}
