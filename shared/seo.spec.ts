import { describe, expect, it } from "vitest";
import {
  COMO_TRABALHAMOS_FAQ,
  ROTAS_NAO_INDEXAVEIS,
  ROTAS_PUBLICAS,
  artigoBlogJsonLd,
  faqJsonLd,
  montarRobotsTxt,
  montarSitemapXml,
  organizacaoJsonLd,
  resolverSeo,
  urlCanonica,
  websiteJsonLd,
} from "./seo";

const SITE = "https://transparenciabr.website";

describe("rotas públicas e meta por rota", () => {
  it("toda rota pública tem título e descrição próprios, sem duplicar caminho", () => {
    const caminhos = ROTAS_PUBLICAS.map((r) => r.path);
    expect(new Set(caminhos).size).toBe(caminhos.length);
    for (const rota of ROTAS_PUBLICAS) {
      expect(rota.titulo.length).toBeGreaterThan(10);
      expect(rota.descricao.length).toBeGreaterThan(40);
      expect(rota.titulo).toContain("TransparênciaBR");
    }
    expect(caminhos).toContain("/como-trabalhamos");
    expect(caminhos).toContain("/cobertura");
  });

  it("nenhuma rota de conta/admin é pública indexável", () => {
    for (const rota of ROTAS_NAO_INDEXAVEIS) {
      expect(ROTAS_PUBLICAS.map((r) => r.path)).not.toContain(rota);
      expect(resolverSeo(rota).indexavel).toBe(false);
      expect(resolverSeo(`${rota}/sub`).indexavel).toBe(false);
    }
  });

  it("alias /votacao canonicaliza para /votacoes; barra final normaliza", () => {
    expect(resolverSeo("/votacao").caminhoCanonico).toBe("/votacoes");
    expect(resolverSeo("/politicos/").caminhoCanonico).toBe("/politicos");
    expect(urlCanonica("/")).toBe(`${SITE}/`);
    expect(urlCanonica("/blog")).toBe(`${SITE}/blog`);
  });

  it("rotas dinâmicas públicas são indexáveis; 404 é noindex", () => {
    expect(resolverSeo("/politicos/fulano").indexavel).toBe(true);
    expect(resolverSeo("/blog/um-post").tipoOg).toBe("article");
    expect(resolverSeo("/municipio/sp/3550308").indexavel).toBe(true);
    expect(resolverSeo("/nao-existe").indexavel).toBe(false);
  });
});

describe("sitemap e robots", () => {
  it("sitemap inclui todas as rotas públicas e nenhum admin/API/conta", () => {
    const xml = montarSitemapXml([], SITE);
    for (const rota of ROTAS_PUBLICAS) expect(xml).toContain(`<loc>${urlCanonica(rota.path, SITE)}</loc>`);
    for (const proibida of [...ROTAS_NAO_INDEXAVEIS, "/api/", "/votacao<"]) {
      expect(xml).not.toContain(`${SITE}${proibida}`);
    }
    // Sem post, nenhum lastmod inventado para página estática.
    expect(xml).not.toContain("<lastmod>");
  });

  it("sitemap só inclui post publicado, com lastmod da data real", () => {
    const xml = montarSitemapXml(
      [
        { slug: "publicado", status: "publicado", publishedAt: "2026-12-13T13:00:00.000Z", updatedAt: "2026-12-14T10:00:00.000Z" },
        { slug: "rascunho", status: "rascunho", publishedAt: null },
        { slug: "em-revisao", status: "em_revisao", publishedAt: null },
      ],
      SITE,
    );
    expect(xml).toContain(`${SITE}/blog/publicado`);
    expect(xml).toContain("<lastmod>2026-12-14</lastmod>");
    expect(xml).not.toContain("rascunho");
    expect(xml).not.toContain("em-revisao");
  });

  it("robots bloqueia admin/API/conta, libera público e aponta o sitemap", () => {
    const robots = montarRobotsTxt(SITE);
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    for (const rota of ROTAS_NAO_INDEXAVEIS) expect(robots).toContain(`Disallow: ${rota}`);
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(robots).not.toContain("Disallow: /blog");
    expect(robots).not.toContain("Disallow: /politicos");
  });
});

describe("dados estruturados sem inventar avaliação", () => {
  it("Organization e WebSite não declaram rating, telefone nem endereço", () => {
    for (const schema of [organizacaoJsonLd(SITE), websiteJsonLd(SITE)]) {
      const texto = JSON.stringify(schema);
      expect(texto).not.toContain("aggregateRating");
      expect(texto).not.toContain("telephone");
      expect(texto).not.toContain("address");
      expect(texto).not.toMatch(/[\w.]+@[\w.]+/);
    }
    expect(organizacaoJsonLd(SITE)["@type"]).toBe("Organization");
    expect(websiteJsonLd(SITE)["@type"]).toBe("WebSite");
  });

  it("Article só para publicado, datas só reais, fontes só https", () => {
    expect(artigoBlogJsonLd({ slug: "x", title: "T", summary: "S", status: "rascunho" }, SITE)).toBeNull();
    const artigo = artigoBlogJsonLd(
      {
        slug: "post",
        title: "Título",
        summary: "Resumo",
        status: "publicado",
        publishedAt: "2026-12-13T13:00:00.000Z",
        sources: [{ url: "https://agenciabrasil.ebc.com.br/x" }, { url: "javascript:alert(1)" }],
      },
      SITE,
    );
    expect(artigo?.["@type"]).toBe("Article");
    expect(artigo?.datePublished).toBe("2026-12-13T13:00:00.000Z");
    expect(artigo?.dateModified).toBeUndefined();
    expect(artigo?.isBasedOn).toEqual(["https://agenciabrasil.ebc.com.br/x"]);
    expect(JSON.stringify(artigo)).not.toContain("aggregateRating");
  });

  it("FAQPage reflete exatamente o texto visível da página", () => {
    const faq = faqJsonLd();
    const entidades = faq.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;
    expect(entidades).toHaveLength(COMO_TRABALHAMOS_FAQ.length);
    expect(entidades[0].name).toBe(COMO_TRABALHAMOS_FAQ[0].pergunta);
    expect(entidades[0].acceptedAnswer.text).toBe(COMO_TRABALHAMOS_FAQ[0].resposta);
  });
});
