// @vitest-environment node
import { describe, expect, it } from "vitest";
import { countsFromEconomySummary, resolveEconomyIntervalMs } from "./worker";
import { countsFromAnpRodada, type RelatorioArquivoAnp } from "../local/combustivelImportador";
import { countsFromBlogReport } from "../blog/collect";

describe("economia: intervalo e contagens do relatório", () => {
  it("intervalo padrão 15 min, configurável com piso de 1 min e teto de 24h", () => {
    expect(resolveEconomyIntervalMs({})).toBe(15 * 60 * 1000);
    expect(resolveEconomyIntervalMs({ ECONOMY_INTERVAL_MS: "3600000" })).toBe(3_600_000);
    expect(resolveEconomyIntervalMs({ ECONOMY_INTERVAL_MS: "1000" })).toBe(60_000);
    expect(resolveEconomyIntervalMs({ ECONOMY_INTERVAL_MS: "abc" })).toBe(15 * 60 * 1000);
  });

  it("falha de fonte vira rejeitada (rodada partial), sem inventar inserção", () => {
    expect(
      countsFromEconomySummary({
        seriesChecked: 10,
        seriesUpdated: 9,
        seriesFailed: 1,
        skippedFresh: false,
      }),
    ).toEqual({ rowsRead: 10, rowsInserted: 0, rowsUpdated: 9, rowsRejected: 1 });
  });
});

describe("ANP: contagens do relatório da rodada semanal", () => {
  const arquivo = (over: Partial<RelatorioArquivoAnp>): RelatorioArquivoAnp => ({
    arquivoUrl: "https://exemplo.invalid/anp.csv",
    sha256: null,
    bytes: null,
    linhasLidas: null,
    linhasDescartadas: null,
    agregados: null,
    agregadosCasados: null,
    naoCasados: [],
    status: "ok",
    erro: null,
    gravados: 0,
    ...over,
  });

  it("soma lidas/gravados; rejeitadas = descartadas + não casados + arquivo que falhou", () => {
    const counts = countsFromAnpRodada({
      arquivos: [
        arquivo({ linhasLidas: 1000, linhasDescartadas: 5, gravados: 300, naoCasados: [{}, {}] as never[] }),
        arquivo({ status: "erro", erro: "HTTP 503" }),
      ],
    });
    expect(counts).toEqual({
      rowsRead: 1000,
      rowsInserted: 0,
      rowsUpdated: 300,
      rowsRejected: 5 + 2 + 1,
    });
  });
});

describe("blog: contagens do relatório de coleta (gate editorial intacto)", () => {
  it("rascunho criado = inserido; fonte que falhou conta como rejeição", () => {
    expect(
      countsFromBlogReport({
        collected: 40,
        deduplicated: 5,
        rejected: 3,
        draftsCreated: 7,
        rejectionReasons: {},
        sourceErrors: { fonte_x: "HTTP 500" },
      }),
    ).toEqual({ rowsRead: 40, rowsInserted: 7, rowsUpdated: 0, rowsRejected: 4 });
  });
});
