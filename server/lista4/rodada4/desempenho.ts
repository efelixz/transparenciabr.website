/**
 * Lista 4, Rodada 4, item 20 — Desempenho e offline leve.
 *
 * Estende a política da Lista 2 (server/lista2/rodada4/pwa.ts +
 * public/sw-lista2.js) sem quebrá-la: as regras de lá continuam valendo e
 * aqui entram recusas adicionais (conta/sessão/auth em qualquer variação,
 * requisição com Authorization, resposta no-cache/Vary: Cookie).
 * Cache NUNCA guarda API, conta, sessão, admin, nem resposta com
 * Set-Cookie, private ou no-store — testado em desempenho.spec.ts.
 * O service worker existente é arquivo compartilhado: o coordenador aplica
 * as recusas adicionais nele a partir de PREFIXOS_NUNCA_CACHE_EXTRA.
 */
import {
  decidirCache,
  respostaCacheavel,
  ORCAMENTO_PWA,
  type DecisaoCache,
} from "../../lista2/rodada4/pwa";

export { ORCAMENTO_PWA };

/** Prefixos que a Lista 2 ainda não cobria; somar ao SW na integração. */
export const PREFIXOS_NUNCA_CACHE_EXTRA = [
  "/api", // sem barra final também é API
  "/conta",
  "/sessao",
  "/auth",
  "/minha-conta",
] as const;

export function decidirCacheSeguro(entrada: {
  url: string;
  metodo?: string;
  origem: string;
  modo?: string;
  temAuthorization?: boolean;
}): DecisaoCache {
  if (entrada.temAuthorization) {
    return { estrategia: "network-only", motivo: "requisição autenticada nunca entra em cache" };
  }
  let caminho = "";
  try {
    caminho = new URL(entrada.url, entrada.origem).pathname;
  } catch {
    return { estrategia: "network-only", motivo: "URL inválida" };
  }
  if (
    PREFIXOS_NUNCA_CACHE_EXTRA.some(
      (p) => caminho === p || caminho.startsWith(`${p}/`),
    )
  ) {
    return { estrategia: "network-only", motivo: "API/conta/sessão/auth nunca entra em cache" };
  }
  return decidirCache(entrada);
}

export function respostaCacheavelSegura(entrada: {
  status: number;
  tipo: string;
  cacheControl?: string | null;
  temSetCookie?: boolean;
  vary?: string | null;
}): boolean {
  if (!respostaCacheavel(entrada)) return false;
  const cc = (entrada.cacheControl ?? "").toLowerCase();
  if (cc.includes("no-cache")) return false;
  if ((entrada.vary ?? "").toLowerCase().includes("cookie")) return false;
  return true;
}

// --- Orçamento de bundle (medido, não inventado) ---
export type ArquivoBundle = { nome: string; bytes: number; gzipBytes?: number };

export const ORCAMENTO_BUNDLE = {
  /** Carga inicial (HTML+JS+CSS referenciados no index.html), gzip. */
  cargaInicialGzipMaxBytes: 250_000,
  /** Nenhum chunk único acima disto (gzip) sem justificativa registrada. */
  chunkUnicoGzipMaxBytes: 150_000,
  /** Precache offline: só página offline + manifest (herdado da Lista 2). */
  precacheMaxBytes: ORCAMENTO_PWA.precacheMaxBytes,
} as const;

export function avaliarBundle(arquivosCargaInicial: ArquivoBundle[]): {
  totalBytes: number;
  totalGzipBytes: number | null;
  dentroDoOrcamento: boolean;
  excedentes: string[];
  maiores: ArquivoBundle[];
} {
  const excedentes: string[] = [];
  const totalBytes = arquivosCargaInicial.reduce((s, a) => s + a.bytes, 0);
  const semGzip = arquivosCargaInicial.filter((a) => a.gzipBytes === undefined);
  const totalGzipBytes = semGzip.length
    ? null
    : arquivosCargaInicial.reduce((s, a) => s + (a.gzipBytes ?? 0), 0);
  if (totalGzipBytes === null) {
    excedentes.push(`gzip não medido para: ${semGzip.map((a) => a.nome).join(", ")}`);
  } else if (totalGzipBytes > ORCAMENTO_BUNDLE.cargaInicialGzipMaxBytes) {
    excedentes.push(
      `carga inicial ${totalGzipBytes} bytes gzip acima do orçamento de ${ORCAMENTO_BUNDLE.cargaInicialGzipMaxBytes}`,
    );
  }
  for (const a of arquivosCargaInicial) {
    if ((a.gzipBytes ?? 0) > ORCAMENTO_BUNDLE.chunkUnicoGzipMaxBytes) {
      excedentes.push(
        `chunk ${a.nome} com ${a.gzipBytes} bytes gzip acima de ${ORCAMENTO_BUNDLE.chunkUnicoGzipMaxBytes}`,
      );
    }
  }
  return {
    totalBytes,
    totalGzipBytes,
    dentroDoOrcamento: excedentes.length === 0,
    excedentes,
    maiores: [...arquivosCargaInicial].sort((a, b) => b.bytes - a.bytes).slice(0, 5),
  };
}

export function avaliarPrecache(tamanhos: Record<string, number>): {
  totalBytes: number;
  dentroDoOrcamento: boolean;
  excedentes: string[];
} {
  const excedentes: string[] = [];
  let total = 0;
  for (const caminho of ORCAMENTO_PWA.precache) {
    const tamanho = tamanhos[caminho];
    if (tamanho === undefined) excedentes.push(`${caminho}: tamanho não medido`);
    else total += tamanho;
  }
  if (total > ORCAMENTO_BUNDLE.precacheMaxBytes) {
    excedentes.push(`precache ${total} bytes acima do orçamento de ${ORCAMENTO_BUNDLE.precacheMaxBytes}`);
  }
  return { totalBytes: total, dentroDoOrcamento: excedentes.length === 0, excedentes };
}

/**
 * Página offline honesta (o coordenador pode substituir public/offline.html,
 * arquivo compartilhado, por esta versão): acessível, sem dado velho
 * disfarçado de atual, sem recurso externo.
 */
export function gerarPaginaOfflineHtml(): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="theme-color" content="#0b1120" />
<title>Sem conexão — TransparênciaBR</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; margin: 0; padding: 2rem 1rem; background: #0b1120; color: #e5e7eb; }
  main { max-width: 34rem; margin: 0 auto; }
  h1 { font-size: 1.5rem; line-height: 1.25; }
  p { line-height: 1.6; color: #cbd5e1; }
  button { font: inherit; min-height: 2.75rem; padding: 0.625rem 1.25rem; border-radius: 0.5rem; border: 1px solid #334155; background: #1e293b; color: #f8fafc; cursor: pointer; }
  button:focus-visible { outline: 3px solid #38bdf8; outline-offset: 2px; }
</style>
</head>
<body>
<main>
  <h1>Você está sem conexão</h1>
  <p>O TransparênciaBR não guarda os dados políticos e econômicos no seu aparelho:
  eles vêm de fontes oficiais e precisam estar atualizados, então sem internet
  não mostramos número velho como se fosse atual.</p>
  <p>Quando a conexão voltar, toque em tentar de novo para continuar de onde parou.</p>
  <button type="button" onclick="window.location.reload()">Tentar de novo</button>
</main>
</body>
</html>
`;
}
