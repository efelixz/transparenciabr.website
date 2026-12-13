import { beforeEach, describe, expect, it } from "vitest";
import { aplicarSeo } from "./seo";

function meta(seletor: string) {
  return document.head.querySelector(seletor)?.getAttribute("content");
}

describe("aplicarSeo", () => {
  beforeEach(() => {
    document.head.innerHTML = "";
    document.title = "";
  });

  it("rota pública: título, descrição, canonical, OG e Twitter da rota", () => {
    aplicarSeo("/politicos");
    expect(document.title).toContain("Políticos");
    expect(meta('meta[name="description"]')).toContain("deputados");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `${window.location.origin}/politicos`,
    );
    expect(meta('meta[property="og:url"]')).toBe(`${window.location.origin}/politicos`);
    expect(meta('meta[property="og:image"]')).toBe(`${window.location.origin}/icon-512.png`);
    expect(meta('meta[name="twitter:card"]')).toBe("summary");
    expect(meta('meta[name="robots"]')).toBe("index, follow");
  });

  it("admin é noindex e home emite Organization+WebSite; FAQ só em como-trabalhamos", () => {
    aplicarSeo("/admin");
    expect(meta('meta[name="robots"]')).toBe("noindex, nofollow");

    aplicarSeo("/");
    expect(document.head.querySelector('script[data-seo-jsonld="organizacao"]')).not.toBeNull();
    expect(document.head.querySelector('script[data-seo-jsonld="website"]')).not.toBeNull();
    expect(document.head.querySelector('script[data-seo-jsonld="faq"]')).toBeNull();

    aplicarSeo("/como-trabalhamos");
    const faq = document.head.querySelector('script[data-seo-jsonld="faq"]');
    expect(faq).not.toBeNull();
    expect(JSON.parse(faq!.textContent!)["@type"]).toBe("FAQPage");
    expect(document.head.querySelector('script[data-seo-jsonld="website"]')).toBeNull();
  });

  it("override de artigo troca título/descrição/tipo e limpa ao sair do post", () => {
    aplicarSeo("/blog/um-post", {
      titulo: "Um post — Blog TransparênciaBR",
      descricao: "Resumo do post",
      tipoOg: "article",
      jsonLdExtra: { "@context": "https://schema.org", "@type": "Article", headline: "Um post" },
    });
    expect(document.title).toBe("Um post — Blog TransparênciaBR");
    expect(meta('meta[property="og:type"]')).toBe("article");
    expect(document.head.querySelector('script[data-seo-jsonld="extra"]')).not.toBeNull();

    aplicarSeo("/blog");
    expect(document.head.querySelector('script[data-seo-jsonld="extra"]')).toBeNull();
    expect(meta('meta[property="og:type"]')).toBe("website");
  });
});
