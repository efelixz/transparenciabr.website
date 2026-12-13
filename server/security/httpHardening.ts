/**
 * Endurecimento HTTP de borda: redirect http->https sem open redirect e
 * Permissions-Policy (o helmet não emite esse header).
 */

/**
 * O site não usa câmera/microfone/geolocalização/pagamento/USB: negar
 * tudo que não é usado reduz superfície de abuso via XSS/iframe.
 */
export const PERMISSIONS_POLICY =
  "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), interest-cohort=()";

/** Hosts que o redirect https pode usar: SITE_URL, CORS_ORIGINS, TRUSTED_HOSTS. */
export function trustedHostsFromEnv(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const hosts = new Set<string>();
  const addHost = (raw: string | undefined) => {
    if (!raw) return;
    try {
      const host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname.toLowerCase();
      if (host) hosts.add(host);
    } catch {
      // Valor inválido de env não entra na allowlist.
    }
  };
  addHost(env.SITE_URL || "https://transparenciabr.website");
  for (const origin of (env.CORS_ORIGINS || "").split(",")) addHost(origin.trim());
  for (const host of (env.TRUSTED_HOSTS || "").split(",")) addHost(host.trim());
  // www do domínio canônico é o mesmo site.
  for (const host of [...hosts]) {
    if (!host.startsWith("www.")) hosts.add(`www.${host}`);
  }
  return hosts;
}

/**
 * Destino do redirect http->https, ou null para não redirecionar.
 *
 * Antes o Host da requisição entrava direto no Location: quem chamasse
 * o servidor com Host: evil.example recebia 301 cacheável para
 * https://evil.example/... (open redirect + envenenamento de cache).
 * Agora só host da allowlist redireciona; host estranho segue o fluxo
 * normal (quem barra virtual-host desconhecido é o proxy).
 */
export function resolveHttpsRedirectTarget(
  hostHeader: string | undefined,
  originalUrl: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (!hostHeader) return null;
  // Host válido: nome ou IP, porta opcional. Qualquer outra coisa
  // (userinfo "@", espaço, barra) não é host de verdade.
  const match = /^([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(?::(\d{1,5}))?$/.exec(hostHeader.trim());
  if (!match) return null;
  const host = match[1].toLowerCase().replace(/^\[|\]$/g, "");
  if (!trustedHostsFromEnv(env).has(host)) return null;
  const port = match[2] && match[2] !== "80" && match[2] !== "443" ? `:${match[2]}` : "";
  const path = originalUrl.startsWith("/") && !originalUrl.startsWith("//") ? originalUrl : "/";
  return `https://${host}${port}${path}`;
}
