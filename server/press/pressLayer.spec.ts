import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { PressLayerItem, PublicSpendingRecord } from "@shared/public-spending";
import * as pressLayer from "./pressLayer";
import {
  buildDivergenceNote,
  buildPressLayer,
  classifyPressClaim,
  countIndependentOrigins,
  dedupePressItems,
  extractAllegedAmount,
  formatBrlCents,
  mapPoliticianNewsRow,
  mapUltimasNoticiasItem,
  withDivergenceNote,
} from "./pressLayer";

const row = (overrides: Partial<Parameters<typeof mapPoliticianNewsRow>[0]> = {}) => ({
  title: "Deputado gastou R$ 80 mil com diárias em 2025",
  url: "https://exemplo.com.br/materia",
  publisher: "Jornal Exemplo",
  published_at: "2026-01-10T12:00:00Z",
  ...overrides,
});

const official: PublicSpendingRecord = {
  category: "diarias_viagens",
  isStructure: false,
  amountCents: 6_500_000,
  period: "2025",
  payerOrganization: "Câmara dos Deputados",
  description: "Diárias pagas no ano",
  sourceName: "Portal da Câmara",
  sourceUrl: "https://camara.leg.br/exemplo",
  collectedAt: "2026-01-15T00:00:00Z",
  limitation: null,
  recordCount: 12,
};

describe("classificação da alegação (regras transparentes, sem afirmar fato)", () => {
  it("classifica cada tipo a partir de título/resumo", () => {
    expect(classifyPressClaim("Viagem custou R$ 80 mil aos cofres")).toBe("custo_alegado");
    expect(classifyPressClaim("PF investiga contratos do gabinete")).toBe("investigacao");
    expect(classifyPressClaim("MPF denuncia deputado por desvio")).toBe("denuncia");
    expect(classifyPressClaim("Deputado vira réu em ação de improbidade administrativa")).toBe("processo");
    expect(classifyPressClaim("Justiça condena ex-prefeito a devolver recursos")).toBe("decisao");
    expect(classifyPressClaim("Deputado participa de audiência pública sobre saúde")).toBe("outro");
  });

  it("estágio processual vence custo: denúncia de gasto não vira custo alegado", () => {
    expect(
      classifyPressClaim("MP denuncia gasto de R$ 2 milhões com fretamento"),
    ).toBe("denuncia");
    expect(
      classifyPressClaim("Inquérito apura diárias de R$ 80 mil"),
    ).toBe("investigacao");
  });

  it("expõe os termos que casaram para auditoria da regra", () => {
    const result = pressLayer.classifyPressClaimDetailed("PF abre inquérito sobre contratos");
    expect(result.claimType).toBe("investigacao");
    expect(result.matchedTerms).toContain("inquerito");
  });
});

describe("extração conservadora de valor alegado", () => {
  it("extrai formatos explícitos em R$", () => {
    expect(extractAllegedAmount("Custou R$ 1.234.567,89 ao órgão").allegedAmountCents).toBe(123_456_789);
    expect(extractAllegedAmount("Gasto de R$ 1,2 milhão com eventos").allegedAmountCents).toBe(120_000_000);
    expect(extractAllegedAmount("Diárias de R$ 45 mil no ano").allegedAmountCents).toBe(4_500_000);
    expect(extractAllegedAmount("Contrato de R$ 2 bilhões").allegedAmountCents).toBe(200_000_000_000);
    expect(extractAllegedAmount("Reembolso de R$ 890,50").allegedAmountCents).toBe(89_050);
  });

  it("sem R$ explícito, nenhum número vira valor", () => {
    expect(extractAllegedAmount("Deputado fez 40 viagens em 2025").allegedAmountCents).toBeNull();
    expect(extractAllegedAmount("Gasto subiu 30% no ano").allegedAmountCents).toBeNull();
  });

  it("dois valores distintos = ambíguo = null (faixa ou total + parcela)", () => {
    expect(
      extractAllegedAmount("Custo entre R$ 80 mil e R$ 100 mil").allegedAmountCents,
    ).toBeNull();
    expect(
      extractAllegedAmount("Viagem de R$ 80 mil, com diária de R$ 2 mil").allegedAmountCents,
    ).toBeNull();
  });

  it("valor repetido idêntico conta uma vez", () => {
    expect(
      extractAllegedAmount("Gasto de R$ 80 mil", "O gasto de R$ 80 mil foi questionado.").allegedAmountCents,
    ).toBe(8_000_000);
  });

  it("período e cobertura só quando o texto diz, em trecho literal", () => {
    const withBoth = extractAllegedAmount(
      "Gastou R$ 80 mil com diárias em 2025, incluindo passagens e hospedagem",
    );
    expect(withBoth.allegedPeriod).toBe("em 2025");
    expect(withBoth.allegedCoverage).toContain("incluindo passagens");

    const bare = extractAllegedAmount("Gastou R$ 80 mil em viagem oficial");
    expect(bare.allegedPeriod).toBeNull();
    expect(bare.allegedCoverage).toBeNull();

    expect(extractAllegedAmount("Recebe R$ 10 mil por mês de verba").allegedPeriod).toBe("por mês");
  });
});

