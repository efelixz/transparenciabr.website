import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  COMO_TRABALHAMOS_FAQ,
  ROTAS_NAO_INDEXAVEIS,
  ROTAS_PUBLICAS,
  artigoBlogJsonLd,
  faqJsonLd,
  montarRobotsTxt,
  montarSitemapXml,
  organizacaoJsonLd,
  resolverSeo,
  seoDetalheVotacao,
  seoFichaPolitico,
  seoMunicipio,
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

describe("check-up SEO/AEO 2026-12-13", () => {
  it("títulos e descrições únicos e dentro de tamanho exibível", () => {
    expect(new Set(ROTAS_PUBLICAS.map((r) => r.titulo)).size).toBe(ROTAS_PUBLICAS.length);
    expect(new Set(ROTAS_PUBLICAS.map((r) => r.descricao)).size).toBe(ROTAS_PUBLICAS.length);
    for (const rota of ROTAS_PUBLICAS) {
      expect(rota.titulo.length).toBeLessThanOrEqual(65);
      expect(rota.descricao.length).toBeGreaterThanOrEqual(80);
      expect(rota.descricao.length).toBeLessThanOrEqual(160);
    }
  });

  it("WebSite declara SearchAction para a busca real; Organization usa o logo quadrado", () => {
    const site = websiteJsonLd(SITE) as { potentialAction: { target: { urlTemplate: string } } };
    expect(site.potentialAction.target.urlTemplate).toBe(`${SITE}/explorar?q={search_term_string}`);
    expect(organizacaoJsonLd(SITE).logo).toBe(`${SITE}/icon-512.png`);
  });

  it("breadcrumb factual: rota estática, dinâmica e ausência em home/admin/404", () => {
    const estatica = breadcrumbJsonLd("/politicos", SITE) as { itemListElement: Array<{ name: string; item: string }> };
    expect(estatica.itemListElement.map((i) => i.name)).toEqual(["Início", "Políticos"]);
    const dinamica = breadcrumbJsonLd("/politicos/123", SITE) as { itemListElement: Array<{ name: string }> };
    expect(dinamica.itemListElement).toHaveLength(3);
    expect(breadcrumbJsonLd("/", SITE)).toBeNull();
    expect(breadcrumbJsonLd("/admin", SITE)).toBeNull();
    expect(breadcrumbJsonLd("/nao-existe", SITE)).toBeNull();
  });

  it("sitemap aceita entidades dinâmicas, recusa admin/API e não duplica", () => {
    const xml = montarSitemapXml([], SITE, [
      { caminho: "/politicos/123", lastmod: "2026-12-01T00:00:00.000Z" },
      { caminho: "/politicos/123" },
      { caminho: "/admin" },
      { caminho: "/api/politicos" },
      { caminho: "/municipio/sp/3550308", lastmod: "data-invalida" },
    ]);
    expect(xml.match(/politicos\/123/g)).toHaveLength(1);
    expect(xml).toContain("<lastmod>2026-12-01</lastmod>");
    expect(xml).not.toContain(`${SITE}/admin`);
    expect(xml).not.toContain(`${SITE}/api/`);
    expect(xml).toContain(`${SITE}/municipio/sp/3550308`);
    expect(xml).not.toContain("data-invalida");
  });

  it("título por entidade usa só o dado fornecido; sem nome cai no genérico", () => {
    const ficha = seoFichaPolitico({ nome: "Fulana de Tal", cargo: "Deputada Federal", partido: "ABC", uf: "SP" });
    expect(ficha.titulo).toContain("Fulana de Tal");
    expect(ficha.titulo).toContain("deputada federal");
    expect(ficha.descricao).toContain("(ABC/SP)");
    expect(seoFichaPolitico({}).titulo).toContain("Ficha do político");
    expect(seoFichaPolitico({ nome: "  " }).titulo).toContain("Ficha do político");
    expect(seoMunicipio({ nome: "São Paulo", uf: "sp" }).titulo).toContain("São Paulo (SP)");
    expect(seoDetalheVotacao({ titulo: "PL 123/2026", casa: "Câmara" }).descricao).toContain("na Câmara");
    expect(seoDetalheVotacao({}).titulo).toContain("Detalhe da votação");
  });

  it("robots aponta o llms.txt sem liberar admin/API", () => {
    const robots = montarRobotsTxt(SITE);
    expect(robots).toContain("/llms.txt");
    expect(robots).toContain("Disallow: /api/");
  });
});
