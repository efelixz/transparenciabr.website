/**
 * Pré-renderização de meta (check-up SEO rodada 2): o build gera
 * dist/spa/<rota>/index.html para as rotas públicas estáticas
 * (scripts/prerender-seo.ts). O fallback da SPA serve esse arquivo na
 * URL canônica SEM barra final — sem o redirect 301 que o
 * express.static faria para o diretório (opcoesStaticProducao usa
 * redirect: false por isso). Rota dinâmica, admin, API e 404 não têm
 * arquivo pré-renderizado e seguem para o index.html da SPA.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { ALIASES_CANONICOS, ROTAS_PUBLICAS } from "@shared/seo";

/** Caminho do HTML pré-renderizado da rota, ou null se não houver. */
export function arquivoPrerenderizado(distPath: string, pathname: string): string | null {
  const limpo = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const canonico = ALIASES_CANONICOS[limpo] ?? limpo;
  if (canonico === "/" || !ROTAS_PUBLICAS.some((r) => r.path === canonico)) return null;
  const arquivo = path.join(distPath, canonico.replace(/^\//, ""), "index.html");
  return existsSync(arquivo) ? arquivo : null;
}
