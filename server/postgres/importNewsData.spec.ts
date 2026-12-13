import { describe, expect, it } from "vitest";
import { parseGoogleNewsRss } from "./importNewsData";
import { synthesizePoliticianDetail } from "./politicianDetailSynthesis";

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Deputado &amp; ministro debatem pauta - Veículo X</title>
<link>https://news.google.com/rss/articles/abc</link>
<pubDate>Sat, 13 Dec 2026 12:00:00 GMT</pubDate>
<source url="https://veiculo.example">Veículo X</source></item>
<item><title>Sem link seguro</title><link>http://inseguro.example/a</link></item>
<item><title><![CDATA[Segunda matéria]]></title>
<link>https://news.google.com/rss/articles/def</link>
<source>Veículo Y</source></item>
</channel></rss>`;

describe("coleta de notícias do perfil", () => {
  it("parseia o RSS do Google Notícias e descarta link não-https", () => {
    const articles = parseGoogleNewsRss(RSS);
    expect(articles).toHaveLength(2);
    expect(articles[0]).toMatchObject({
      title: "Deputado & ministro debatem pauta - Veículo X",
      publisher: "Veículo X",
      publishedAt: "2026-12-13T12:00:00.000Z",
    });
    expect(articles[1].publishedAt).toBeNull();
  });

  it("latest_news_json com publisher/published_at não vira 'fonte não identificada'", () => {
    const detail = synthesizePoliticianDetail({
      slug: "teste",
      display_name: "Teste",
      latest_news_json: [
        {
          title: "Matéria",
          url: "https://veiculo.example/materia",
          publisher: "Veículo X",
          published_at: "2026-12-13T12:00:00.000Z",
        },
      ],
    } as any);
    expect(detail.ultimasNoticias).toEqual([
      {
        title: "Matéria",
        link: "https://veiculo.example/materia",
        source: "Veículo X",
        publishedAt: "2026-12-13T12:00:00.000Z",
      },
    ]);
  });
});
