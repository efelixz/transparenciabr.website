// @vitest-environment node
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decidirCache, decidirRegistroPwa, medirOrcamento, ORCAMENTO_PWA, respostaCacheavel } from "./pwa";

const ORIGEM = "https://transparenciabr.website";
const decidir = (url: string, extra: Partial<Parameters<typeof decidirCache>[0]> = {}) =>
  decidirCache({ url, origem: ORIGEM, ...extra }).estrategia;

describe("PWA leve/offline — política de cache (item 19)", () => {
  it("API, conta e sessão NUNCA entram em cache", () => {
    expect(decidir("/api/politicos")).toBe("network-only");
    expect(decidir("/api/lista2/rodada4/meio-ambiente?uf=SP")).toBe("network-only");
    expect(decidir("/login")).toBe("network-only");
    expect(decidir("/perfil")).toBe("network-only");
    expect(decidir("/admin/backfill")).toBe("network-only");
  });

  it("só GET e só mesma origem", () => {
    expect(decidir("/assets/index-abc.js", { metodo: "POST" })).toBe("network-only");
    expect(decidir("https://fonts.googleapis.com/css2?family=X")).toBe("network-only");
    expect(decidir("https://outro-site.exemplo/assets/x.js")).toBe("network-only");
  });

  it("navegação é network-first com offline; asset com hash é cache-first", () => {
    expect(decidir("/politicos", { modo: "navigate" })).toBe("network-first-offline");
    expect(decidir("/assets/index-abc123.js")).toBe("cache-first");
    expect(decidir("/manifest.json")).toBe("stale-while-revalidate");
    expect(decidir("/offline.html")).toBe("stale-while-revalidate");
    expect(decidir("/qualquer-outra-coisa.png")).toBe("network-only");
  });

  it("resposta com cookie ou private/no-store nunca é guardada", () => {
    expect(respostaCacheavel({ status: 200, tipo: "basic" })).toBe(true);
    expect(respostaCacheavel({ status: 200, tipo: "basic", temSetCookie: true })).toBe(false);
    expect(respostaCacheavel({ status: 200, tipo: "basic", cacheControl: "private, max-age=0" })).toBe(false);
    expect(respostaCacheavel({ status: 200, tipo: "basic", cacheControl: "no-store" })).toBe(false);
    expect(respostaCacheavel({ status: 500, tipo: "basic" })).toBe(false);
    expect(respostaCacheavel({ status: 200, tipo: "opaque" })).toBe(false);
  });

  it("registro só em HTTPS ou localhost, com suporte do navegador", () => {
    expect(decidirRegistroPwa({ protocolo: "https:", hostname: "transparenciabr.website", temServiceWorker: true }).registrar).toBe(true);
    expect(decidirRegistroPwa({ protocolo: "http:", hostname: "transparenciabr.website", temServiceWorker: true }).registrar).toBe(false);
    expect(decidirRegistroPwa({ protocolo: "http:", hostname: "localhost", temServiceWorker: true }).registrar).toBe(true);
    expect(decidirRegistroPwa({ protocolo: "https:", hostname: "transparenciabr.website", temServiceWorker: false }).registrar).toBe(false);
  });

  it("orçamento: precache medido nos arquivos reais fica dentro do limite", () => {
    const raiz = path.resolve(import.meta.dirname, "../../..");
    const tamanhos: Record<string, number> = {};
    for (const caminho of ORCAMENTO_PWA.precache) {
      tamanhos[caminho] = statSync(path.join(raiz, "public", caminho)).size;
    }
    const medido = medirOrcamento(tamanhos);
    expect(medido.excedentes).toEqual([]);
    expect(medido.dentroDoOrcamento).toBe(true);
    expect(medido.totalPrecacheBytes).toBeLessThanOrEqual(ORCAMENTO_PWA.precacheMaxBytes);

    const swBytes = statSync(path.join(raiz, "public/sw-lista2.js")).size;
    const offlineBytes = statSync(path.join(raiz, "public/offline.html")).size;
    expect(swBytes).toBeLessThanOrEqual(ORCAMENTO_PWA.serviceWorkerMaxBytes);
    expect(offlineBytes).toBeLessThanOrEqual(ORCAMENTO_PWA.paginaOfflineMaxBytes);
  });

  it("service worker espelha a política: sem cache de /api/, com offline e limpeza própria", () => {
    const raiz = path.resolve(import.meta.dirname, "../../..");
    const sw = readFileSync(path.join(raiz, "public/sw-lista2.js"), "utf8");
    expect(sw).toContain('"/api/"');
    expect(sw).toContain("/offline.html");
    expect(sw).toContain("transparenciabr-lista2-");
    expect(sw).not.toMatch(/cache\.put\([^)]*api/);
    const offline = readFileSync(path.join(raiz, "public/offline.html"), "utf8");
    expect(offline).toMatch(/sem conexão/i);
    expect(offline).toMatch(/número velho como se fosse atual/i);
  });
});