describe("deduplicação de republicação/sindicação", () => {
  it("20 cópias da mesma agência = 1 origem, republicationCount conta as cópias", () => {
    const copies = Array.from({ length: 20 }, (_, i) =>
      mapPoliticianNewsRow(
        row({
          title: "Câmara aprova projeto de transparência em votação simbólica",
          summary: "Texto da Agência Brasil republicado.",
          publisher: `Portal ${i + 1}`,
          url: `https://portal${i + 1}.exemplo.com.br/materia`,
          published_at: `2026-01-${String(10 + (i % 5)).padStart(2, "0")}T12:00:00Z`,
        }),
      )!,
    );
    const deduped = dedupePressItems(copies);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].republicationCount).toBe(20);
    expect(deduped[0].originKey).toContain("agencia:agencia-brasil:");
    expect(countIndependentOrigins(copies)).toBe(1);
  });

  it("título quase idêntico sem agência também é republicação; matéria distinta é outra origem", () => {
    const items = [
      mapPoliticianNewsRow(row({ publisher: "A" }))!,
      mapPoliticianNewsRow(row({ title: "Deputado gastou R$ 80 mil com diárias em 2025 - Portal B", publisher: "B", url: "https://b.exemplo.com.br/x" }))!,
      mapPoliticianNewsRow(row({ title: "Senado debate reforma tributária nesta semana", publisher: "C", url: "https://c.exemplo.com.br/y" }))!,
    ];
    expect(countIndependentOrigins(items)).toBe(2);
    const deduped = dedupePressItems(items);
    expect(deduped.find((i) => i.title.includes("diárias"))?.republicationCount).toBe(2);
  });

  it("mesma agência com títulos diferentes NÃO funde matérias distintas", () => {
    const items = [
      mapPoliticianNewsRow(row({ title: "Câmara aprova projeto de transparência", summary: "Agência Brasil", publisher: "A" }))!,
      mapPoliticianNewsRow(row({ title: "Senado vota marco fiscal em segundo turno", summary: "Agência Brasil", publisher: "B", url: "https://b.exemplo.com.br/z" }))!,
    ];
    expect(countIndependentOrigins(items)).toBe(2);
  });
});

describe("divergência imprensa x oficial, sem vencedor", () => {
  const press = mapPoliticianNewsRow(row())!; // alega R$ 80 mil em 2025

  it("mostra os dois lados rotulados e não promove a alegação", () => {
    const note = buildDivergenceNote(press, official);
    expect(note).toContain(formatBrlCents(8_000_000));
    expect(note).toContain(formatBrlCents(official.amountCents));
    expect(note).toContain("Jornal Exemplo");
    expect(note).toContain("Portal da Câmara");
    expect(note).toContain("não fato confirmado");
    expect(note).toContain("sem vencedor");
    // A soma dos dois lados nunca aparece.
    expect(note).not.toContain(formatBrlCents(8_000_000 + official.amountCents));

    const annotated = withDivergenceNote(press, official);
    expect(annotated.claimType).toBe(press.claimType);
    expect(annotated.allegedAmountCents).toBe(press.allegedAmountCents);
    expect(press.divergenceNote).toBeNull(); // original intacto
  });

  it("sem oficial, sem valor alegado, valores iguais ou ano divergente => sem nota", () => {
    expect(buildDivergenceNote(press, null)).toBeNull();
    const noAmount = mapPoliticianNewsRow(row({ title: "Deputado viaja para evento oficial" }))!;
    expect(buildDivergenceNote(noAmount, official)).toBeNull();
    expect(buildDivergenceNote(press, { ...official, amountCents: 8_000_000 })).toBeNull();
    expect(buildDivergenceNote(press, { ...official, period: "2024" })).toBeNull();
  });
});

