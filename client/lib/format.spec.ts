import { describe, expect, it } from "vitest";
import { formatDateBR, formatDateTimeBR, humanizeLabel, labelCasa, parseDateBR } from "./format";

describe("format helpers", () => {
  it("never renders Invalid Date", () => {
    expect(formatDateBR(null)).toBe("data não informada");
    expect(formatDateBR("")).toBe("data não informada");
    expect(formatDateBR("não-é-data")).toBe("data não informada");
    expect(formatDateTimeBR(undefined)).toBe("data não informada");
    expect(formatDateTimeBR("2026-13-45T99:99:99")).toBe("data não informada");
    expect(parseDateBR("lixo")).toBeNull();
  });

  it("formats valid dates in pt-BR without timezone day shift for date-only values", () => {
    expect(formatDateBR("2026-12-11")).toBe("11/12/2026");
    expect(formatDateTimeBR("2026-12-11T15:30:00")).toContain("11/12/2026");
  });

  it("humanizes raw API tokens with accents", () => {
    expect(labelCasa("camara")).toBe("Câmara dos Deputados");
    expect(labelCasa("senado")).toBe("Senado Federal");
    expect(humanizeLabel("em_exercicio")).toBe("Em exercício");
    expect(humanizeLabel("investigacao")).toBe("Investigação");
    expect(humanizeLabel(null)).toBe("Não informado");
    expect(humanizeLabel("outro_status")).toBe("Outro status");
  });
});
