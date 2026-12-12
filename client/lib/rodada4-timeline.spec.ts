import { describe, expect, it } from "vitest";
import { buildTimeline, normalizeTimelineDate } from "./rodada4-timeline";

const base = [
  { kind: "eleicao" as const, title: "Eleita deputada federal", date: "2022-10-02", source: { name: "TSE" } },
  { kind: "cargo" as const, title: "Posse como deputada federal", date: "2023-02-01", source: { name: "Câmara dos Deputados" } },
  { kind: "voto" as const, title: "Votou Sim na PEC de exemplo", date: "2024-03-12", source: { name: "Câmara dos Deputados" } },
  { kind: "noticia" as const, title: "Reportagem sobre a votação", date: "2024-03-13", source: { name: "Veículo de exemplo" } },
];

describe("buildTimeline", () => {
  it("ordena do mais recente para o mais antigo e rotula notícia como camada separada", () => {
    const result = buildTimeline(base);
    expect(result.events.map((e) => e.kind)).toEqual(["noticia", "voto", "cargo", "eleicao"]);
    expect(result.events[0].layer).toBe("noticia");
    expect(result.counts).toEqual({ oficial: 3, noticia: 1 });
    expect(result.events[1].dateLabel).toBe("12 de março de 2024");
  });

  it("deduplica mantendo a ocorrência com mais detalhe", () => {
    const result = buildTimeline([
      ...base,
      { kind: "voto" as const, title: "Votou Sim na PEC de exemplo", date: "2024-03-12", description: "Detalhe da fonte.", source: { name: "Câmara dos Deputados", url: "https://www.camara.leg.br" } },
    ]);
    expect(result.duplicatesRemoved).toBe(1);
    expect(result.events.find((e) => e.kind === "voto")?.description).toBe("Detalhe da fonte.");
  });

  it("rejeita fato sem fonte e nunca estima data ausente/inválida", () => {
    const result = buildTimeline([
      { kind: "processo" as const, title: "Processo sem fonte", date: "2024-01-01", source: { name: " " } },
      { kind: "cargo" as const, title: "Cargo sem data na fonte", date: null, source: { name: "TSE" } },
      { kind: "cargo" as const, title: "Data impossível", date: "2024-02-31", source: { name: "TSE" } },
    ]);
    expect(result.rejected).toHaveLength(1);
    expect(result.events).toHaveLength(0);
    expect(result.semData.map((e) => e.title).sort()).toEqual(["Cargo sem data na fonte", "Data impossível"]);
    expect(result.semData[0].dateLabel).toBe("Data não informada pela fonte");
  });

  it("pode excluir notícias da cronologia sem perder a contagem", () => {
    const result = buildTimeline(base, { includeNews: false });
    expect(result.events.some((e) => e.layer === "noticia")).toBe(false);
    expect(result.counts.noticia).toBe(1);
  });

  it("normalizeTimelineDate só aceita datas reais", () => {
    expect(normalizeTimelineDate("2024-02-29T10:00:00Z")).toBe("2024-02-29");
    expect(normalizeTimelineDate("12/03/2024")).toBeNull();
    expect(normalizeTimelineDate(undefined)).toBeNull();
  });
});