describe("garantia de não-soma e separação de camadas", () => {
  it("nenhuma função exportada soma/totaliza valores alegados", () => {
    const exportNames = Object.keys(pressLayer);
    expect(exportNames.filter((name) => /total|sum|soma|aggregate/i.test(name))).toEqual([]);
    const source = readFileSync(join(process.cwd(), "server/press/pressLayer.ts"), "utf8");
    expect(source).not.toMatch(/allegedAmountCents\s*\+/);
    expect(source).not.toMatch(/\+\s*\w*\.?allegedAmountCents/);
    expect(source).not.toMatch(/\.reduce\(/);
  });

  it("item de imprensa não carrega campos da camada oficial", () => {
    const item = mapPoliticianNewsRow(row())! as unknown as Record<string, unknown>;
    expect(item).not.toHaveProperty("amountCents");
    expect(item).not.toHaveProperty("sourceName");
    expect(item).not.toHaveProperty("category");
    expect(item.allegedAmountCents).toBe(8_000_000);
  });

  it("buildPressLayer devolve itens individuais e contagem de origens, sem total", () => {
    const { press, pressIndependentOrigins } = buildPressLayer([
      row(),
      row({ title: "Outra viagem custou R$ 30 mil", url: "https://exemplo.com.br/outra" }),
    ]);
    expect(press).toHaveLength(2);
    expect(pressIndependentOrigins).toBe(2);
    expect(press.map((i) => i.allegedAmountCents)).toEqual([8_000_000, 3_000_000]);
  });
});

describe("mapeamento politician_news -> PressLayerItem", () => {
  it("preserva veículo, data e link como coletados", () => {
    const item = mapPoliticianNewsRow(row())!;
    expect(item.publisher).toBe("Jornal Exemplo");
    expect(item.url).toBe("https://exemplo.com.br/materia");
    expect(item.publishedAt).toBe("2026-01-10T12:00:00Z");
    expect(item.claimType).toBe("custo_alegado");
    expect(item.republicationCount).toBe(1);
    expect(item.divergenceNote).toBeNull();
  });

  it("status processual e contraditório só quando o texto traz; senão null", () => {
    const bare = mapPoliticianNewsRow(row())!;
    expect(bare.proceduralStatus).toBeNull();
    expect(bare.responseNote).toBeNull();

    const rich = mapPoliticianNewsRow(
      row({
        title: "Inquérito apura diárias de deputado",
        summary:
          "O inquérito tramita na Polícia Federal desde março. Procurada, a assessoria negou irregularidade e afirmou que as viagens foram oficiais.",
      }),
    )!;
    expect(rich.proceduralStatus).toContain("inquérito tramita");
    expect(rich.responseNote).toContain("negou irregularidade");
  });

  it("sem título ou sem link não inventa matéria; data inválida vira null", () => {
    expect(mapPoliticianNewsRow(row({ title: null }))).toBeNull();
    expect(mapPoliticianNewsRow(row({ url: "  " }))).toBeNull();
    expect(mapPoliticianNewsRow(row({ published_at: "não é data" }))!.publishedAt).toBeNull();
    expect(mapPoliticianNewsRow(row({ publisher: null }))!.publisher).toBe(
      "Veículo não informado na coleta",
    );
  });

  it("sentimento/relevância da coleta não viram classificação nem campo", () => {
    const item = mapPoliticianNewsRow(
      row({ sentiment: "negativo", relevance_score: 0.99, source_type: "rss" }),
    )! as unknown as Record<string, unknown>;
    expect(item).not.toHaveProperty("sentiment");
    expect(item).not.toHaveProperty("relevance_score");
    expect(item.claimType).toBe("custo_alegado");
  });

  it("ultimasNoticias usa o mesmo mapeamento, sem nova coleta", () => {
    const item: PressLayerItem | null = mapUltimasNoticiasItem({
      title: "PF investiga contratos do gabinete",
      link: "https://exemplo.com.br/pf",
      source: "Portal Exemplo",
      publishedAt: null,
    });
    expect(item?.claimType).toBe("investigacao");
    expect(item?.publisher).toBe("Portal Exemplo");
    expect(item?.publishedAt).toBeNull();
  });
});
