import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerBlogRoutes } from "./routes";

/**
 * Lista 5 · Rodada 3 — /robots.txt e /sitemap.xml servidos de verdade.
 * Sem banco neste ambiente, o sitemap cai no fallback: rotas públicas
 * presentes, posts ausentes (nunca o contrário, nunca admin/API).
 */
describe("rotas de descoberta (robots/sitemap)", () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express();
    registerBlogRoutes(app);
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("GET /robots.txt bloqueia admin/API e aponta o sitemap", async () => {
    const res = await fetch(`${base}/robots.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const texto = await res.text();
    expect(texto).toContain("Disallow: /admin");
    expect(texto).toContain("Disallow: /api/");
    expect(texto).toContain("Sitemap: https://transparenciabr.website/sitemap.xml");
  });

  it("GET /sitemap.xml traz as rotas públicas mesmo sem banco", async () => {
    const res = await fetch(`${base}/sitemap.xml`);
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("<loc>https://transparenciabr.website/</loc>");
    expect(xml).toContain("<loc>https://transparenciabr.website/politicos</loc>");
    expect(xml).toContain("<loc>https://transparenciabr.website/como-trabalhamos</loc>");
    expect(xml).toContain("<loc>https://transparenciabr.website/cobertura</loc>");
    expect(xml).toContain("<loc>https://transparenciabr.website/blog</loc>");
    expect(xml).not.toContain("/admin");
    expect(xml).not.toContain("/api/");
  });
});
