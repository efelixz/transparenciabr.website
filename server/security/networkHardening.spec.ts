// @vitest-environment node
/**
 * Regressões da auditoria de rede/coletores/headers/PWA.
 * Cada teste reproduz localmente um achado provado antes da correção
 * (servidor interno em 127.0.0.1, fetch stubado, Host forjado).
 */
import http from "node:http";
import { describe, expect, it, vi } from "vitest";
import { isPrivateOrReservedIp, isSafeRemoteImageUrl } from "./remoteImage";
import { parsePublicHttpsUrl } from "./safeUrl";
import { resolveHttpsRedirectTarget } from "./httpHardening";
import { officialRequest } from "../postgres/officialRequest";
import { assertSenadoServiceUrl, senadoClient } from "../legislative/senadoClient";
import { validateImageCandidate } from "../postgres/photoSearchPipeline";
import { collectBlogDrafts } from "../blog/collect";
import { respostaCacheavel } from "../lista2/rodada4/pwa";

const lookupPublico = async () => [{ address: "93.184.216.34", family: 4 }];

async function servidorInterno() {
  const hits: string[] = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url || "");
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ segredo: "interno" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("endereço inesperado");
  return { server, hits, base: `http://127.0.0.1:${address.port}` };
}

describe("SSRF: IPs embutidos e portas", () => {
  it("bloqueia NAT64/Teredo/6to4/ORCHID/documentação que embutem IPv4 privado", () => {
    for (const ip of [
      "64:ff9b::a9fe:a9fe", // NAT64 -> 169.254.169.254
      "64:ff9b:1::7f00:1",
      "2002:7f00:1::1", // 6to4 -> 127.0.0.1
      "2001:0:4136:e378:8000:63bf:3fff:fdd2", // Teredo
      "2001:db8::1",
      "100::1",
      "fec0::1",
      "198.51.100.1",
      "203.0.113.1",
    ]) {
      expect(isPrivateOrReservedIp(ip), ip).toBe(true);
    }
    expect(isPrivateOrReservedIp("2606:4700:4700::1111")).toBe(false);
    expect(isPrivateOrReservedIp("2002:808:808::1")).toBe(false); // 6to4 -> 8.8.8.8
  });

  it("imagem remota só em porta padrão do esquema", () => {
    expect(isSafeRemoteImageUrl("https://8.8.8.8:2379/v2/")).toBe(false);
    expect(isSafeRemoteImageUrl("http://example.com:8080/foto.jpg")).toBe(false);
    expect(isSafeRemoteImageUrl("https://example.com/foto.jpg")).toBe(true);
    expect(isSafeRemoteImageUrl("https://example.com:443/foto.jpg")).toBe(true);
  });

  it("URL oficial exige https público na porta 443", () => {
    expect(() => parsePublicHttpsUrl("http://dadosabertos.camara.leg.br/api")).toThrow();
    expect(() => parsePublicHttpsUrl("https://169.254.169.254/latest/meta-data/")).toThrow();
    expect(() => parsePublicHttpsUrl("https://user:pass@example.com/")).toThrow();
    expect(() => parsePublicHttpsUrl("https://example.com:8443/")).toThrow();
    expect(parsePublicHttpsUrl("https://dadosabertos.camara.leg.br/api/v2").hostname).toBe(
      "dadosabertos.camara.leg.br",
    );
  });
});

