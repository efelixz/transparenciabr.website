/**
 * Lista 5, Rodada 1, item 5 — cache HTTP: asset com hash imutável,
 * HTML revalidando, API nunca cacheada por engano.
 */
import express from "express";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CACHE_API_PADRAO,
  CACHE_ASSET_HASH,
  CACHE_REVALIDAR,
  CACHE_SEM_HASH,
  cacheApiPadrao,
  cacheControlEstatico,
  opcoesStaticProducao,
} from "./cacheHttp";

describe("cacheControlEstatico", () => {
  it("asset com hash em /assets/ é imutável por 1 ano", () => {
    expect(cacheControlEstatico("/assets/index-AbC123xY.js")).toBe(CACHE_ASSET_HASH);
    expect(cacheControlEstatico("/var/www/dist/spa/assets/core-vendor-XyZ_9aBc.css")).toBe(
      CACHE_ASSET_HASH,
    );
  });

  it("HTML, manifest e service worker revalidam sempre", () => {
    expect(cacheControlEstatico("/index.html")).toBe(CACHE_REVALIDAR);
    expect(cacheControlEstatico("/offline.html")).toBe(CACHE_REVALIDAR);
    expect(cacheControlEstatico("/manifest.json")).toBe(CACHE_REVALIDAR);
    expect(cacheControlEstatico("/sw-lista2.js")).toBe(CACHE_REVALIDAR);
  });

  it("ícone sem hash tem cache curto com revalidação", () => {
    expect(cacheControlEstatico("/icon-192.png")).toBe(CACHE_SEM_HASH);
    expect(cacheControlEstatico("/icon-512.png")).toBe(CACHE_SEM_HASH);
  });

  it("sem hash ou fora de /assets/, nada ganha imutável", () => {
    expect(cacheControlEstatico("/assets/index.js")).toBe(CACHE_REVALIDAR);
    expect(cacheControlEstatico("/index-AbC123xY.js")).toBe(CACHE_REVALIDAR);
    expect(cacheControlEstatico("/robots.txt")).toBe(CACHE_REVALIDAR);
  });
});

describe("Express com as opções de produção", () => {
  let server: Server;
  let base: string;
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "cache-http-"));
    mkdirSync(path.join(dir, "assets"));
    writeFileSync(path.join(dir, "index.html"), "<html>home</html>");
    writeFileSync(path.join(dir, "assets", "index-AbC123xY.js"), "console.log(1)");
    writeFileSync(path.join(dir, "icon-192.png"), "png-de-mentira");

    const app = express();
    app.use("/api", cacheApiPadrao);
    app.get("/api/sem-cache-declarado", (_req, res) => res.json({ ok: true }));
    app.get("/api/publico", (_req, res) => {
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json({ ok: true });
    });
    app.use(express.static(dir, opcoesStaticProducao()));
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const endereco = server.address();
    if (!endereco || typeof endereco === "string") throw new Error("sem porta");
    base = `http://127.0.0.1:${endereco.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  });

  it("serve asset com hash como imutável", async () => {
    const resposta = await fetch(`${base}/assets/index-AbC123xY.js`);
    expect(resposta.headers.get("cache-control")).toBe(CACHE_ASSET_HASH);
  });

  it("serve HTML revalidando (no-cache + ETag para 304)", async () => {
    const resposta = await fetch(`${base}/index.html`);
    expect(resposta.headers.get("cache-control")).toBe(CACHE_REVALIDAR);
    expect(resposta.headers.get("etag")).toBeTruthy();
  });

  it("serve ícone sem hash com cache curto", async () => {
    const resposta = await fetch(`${base}/icon-192.png`);
    expect(resposta.headers.get("cache-control")).toBe(CACHE_SEM_HASH);
  });

  it("API sem cache declarado sai no-store", async () => {
    const resposta = await fetch(`${base}/api/sem-cache-declarado`);
    expect(resposta.headers.get("cache-control")).toBe(CACHE_API_PADRAO);
  });

  it("handler público sobrescreve o padrão da API", async () => {
    const resposta = await fetch(`${base}/api/publico`);
    expect(resposta.headers.get("cache-control")).toBe("public, max-age=60");
  });
});
