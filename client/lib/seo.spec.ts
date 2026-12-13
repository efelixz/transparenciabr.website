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
    // Canonical sempre no domínio de produção, mesmo fora dele (preview/local).
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://transparenciabr.website/politicos",
    );
    expect(meta('meta[property="og:url"]')).toBe("https://transparenciabr.website/politicos");
    expect(meta('meta[property="og:image"]')).toBe("https://transparenciabr.website/og-image.png");
    expect(meta('meta[property="og:image:width"]')).toBe("1200");
    expect(meta('meta[property="og:image:height"]')).toBe("630");
    expect(meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(meta('meta[name="robots"]')).toBe("index, follow");
  });

  it("admin é noindex e home emite Organization+WebSite; FAQ só em como-trabalhamos", () => {
    aplicarSeo("/admin");
    expect(meta('meta[name="robots"]')).toBe("noindex, nofollow");

    aplicarSeo("/");
    expect(document.head.querySelector('script[data-seo-jsonld="organizacao"]')).not.toBeNull();
    expect(document.head.querySelector('script[data-seo-jsonld="website"]')).not.toBeNull();
    expect(document.head.querySelector('script[data-seo-jsonld="faq"]')).toBeNull();

    // Breadcrumb factual fora da home; home não emite.
    expect(document.head.querySelector('script[data-seo-jsonld="breadcrumb"]')).toBeNull();
    aplicarSeo("/politicos");
    const breadcrumb = document.head.querySelector('script[data-seo-jsonld="breadcrumb"]');
    expect(JSON.parse(breadcrumb!.textContent!)["@type"]).toBe("BreadcrumbList");

    aplicarSeo("/como-trabalhamos");
    const faq = document.head.querySelector('script[data-seo-jsonld="faq"]');
    expect(faq).not.toBeNull();
    expect(JSON.parse(faq!.textContent!)["@type"]).toBe("FAQPage");
    expect(document.head.querySelector('script[data-seo-jsonld="website"]')).toBeNull();
  });

  it("nomeFolha vira a folha do BreadcrumbList na rota dinâmica", () => {
    aplicarSeo("/politicos/fulana-ficticia", { titulo: "Fulana Fictícia — TransparênciaBR", nomeFolha: "Fulana Fictícia" });
    const breadcrumb = JSON.parse(document.head.querySelector('script[data-seo-jsonld="breadcrumb"]')!.textContent!);
    expect(breadcrumb.itemListElement.at(-1).name).toBe("Fulana Fictícia");
    expect(breadcrumb.itemListElement.at(-1).item).toBe("https://transparenciabr.website/politicos/fulana-ficticia");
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
