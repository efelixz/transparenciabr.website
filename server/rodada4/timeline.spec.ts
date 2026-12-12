// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildPersonTimeline } from "./timeline";

describe("buildPersonTimeline", () => {
  it("agrega blocos, separa notícia e lista lacunas", () => {
    const result = buildPersonTimeline({
      cargos: [{ title: "Deputada federal", startDate: "2023-02-01", sourceName: "Câmara dos Deputados" }],
      votosMarcantes: [{ matterLabel: "PL 1/2025", vote: "Sim", date: "2025-03-12", sourceName: "Câmara dos Deputados" }],
      noticias: [{ title: "Cobertura da votação", publishedAt: "2025-03-13", vehicle: "Veículo de exemplo" }],
    });
    expect(result.events.map((e) => e.kind)).toEqual(["noticia", "voto", "cargo"]);
    expect(result.events[1].title).toBe("Votou Sim — PL 1/2025");
    expect(result.gaps).toEqual(["eleições", "processos"]);
  });

  it("processo carrega status e aviso de presunção, sem virar condenação", () => {
    const result = buildPersonTimeline({
      processos: [{ title: "Inquérito de exemplo", date: "2024-06-01", status: "em monitoramento", sourceName: "DataJud/CNJ" }],
    });
    expect(result.events[0].description).toContain("não é condenação");
    expect(result.events[0].source.name).toBe("DataJud/CNJ");
  });
});
