import { describe, expect, it } from "vitest";
import { compararEscolas, consultarEscolas, parseEscolasCsv } from "./escolas";
import { consultarSaude, normalizarUnidade, parseUnidadesCsv } from "./saude";
import type { FonteIdentificada } from "./fonte";

// Fixtures sintéticas (não são escolas/unidades reais).
const INEP: FonteIdentificada = { nome: "INEP — Ideb/Censo (fixture)", url: "https://www.gov.br/inep/",
  coletadoEm: "2026-12-12", natureza: "oficial" };
const CSV = ["codigo_inep;nome;municipio;uf;ano;ideb;evasao_pct;infraestrutura_pct;repasses_reais",
  "1;Escola A;Cidade Exemplo;SP;2025;6,5;;80;100000",
  "2;Escola B;Cidade Exemplo;SP;2023;5,0;3,0;;",
  "3;Escola C;Cidade Exemplo;SP;2025;99;;;;"].join("\n");

describe("item 14 · escola por escola", () => {
  it("lacuna por indicador; valor impossível descartado, nunca zero", () => {
    const { escolas } = parseEscolasCsv(CSV, INEP);
    const a = escolas[0];
    expect(a.indicadores.find((i) => i.chave === "ideb")!.valor).toBe(6.5);
    expect(a.indicadores.find((i) => i.chave === "evasao")!.lacuna).not.toBeNull();
    expect(escolas[2].indicadores.find((i) => i.chave === "ideb")!.valor).toBeNull();
    expect(consultarEscolas(escolas, { municipioNome: "Outra", uf: "SP" }).status).toBe("sem-dados");
  });
  it("comparação só mesmo indicador/ano", () => {
    const { escolas } = parseEscolasCsv(CSV, INEP);
    expect(compararEscolas(escolas[0], escolas[1], "ideb").status).toBe("recusado"); // 2025 × 2023
    const mesmoAno = parseEscolasCsv(CSV.replace("2023;5,0", "2025;5,0"), INEP).escolas;
    expect(compararEscolas(mesmoAno[0], mesmoAno[1], "ideb")).toMatchObject({ status: "ok", diferenca: 1.5 });
  });
});

describe("item 15 · saúde perto de você", () => {
  it("espera só com dado oficial datado; sem data/fonte vira lacuna", () => {
    const semData = normalizarUnidade({ nome: "UBS Exemplo", tipo: "ubs", municipioNome: "Cidade Exemplo",
      uf: "SP", repasses: [], indicadores: [], espera: { valor: 30, unidade: "dias" } });
    expect(semData.espera).toBeNull();
    expect(semData.lacunas.some((l) => /descartado/.test(l.motivo))).toBe(true);
    const comDado = normalizarUnidade({ nome: "UBS Exemplo", tipo: "ubs", municipioNome: "Cidade Exemplo",
      uf: "SP", repasses: [], indicadores: [],
      espera: { valor: 30, unidade: "dias", dataReferencia: "2026-11-30", fonte: INEP } });
    expect(comDado.espera?.valor).toBe(30);
  });
  it("sem unidade local: lacuna honesta com orientação CNES/DATASUS", () => {
    const { unidades } = parseUnidadesCsv("nome;tipo;municipio;uf\nUBS Exemplo;ubs;Cidade Exemplo;SP\nX;loja;Cidade Exemplo;SP");
    expect(unidades).toHaveLength(1);
    const r = consultarSaude(unidades, { municipioNome: "Outra", uf: "SP" });
    expect(r.status).toBe("sem-dados");
    expect(r.orientacaoFontes[0].url).toMatch(/cnes\.datasus\.gov\.br/);
    expect(r.lacunas[0].motivo).toMatch(/não ausência de serviço/);
  });
});
