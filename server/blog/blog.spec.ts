import { describe, expect, it } from "vitest";
import {
  buildBlogRss,
  buildDraft,
  buildSitemap,
  deduplicateItems,
  parseFeed,
  publishPost,
  validatePublishable,
  type RawFeedItem,
} from "./core";
import { collectBlogDrafts } from "./collect";
import { BLOG_SOURCES } from "./sources";

const source = BLOG_SOURCES[0];
const item = (overrides: Partial<RawFeedItem> = {}): RawFeedItem => ({
  title: "Câmara aprova projeto de lei do orçamento",
  link: "https://agenciabrasil.ebc.com.br/politica/noticia/2026-12/exemplo",
  description:
    "O plenário aprovou o texto por 300 votos. O valor previsto é de R$ 10 bilhões para 2027.",
  publishedAt: "2026-12-13T10:00:00.000Z",
  guid: "1",
  ...overrides,
});

describe("blog automatizado", () => {
  it("parseia RSS e descarta item sem título ou link https", () => {
    const xml = `<rss><channel>
      <item><title>Senado vota PEC</title><link>https://exemplo.gov.br/a</link>
      <description>Texto &amp; contexto</description><pubDate>Sun, 13 Dec 2026 10:00:00 GMT</pubDate></item>
      <item><title>Sem link seguro</title><link>http://exemplo.com/b</link></item>
    </channel></rss>`;
    const items = parseFeed(xml);
    expect(items).toHaveLength(1);
    expect(items[0].description).toContain("Texto & contexto");
  });

  it("deduplica republicação: mesma história conta uma origem", () => {
    const copies = Array.from({ length: 20 }, (_, index) =>
      item({ link: `https://veiculo${index}.example/noticia?utm_source=x` }),
    );
    const { kept, removed } = deduplicateItems(copies);
    expect(kept).toHaveLength(1);
    expect(removed).toBe(19);
  });

  it("rascunho nasce em revisão, com atribuição e número só da fonte", () => {
    const draft = buildDraft({ item: item(), source, collectedAt: "2026-12-13T12:00:00.000Z" });
    expect(draft).not.toBeNull();
    expect(draft!.status).toBe("em_revisao");
    expect(draft!.summaryIsAutomatic).toBe(true);
    expect(draft!.sources[0].sourceName).toContain("Agência Brasil");
    expect(draft!.numbers.length).toBeGreaterThan(0);
    expect(draft!.numbers.every((claim) => claim.sourceUrl === item().link)).toBe(true);
    // Nenhum número fora da fonte: todo dígito do resumo veio da descrição.
    expect(draft!.summary).not.toContain("999");
  });

  it("gate bloqueia publicar sem revisor e libera com revisão registrada", () => {
    const draft = buildDraft({ item: item(), source, collectedAt: "2026-12-13T12:00:00.000Z" })!;
    expect(validatePublishable(draft)).toContain("sem revisor editorial registrado");
    const published = publishPost(draft, "revisor-1", "2026-12-13T13:00:00.000Z");
    expect(published.status).toBe("publicado");
    expect(published.reviewerId).toBe("revisor-1");
  });

  it("gate bloqueia número sem fonte correspondente", () => {
    const draft = buildDraft({ item: item(), source, collectedAt: "2026-12-13T12:00:00.000Z" })!;
    const tampered = {
      ...draft,
      reviewerId: "revisor-1",
      reviewedAt: "2026-12-13T13:00:00.000Z",
      numbers: [{ excerpt: "R$ 999 bilhões inventados", sourceUrl: "https://outra.example/x" }],
    };
    expect(validatePublishable(tampered)).toContain("número sem fonte correspondente");
  });

  it("monitoramento rotula presunção de inocência", () => {
    const draft = buildDraft({
      item: item({
        title: "Polícia Federal abre investigação sobre fraude em contratos",
        description: "A investigação apura desvio de recursos. Ninguém foi condenado.",
      }),
      source,
      collectedAt: "2026-12-13T12:00:00.000Z",
    })!;
    expect(draft.category).toBe("escandalos-monitoramento");
    expect(draft.inferences.join(" ")).toContain("presunção de inocência");
  });

  it("RSS e sitemap só incluem publicados e escapam XML", () => {
    const draft = buildDraft({ item: item(), source, collectedAt: "2026-12-13T12:00:00.000Z" })!;
    const published = publishPost(draft, "revisor-1", "2026-12-13T13:00:00.000Z");
    const rss = buildBlogRss([published, draft], "https://transparenciabr.website");
    expect(rss).toContain("<rss version=\"2.0\">");
    expect(rss.match(/<item>/g)).toHaveLength(1);
    const sitemap = buildSitemap([published], "https://transparenciabr.website");
    expect(sitemap).toContain(`/blog/${published.slug}`);
  });

  it("coleta dry-run deduplica, limita e relata rejeições sem gravar", async () => {
    const titles = [
      "Câmara aprova projeto de lei do orçamento anual",
      "Senado vota PEC da reforma tributária ampla",
      "IBGE divulga inflação oficial do mês passado",
      "Prefeitura anuncia licitação de transporte público municipal",
      "Banco Central mantém taxa Selic em reunião ordinária",
    ];
    const xml = `<rss><channel>${titles.map((title, index) =>
      `<item><title>${title}</title>` +
      `<link>https://agenciabrasil.ebc.com.br/politica/noticia/${index}</link>` +
      `<description>Texto da matéria ${index} com contexto suficiente.</description></item>`,
    ).join("")}</channel></rss>`;
    const report = await collectBlogDrafts({
      dryRun: true,
      maxDraftsPerRun: 2,
      sources: [source],
      fetchImpl: async () => new Response(xml, { status: 200 }),
      lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
      now: () => new Date("2026-12-13T12:00:00.000Z"),
    });
    expect(report.collected).toBe(5);
    expect(report.draftsCreated).toBeLessThanOrEqual(2);
    expect(report.rejected).toBeGreaterThan(0);
  });

  it("fonte desligada não é coletada", async () => {
    const disabled = BLOG_SOURCES.filter((entry) => !entry.enabled);
    expect(disabled.length).toBeGreaterThan(0);
    const report = await collectBlogDrafts({
      dryRun: true,
      sources: disabled,
      fetchImpl: async () => {
        throw new Error("não deveria buscar fonte desligada");
      },
    });
    expect(report.collected).toBe(0);
    expect(report.sourceErrors).toEqual({});
  });

  it("feed sem fechamento não trava em regex quadrática (ReDoS)", () => {
    const xml = "<item>".repeat(20_000) + "x".repeat(200_000);
    const inicio = Date.now();
    expect(parseFeed(xml)).toEqual([]);
    expect(Date.now() - inicio).toBeLessThan(1000);
  });

  it("link com credenciais embutidas é descartado", () => {
    const xml = `<rss><channel><item><title>Política orçamento</title><link>https://user:pass@exemplo.com/x</link><description>Texto.</description></item></channel></rss>`;
    expect(parseFeed(xml)).toEqual([]);
  });
});
