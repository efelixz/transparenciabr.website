/**
 * Validação de URL externa para coletores/importadores.
 *
 * Coletor só fala com fonte pública via HTTPS: esquema https, sem
 * credencial embutida, só porta 443, host que não seja local/interno e
 * que resolva apenas para IPs públicos. Redirect é tratado por quem
 * chama, revalidando cada salto com estas funções — seguir redirect
 * cego é o caminho clássico de SSRF para IP privado/metadata.
 *
 * Limite conhecido: com fetch() nativo não há como pinar o IP validado
 * (o runtime resolve de novo na conexão), então resta uma janela de
 * DNS rebinding entre a checagem e a conexão. Para URL influenciável
 * por terceiro (foto de candidato), use fetchSafeRemoteImage, que pina.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivateOrReservedIp } from "./remoteImage";

export type LookupImpl = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const defaultLookup: LookupImpl = (hostname) => lookup(hostname, { all: true });

/** Erro de validação: repetir a requisição não muda o resultado. */
export class UnsafeExternalUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeExternalUrlError";
  }
}

/** Checagem síncrona (sem DNS): esquema, credencial, porta e host literal. */
export function parsePublicHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeExternalUrlError("URL externa inválida.");
  }
  if (parsed.protocol !== "https:") {
    throw new UnsafeExternalUrlError("URL externa deve usar https.");
  }
  if (parsed.username || parsed.password) {
    throw new UnsafeExternalUrlError("URL externa com credencial embutida não é permitida.");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new UnsafeExternalUrlError("URL externa só pode usar a porta 443.");
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new UnsafeExternalUrlError("Host externo local/interno não é permitido.");
  }
  if (isIP(host) !== 0 && isPrivateOrReservedIp(host)) {
    throw new UnsafeExternalUrlError("IP externo privado ou reservado não é permitido.");
  }
  return parsed;
}

/** parsePublicHttpsUrl + DNS: todos os endereços resolvidos devem ser públicos. */
export async function assertPublicHttpsUrl(
  rawUrl: string,
  lookupImpl: LookupImpl = defaultLookup,
): Promise<URL> {
  const parsed = parsePublicHttpsUrl(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) !== 0) return parsed;
  const records = await lookupImpl(host);
  if (records.length === 0 || records.some((record) => isPrivateOrReservedIp(record.address))) {
    throw new UnsafeExternalUrlError("Host externo resolveu para endereço privado ou reservado.");
  }
  return parsed;
}

/**
 * Devolve uma cópia da resposta cujo corpo estoura ao passar de
 * maxBytes — teto durante a leitura, não depois de já ter enchido a
 * memória. Content-Length declarado acima do teto já recusa de cara.
 */
export function capResponseBody(response: Response, maxBytes: number): Response {
  const declared = Number(response.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    void response.body?.cancel().catch(() => undefined);
    throw new UnsafeExternalUrlError(`Resposta externa acima do limite de ${maxBytes} bytes.`);
  }
  if (!response.body || response.status === 204 || response.status === 205 || response.status === 304) {
    return response;
  }
  let received = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > maxBytes) {
        controller.error(new UnsafeExternalUrlError(`Resposta externa acima do limite de ${maxBytes} bytes.`));
        return;
      }
      controller.enqueue(chunk);
    },
  });
  return new Response(response.body.pipeThrough(counter), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/**
 * Guarda síncrona para o beforeRedirect do axios (follow-redirects):
 * redirect só para https público literal. Não resolve DNS (o hook é
 * síncrono), então hostname que resolve para IP privado ainda passa —
 * por isso coletor com URL influenciável usa fetchSafeRemoteImage /
 * officialRequest, que validam DNS. Aqui a URL inicial é fixa/oficial.
 */
export function assertRedirectStaysPublicHttps(options: { href?: string }): void {
  if (!options.href) throw new UnsafeExternalUrlError("Redirect externo sem destino.");
  parsePublicHttpsUrl(options.href);
}

/** Lê o corpo como texto com teto de bytes (RSS/HTML de coletor). */
export async function readTextCapped(response: Response, maxBytes: number): Promise<string> {
  return capResponseBody(response, maxBytes).text();
}

/** Lê o corpo como JSON com teto de bytes durante a leitura. */
export async function readJsonCapped<T = unknown>(response: Response, maxBytes: number): Promise<T> {
  return capResponseBody(response, maxBytes).json() as Promise<T>;
}

/** Lê o corpo como bytes com teto durante a leitura (CSV/ZIP de coletor). */
export async function readArrayBufferCapped(response: Response, maxBytes: number): Promise<ArrayBuffer> {
  return capResponseBody(response, maxBytes).arrayBuffer();
}

/**
 * Configuração axios para coletor de host fixo: teto de resposta
 * aplicado durante a leitura (maxContentLength aborta o download ao
 * passar do limite, não depois de bufferizar), redirect só para https
 * público literal e sem proxy do ambiente (que resolveria o host por
 * fora). Timeout continua explícito em cada chamada/instância.
 */
export function cappedAxiosConfig(maxBytes = 10 * 1024 * 1024) {
  return {
    maxContentLength: maxBytes,
    maxBodyLength: maxBytes,
    maxRedirects: 3,
    proxy: false as const,
    beforeRedirect: assertRedirectStaysPublicHttps,
  };
}
