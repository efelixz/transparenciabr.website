// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  agregarAmbiental,
  CATALOGO_AMBIENTAL,
  definicaoAmbiental,
  montarMeioAmbiente,
  parseAmbientalCsv,
  validarRegistroAmbiental,
  type RegistroAmbiental,
} from "./meioAmbiente";
import type { FonteOficial } from "../../rodada3/fonte";

const FONTE: FonteOficial = {
  nome: "INPE — Programa Queimadas (fixture de teste)",
  url: "https://www.gov.br/inpe/pt-br",
  coletadoEm: "2026-12-12",
};
const FOCOS = definicaoAmbiental("focos-queimadas")!;

function focos(valor: number, periodoInicio = "2026-08-01", periodoFim = "2026-08-31"): RegistroAmbiental {
  return {
    indicadorId: FOCOS.id,
    codigoIbge: "3550308",
    municipioNome: "Cidade Fixture",
    uf: "SP",
    periodoInicio,
    periodoFim,
    valor,
    unidade: FOCOS.unidade,
    orgao: FOCOS.orgao,
    fonte: FONTE,
  };
}

describe("meio ambiente da região (item 16)", () => {
  it("catálogo cobre desmatamento, queimadas, ar e multas, cada um com limitação", () => {
    const ids = CATALOGO_AMBIENTAL.map((d) => d.id);
    expect(ids).toContain("desmatamento-prodes");
    expect(ids).toContain("focos-queimadas");
    expect(ids).toContain("qualidade-ar-iqar");
    expect(ids).toContain("autos-infracao-ibama");
    for (const d of CATALOGO_AMBIENTAL) {
      expect(d.limitacao.length).toBeGreaterThan(40);
      expect(d.unidade.length).toBeGreaterThan(0);
    }
  });

  it("valida fonte oficial, IBGE, período e unidade do catálogo", () => {
    expect(validarRegistroAmbiental(focos(10))).toEqual([]);
    expect(validarRegistroAmbiental({ ...focos(10), codigoIbge: "123" }).join(" ")).toMatch(/IBGE/);
    expect(validarRegistroAmbiental({ ...focos(10), unidade: "hectares" }).join(" ")).toMatch(/unidade/);
    expect(
      validarRegistroAmbiental({ ...focos(10), fonte: { ...FONTE, url: "https://exemplo.com/x" } }).join(" "),
    ).toMatch(/fonte/);
    expect(validarRegistroAmbiental(focos(-1)).join(" ")).toMatch(/valor/);
    expect(validarRegistroAmbiental(focos(1, "2026-09-01", "2026-08-01")).join(" ")).toMatch(/período/);
  });

  it("indicador fora do catálogo é rejeitado, não inventado", () => {
    const inventado = { ...focos(1), indicadorId: "indice-verde-da-cidade" };
    expect(validarRegistroAmbiental(inventado).join(" ")).toMatch(/fora do catálogo/);
  });

  it("agrega só mesmo indicador/unidade/período; misto é recusado com motivos", () => {
    const ok = agregarAmbiental([focos(10), focos(5)]);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.valorTotal).toBe(15);
      expect(ok.registrosSomados).toBe(2);
      expect(ok.limitacao).toBe(FOCOS.limitacao);
    }
    const periodoDiferente = agregarAmbiental([focos(10), focos(5, "2026-09-01", "2026-09-30")]);
    expect(periodoDiferente.ok).toBe(false);
    if (!periodoDiferente.ok) expect(periodoDiferente.motivos.join(" ")).toMatch(/períodos diferentes/);

    const prodes = definicaoAmbiental("desmatamento-prodes")!;
    const deter = definicaoAmbiental("alertas-deter")!;
    const base = { uf: "PA", periodoInicio: "2025-08-01", periodoFim: "2026-07-31", valor: 10, fonte: FONTE };
    const mistura = agregarAmbiental([
      { ...base, indicadorId: prodes.id, unidade: prodes.unidade, orgao: prodes.orgao },
      { ...base, indicadorId: deter.id, unidade: deter.unidade, orgao: deter.orgao },
    ]);
    expect(mistura.ok).toBe(false);
    if (!mistura.ok) expect(mistura.motivos.join(" ")).toMatch(/indicadores diferentes/);
  });

  it("zero coletado aparece como zero; sem coleta vira lacuna, nunca zero", () => {
    const comZero = montarMeioAmbiente([focos(0)], { codigoIbge: "3550308" });
    expect(comZero.indicadores).toHaveLength(1);
    expect(comZero.indicadores[0].valorTotal).toBe(0);
    expect(comZero.lacunas.map((l) => l.indicadorId)).not.toContain("focos-queimadas");
    expect(comZero.lacunas.length).toBe(CATALOGO_AMBIENTAL.length - 1);

    const vazio = montarMeioAmbiente([], { uf: "SP" });
    expect(vazio.indicadores).toEqual([]);
    expect(vazio.lacunas).toHaveLength(CATALOGO_AMBIENTAL.length);
    expect(vazio.lacunas[0].lacuna.motivo).toMatch(/não é zero/);
  });

  it("filtro por município não mistura outro município; inválido é descartado e contado", () => {
    const outro = { ...focos(99), codigoIbge: "3509502", municipioNome: "Outra Fixture" };
    const invalido = { ...focos(1), uf: "sp" };
    const montado = montarMeioAmbiente([focos(10), outro, invalido], { codigoIbge: "3550308" });
    expect(montado.indicadores[0].valorTotal).toBe(10);
    expect(montado.descartadosInvalidos).toBe(1);
  });

  it("parser CSV usa unidade/órgão do catálogo e conta rejeitados", () => {
    const csv = [
      "indicador;ibge;municipio;uf;periodo_inicio;periodo_fim;valor",
      "focos-queimadas;3550308;Cidade Fixture;SP;2026-08-01;2026-08-31;1.234",
      "indicador-inventado;3550308;Cidade Fixture;SP;2026-08-01;2026-08-31;10",
      "focos-queimadas;123;Cidade Fixture;SP;2026-08-01;2026-08-31;10",
    ].join("\n");
    const { registros, rejeitados } = parseAmbientalCsv(csv, FONTE);
    expect(registros).toHaveLength(1);
    expect(registros[0].valor).toBe(1234);
    expect(registros[0].unidade).toBe(FOCOS.unidade);
    expect(rejeitados).toBe(2);
  });
});
