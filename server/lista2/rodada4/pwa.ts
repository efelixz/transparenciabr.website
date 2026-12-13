/**
 * Lista 2, item 19 — PWA leve/offline: política de cache testável.
 *
 * Esta função é a fonte da verdade da estratégia; public/sw-lista2.js a
 * espelha em JS puro (service worker não importa TypeScript). Os testes
 * desta pasta conferem as duas: qualquer mudança aqui exige a mesma lá.
 *
 * Regras de segurança (nunca negociáveis):
 * - só GET, só mesma origem;
 * - /api/ NUNCA entra em cache (dado pode ser pessoal, de sessão ou mudar
 *   a cada coleta; offline honesto mostra a página offline, não dado velho
 *   disfarçado de atual);
 * - rotas de conta/sessão/admin nunca entram em cache;
 * - resposta com Set-Cookie ou Cache-Control private/no-store nunca é
 *   guardada (conferido no service worker ao receber a resposta).
 *
 * Estratégias:
 * - navegação: network-first, com /offline.html como reserva;
 * - /assets/ (arquivos com hash no nome, imutáveis): cache-first;
 * - estáticos públicos (ícones, manifest): stale-while-revalidate;
 * - todo o resto: network-only.
 */

export type EstrategiaCache =
  | "network-only"
  | "network-first-offline"
  | "cache-first"
  | "stale-while-revalidate";

export type DecisaoCache = { estrategia: EstrategiaCache; motivo: string };

const PREFIXOS_NUNCA_CACHE = ["/api/", "/login", "/criar-conta", "/recuperar-conta", "/perfil", "/dashboard", "/configuracoes", "/admin"];
const ESTATICOS_PUBLICOS = new Set(["/manifest.json", "/icon-192.png", "/icon-512.png", "/offline.html", "/favicon.ico"]);

export function decidirCache(entrada: {
  url: string;
  metodo?: string;
  /** Origem do próprio site, ex.: "https://transparenciabr.website". */
  origem: string;
  /** "navigate" para navegação de página (Request.mode). */
  modo?: string;
}): DecisaoCache {
  const metodo = (entrada.metodo ?? "GET").toUpperCase();
  if (metodo !== "GET") return { estrategia: "network-only", motivo: "só GET pode entrar em cache" };
  let url: URL;
  try {
    url = new URL(entrada.url, entrada.origem);
  } catch {
    return { estrategia: "network-only", motivo: "URL inválida" };
  }
  if (url.origin !== new URL(entrada.origem).origin) {
    return { estrategia: "network-only", motivo: "origem externa nunca entra no cache do site" };
  }
  const caminho = url.pathname;
  if (PREFIXOS_NUNCA_CACHE.some((p) => caminho === p || caminho.startsWith(p.endsWith("/") ? p : `${p}/`))) {
    return { estrategia: "network-only", motivo: "API/conta/sessão nunca entra em cache" };
  }
  if (entrada.modo === "navigate") {
    return { estrategia: "network-first-offline", motivo: "página: rede primeiro; offline mostra a página offline honesta" };
  }
  if (caminho.startsWith("/assets/")) {
    return { estrategia: "cache-first", motivo: "asset com hash no nome é imutável" };
  }
  if (ESTATICOS_PUBLICOS.has(caminho)) {
    return { estrategia: "stale-while-revalidate", motivo: "estático público sem dado pessoal" };
  }
  return { estrategia: "network-only", motivo: "fora da lista pública de cache" };
}

/** Resposta pode ser guardada? Espelhado no service worker. */
export function respostaCacheavel(entrada: {
  status: number;
  tipo: string;
  cacheControl?: string | null;
  temSetCookie?: boolean;
  vary?: string | null;
}): boolean {
  if (entrada.status !== 200 || entrada.tipo !== "basic") return false;
  if (entrada.temSetCookie) return false;
  const cc = (entrada.cacheControl ?? "").toLowerCase();
  // no-cache = "revalidar antes de reusar"; o SW serve cache-first sem
  // revalidar, então guardar violaria a instrução do servidor.
  if (cc.includes("no-store") || cc.includes("private") || cc.includes("no-cache")) return false;
  // Resposta que varia por cookie/autorização é personalizada: fora.
  const vary = (entrada.vary ?? "").toLowerCase();
  if (vary.includes("*") || vary.includes("cookie") || vary.includes("authorization")) return false;
  return true;
}

/**
 * Orçamento de performance (bytes). Medição local em docs/LISTA2_RODADA4.md.
 * Precache é só a página offline + manifest: ícones atuais têm ~510 KB cada
 * (medido) e ficam fora do precache até serem recomprimidos.
 */
export const ORCAMENTO_PWA = {
  precacheMaxBytes: 50_000,
  serviceWorkerMaxBytes: 15_000,
  paginaOfflineMaxBytes: 20_000,
  /** Arquivos que o service worker pré-carrega na instalação. */
  precache: ["/offline.html", "/manifest.json"],
} as const;

export function medirOrcamento(tamanhos: Record<string, number>): {
  totalPrecacheBytes: number;
  dentroDoOrcamento: boolean;
  excedentes: string[];
} {
  const excedentes: string[] = [];
  let total = 0;
  for (const caminho of ORCAMENTO_PWA.precache) {
    const tamanho = tamanhos[caminho];
    if (tamanho === undefined) {
      excedentes.push(`${caminho}: tamanho não medido`);
    } else {
      total += tamanho;
    }
  }
  if (total > ORCAMENTO_PWA.precacheMaxBytes) {
    excedentes.push(`precache ${total} bytes acima do orçamento de ${ORCAMENTO_PWA.precacheMaxBytes}`);
  }
  return { totalPrecacheBytes: total, dentroDoOrcamento: excedentes.length === 0, excedentes };
}

/** Registro do SW só em contexto seguro; nunca em dev sem HTTPS/localhost. */
export function decidirRegistroPwa(entrada: {
  protocolo: string;
  hostname: string;
  temServiceWorker: boolean;
}): { registrar: boolean; motivo: string } {
  if (!entrada.temServiceWorker) return { registrar: false, motivo: "navegador sem service worker" };
  if (entrada.protocolo === "https:") return { registrar: true, motivo: "HTTPS" };
  if (entrada.hostname === "localhost" || entrada.hostname === "127.0.0.1") {
    return { registrar: true, motivo: "localhost (desenvolvimento)" };
  }
  return { registrar: false, motivo: "service worker exige HTTPS ou localhost" };
}
