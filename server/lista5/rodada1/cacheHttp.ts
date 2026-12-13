/**
 * Lista 5, Rodada 1, item 5 — Cache HTTP correto.
 *
 * Antes: `express.static(distPath)` sem opções servia tudo com o padrão
 * do Express (`Cache-Control: public, max-age=0` + ETag), ou seja, asset
 * com hash no nome — que nunca muda — revalidava a cada visita, e a API
 * dependia de cada handler lembrar de declarar o próprio cache.
 *
 * Agora:
 * - asset em /assets/ com hash no nome: imutável, 1 ano (o nome muda a
 *   cada build, então cache velho nunca é servido para código novo);
 * - HTML, manifest e service worker: `no-cache` (revalida sempre, 304
 *   quando não mudou — deploy novo aparece na hora e o SW atualiza);
 * - arquivo sem hash conhecido (ícones): 1 dia + must-revalidate;
 * - qualquer outro arquivo estático: `no-cache` (seguro por padrão);
 * - API: `no-store` por padrão via middleware; handler público que
 *   queira cache declara o próprio Cache-Control e sobrescreve.
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";
import path from "node:path";

export const CACHE_ASSET_HASH = "public, max-age=31536000, immutable";
export const CACHE_REVALIDAR = "no-cache";
export const CACHE_SEM_HASH = "public, max-age=86400, must-revalidate";
export const CACHE_API_PADRAO = "no-store";

/** Nome gerado pelo Vite: `index-AbC123xY.js`, `core-vendor-XyZ_9aBc.css`. */
const NOME_COM_HASH = /-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/i;

/**
 * Decide o Cache-Control de um arquivo estático a partir do caminho
 * (URL ou caminho em disco). Só /assets/ com hash ganha imutável:
 * hash fora de /assets/ ou asset sem hash revalida.
 */
export function cacheControlEstatico(caminho: string): string {
  const normalizado = caminho.split(path.sep).join("/");
  const partes = normalizado.split("/");
  const nome = partes[partes.length - 1] ?? "";
  if (/(^|\/)assets\/[^/]+$/.test(normalizado) && NOME_COM_HASH.test(nome)) {
    return CACHE_ASSET_HASH;
  }
  if (/\.html?$/i.test(nome) || nome === "manifest.json" || /^sw.*\.js$/i.test(nome)) {
    return CACHE_REVALIDAR;
  }
  if (/^icon-\d+\.png$/i.test(nome)) {
    return CACHE_SEM_HASH;
  }
  return CACHE_REVALIDAR;
}

/** Opções para `express.static` em produção (server/node-build.ts). */
export function opcoesStaticProducao() {
  return {
    etag: true,
    lastModified: true,
    // Sem redirect de diretório: /politicos não vira 301 para
    // /politicos/; quem serve o HTML pré-renderizado da rota na URL
    // canônica é o fallback em server/node-build.ts (seo-prerender.ts).
    redirect: false,
    setHeaders(res: Response, caminhoArquivo: string) {
      res.setHeader("Cache-Control", cacheControlEstatico(caminhoArquivo));
    },
  };
}

/**
 * Padrão seguro para a API: nenhuma resposta de /api é cacheada por
 * engano. Handlers públicos que já declaram `public, max-age=...`
 * sobrescrevem com setHeader depois deste middleware.
 */
export const cacheApiPadrao: RequestHandler = (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  res.setHeader("Cache-Control", CACHE_API_PADRAO);
  next();
};
