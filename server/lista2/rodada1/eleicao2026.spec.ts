import { describe, expect, it, vi } from "vitest";
import { faseEleicao2026, montarEleicao2026 } from "./eleicao2026";

describe("Eleição 2026", () => {
  it("fases pelo calendário oficial", () => {
    expect(faseEleicao2026("2026-06-01")).toBe("preparacao");
    expect(faseEleicao2026("2026-08-01")).toBe("convencoes_e_registro");
    expect(faseEleicao2026("2026-09-01")).toBe("campanha");
    expect(faseEleicao2026("2026-12-12")).toBe("pos_eleicao");
  });

  it("antes das convenções: preparação honesta, loader nem é chamado, nenhuma lista inventada", async () => {
    const loader = vi.fn(async () => []);
    const r = await montarEleicao2026({ uf: "SP", municipio: "Campinas", hoje: "2026-06-01" }, loader);
    expect(loader).not.toHaveBeenCalled();
    expect(r.status).toBe("lacuna");
    expect(r.dados.porCargo).toHaveLength(5);
    expect(r.dados.porCargo.every((c) => c.candidatos.length === 0)).toBe(true);
    expect(r.lacunas.join(" ")).toMatch(/23\.760\/2026/);
    expect(r.dados.calendario.find((c) => c.data === "2026-10-04")).toBeTruthy();
  });

  it("sem UF só presidente + lacuna explicando", async () => {
    const r = await montarEleicao2026({ hoje: "2026-06-01" });
    expect(r.dados.porCargo.map((c) => c.cargo)).toEqual(["presidente"]);
    expect(r.lacunas.join(" ")).toMatch(/Sem UF/);
  });

  it("só candidato com fonte TSE e cargo/UF certos entra", async () => {
    const r = await montarEleicao2026({ uf: "SP", hoje: "2026-09-01" }, async (cargo, uf) =>
      cargo === "governador"
        ? [
            { nomeUrna: "Exemplo TSE", numero: 10, partido: "XX", cargo, uf, situacaoRegistro: "deferido", fonteUrl: "https://divulgacandcontas.tse.jus.br/x" },
            { nomeUrna: "Boato Imprensa", numero: null, partido: null, cargo, uf, situacaoRegistro: "?", fonteUrl: "https://exemplo.com/noticia" },
            { nomeUrna: "UF Errada", numero: 11, partido: "YY", cargo, uf: "RJ", situacaoRegistro: "deferido", fonteUrl: "https://divulgacandcontas.tse.jus.br/y" },
          ]
        : [],
    );
    const gov = r.dados.porCargo.find((c) => c.cargo === "governador")!;
    expect(gov.candidatos.map((c) => c.nomeUrna)).toEqual(["Exemplo TSE"]);
    expect(r.lacunas.join(" ")).toMatch(/descartados/);
  });
});