describe("SSRF: coletores não alcançam servidor interno", () => {
  it("senadoClient.getService recusa URL fora da allowlist sem tocar a rede", async () => {
    const { server, hits, base } = await servidorInterno();
    try {
      await expect(senadoClient.getService(`${base}/interno`)).rejects.toThrow(/allowlist/);
      await expect(
        senadoClient.getService("https://169.254.169.254/latest/meta-data/"),
      ).rejects.toThrow(/allowlist/);
      expect(hits).toEqual([]);
      expect(assertSenadoServiceUrl("https://legis.senado.leg.br/dadosabertos/materia/1")).toContain(
        "legis.senado.leg.br",
      );
    } finally {
      server.close();
    }
  });

  it("officialRequest recusa metadata e redirect para IP privado sem chamar fetch no destino", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://169.254.169.254/latest/meta-data/" },
      }),
    );
    await expect(
      officialRequest("https://169.254.169.254/latest/meta-data/", {}, { attempts: 1 }),
    ).rejects.toThrow();
    await expect(
      officialRequest("https://fonte.example/dados", {}, {
        attempts: 3,
        delayMs: 0,
        fetchImpl: fetchImpl as typeof fetch,
        lookupImpl: lookupPublico,
      }),
    ).rejects.toThrow(/privado|reservado/);
    // Só a primeira chamada (fonte pública); o destino do redirect nunca é buscado
    // e erro de validação não é retentado.
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("officialRequest corta corpo acima do teto durante a leitura", async () => {
    const fetchImpl = async () => new Response("x".repeat(10_000), { status: 200 });
    const response = await officialRequest("https://fonte.example/dados", {}, {
      attempts: 1,
      maxBytes: 1_000,
      fetchImpl: fetchImpl as typeof fetch,
      lookupImpl: lookupPublico,
    });
    await expect(response.text()).rejects.toThrow(/limite/);
  });

  it("foto candidata de índice externo apontando para loopback nunca é buscada", async () => {
    const { server, hits, base } = await servidorInterno();
    try {
      const result = await validateImageCandidate({
        imageUrl: `${base}/segredo.jpg`,
        sourcePage: null,
        title: "foto",
        sourceName: null,
        provider: "teste",
        rank: 0,
      });
      expect(result.ok).toBe(false);
      expect(hits).toEqual([]);
    } finally {
      server.close();
    }
  });

  it("feed RSS acima do teto é recusado e redirect para privado também", async () => {
    const source = {
      id: "teste",
      name: "Teste",
      kind: "oficial" as const,
      feedUrl: "https://feed.example/rss.xml",
      termsNote: "teste",
      enabled: true,
    };
    const grande = await collectBlogDrafts({
      dryRun: true,
      sources: [source],
      fetchImpl: async () => new Response("x".repeat(3_000_000), { status: 200 }),
      lookupImpl: lookupPublico,
    });
    expect(grande.collected).toBe(0);
    expect(grande.sourceErrors.teste).toMatch(/limite/);

    const redirectPrivado = await collectBlogDrafts({
      dryRun: true,
      sources: [source],
      fetchImpl: async () =>
        new Response(null, { status: 302, headers: { location: "https://127.0.0.1/admin" } }),
      lookupImpl: lookupPublico,
    });
    expect(redirectPrivado.collected).toBe(0);
    expect(redirectPrivado.sourceErrors.teste).toMatch(/privado|reservado/);
  });
});

describe("headers e redirect https", () => {
  it("Host forjado não vira open redirect; host do site redireciona", () => {
    const env = { SITE_URL: "https://transparenciabr.website", CORS_ORIGINS: "https://transparenciabr.website" };
    expect(resolveHttpsRedirectTarget("evil.example", "/alguma?x=1", env)).toBeNull();
    expect(resolveHttpsRedirectTarget("transparenciabr.website@evil.example", "/alguma", env)).toBeNull();
    expect(resolveHttpsRedirectTarget("transparenciabr.website", "/alguma?x=1", env)).toBe(
      "https://transparenciabr.website/alguma?x=1",
    );
    expect(resolveHttpsRedirectTarget("www.transparenciabr.website:80", "//evil.example/x", env)).toBe(
      "https://www.transparenciabr.website/",
    );
  });

  it("createServer emite headers de segurança e CORS fechado por padrão", async () => {
    const { createServer } = await import("../index");
    const app = createServer();
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("endereço inesperado");
      const base = `http://127.0.0.1:${address.port}`;
      const page = await fetch(`${base}/rota-inexistente`);
      expect(page.headers.get("x-frame-options")).toBe("SAMEORIGIN");
      expect(page.headers.get("x-content-type-options")).toBe("nosniff");
      expect(page.headers.get("referrer-policy")).toBe("no-referrer");
      expect(page.headers.get("permissions-policy")).toContain("camera=()");
      expect(page.headers.get("x-powered-by")).toBeNull();
      await page.text();

      const preflightMau = await fetch(`${base}/api/ping`, {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "GET" },
      });
      expect(preflightMau.headers.get("access-control-allow-origin")).toBeNull();
      expect(preflightMau.headers.get("access-control-allow-credentials")).toBeNull();
      await preflightMau.text();
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 60_000);
});

describe("PWA: resposta personalizada não entra em cache", () => {
  it("no-cache e Vary Cookie/Authorization/* ficam fora", () => {
    expect(respostaCacheavel({ status: 200, tipo: "basic", cacheControl: "public, max-age=31536000, immutable" })).toBe(true);
    expect(respostaCacheavel({ status: 200, tipo: "basic", cacheControl: "no-cache" })).toBe(false);
    expect(respostaCacheavel({ status: 200, tipo: "basic", vary: "Cookie" })).toBe(false);
    expect(respostaCacheavel({ status: 200, tipo: "basic", vary: "Authorization" })).toBe(false);
    expect(respostaCacheavel({ status: 200, tipo: "basic", vary: "*" })).toBe(false);
    expect(respostaCacheavel({ status: 200, tipo: "basic", vary: "Accept-Encoding" })).toBe(true);
  });
});
