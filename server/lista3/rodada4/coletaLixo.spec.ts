// @vitest-environment node
import { describe, expect, it } from "vitest";
import { montarColeta, parseColetaCsv, validarRegistroColeta, type RegistroColeta } from "./coletaLixo";
import type { FonteOficial } from "../../rodada3/fonte";

// Fixtures sintéticas (não são horários reais de nenhuma cidade).
const FONTE: FonteOficial = {
  nome: "Prefeitura (fixture de teste)",
  url: "https://www.gov.br/fixture-prefeitura",
  coletadoEm: "2026-12-13",
};

function registro(parcial: Partial<RegistroColeta> = {}): RegistroColeta {
  return {
    tipo: "domiciliar",
    codigoIbge: "3550308",
    municipioNome: "Cidade Fixture",
    uf: "SP",
    bairroOuRegiao: "Centro Fixture",
    dias: ["seg", "qua", "sex"],
    horarioInicio: "07:00",
    fonte: FONTE,
    ...parcial,
  };
}

describe("coleta de lixo/reciclagem (item 19)", () => {
  it("valida fonte da prefeitura, dias do enum e ecoponto com endereço", () => {
    expect(validarRegistroColeta(registro())).toEqual([]);
    expect(validarRegistroColeta(registro({ dias: ["funday" as never] })).join(" ")).toMatch(/dia da semana/);
    expect(validarRegistroColeta(registro({ tipo: "ecoponto" })).join(" ")).toMatch(/ecoponto sem endereço/);
    expect(validarRegistroColeta(registro({ horarioInicio: "7h" })).join(" ")).toMatch(/horário/);
    expect(validarRegistroColeta(registro({ fonte: { ...FONTE, url: "https://exemplo.com" } })).join(" ")).toMatch(/fonte/);
  });

  it("nunca copia horário de outra cidade: filtro é IBGE exato", () => {
    const outraCidade = registro({ codigoIbge: "3509502", municipioNome: "Outra Fixture", dias: ["ter"] });
    const montado = montarColeta([registro(), outraCidade], { codigoIbge: "3550308" });
    expect(montado.registros).toHaveLength(1);
    expect(montado.registros[0].municipioNome).toBe("Cidade Fixture");

    const semColeta = montarColeta([outraCidade], { codigoIbge: "3550308", municipioNome: "Cidade Fixture" });
    expect(semColeta.registros).toEqual([]);
    expect(semColeta.lacunas[0].motivo).toMatch(/Não copiamos dias\/horários de outra cidade/);
  });

  it("sem município informado, nenhum horário é exibido", () => {
    const montado = montarColeta([registro()], {});
    expect(montado.registros).toEqual([]);
    expect(montado.lacunas[0].motivo).toMatch(/Informe o município/);
  });

  it("tipo sem coleta e horário ausente viram lacunas nomeadas", () => {
    const montado = montarColeta([registro({ horarioInicio: undefined })], { codigoIbge: "3550308" });
    const motivos = montado.lacunas.map((l) => l.motivo).join(" ");
    expect(motivos).toMatch(/coleta seletiva/);
    expect(motivos).toMatch(/ecopontos/);
    expect(motivos).toMatch(/sem presumir horário/);
  });

  it("parser CSV lê dias e rejeita linha inválida", () => {
    const csv = [
      "tipo;ibge;municipio;uf;bairro;dias;horario_inicio;horario_fim;endereco",
      "seletiva-reciclagem;3550308;Cidade Fixture;SP;Centro Fixture;ter/qui;08:00;12:00;",
      "ecoponto;3550308;Cidade Fixture;SP;;seg/sab;08:00;17:00;Rua Fixture, 1",
      "domiciliar;123;Cidade Fixture;SP;;seg;07:00;;",
    ].join("\n");
    const { registros, rejeitados } = parseColetaCsv(csv, FONTE);
    expect(registros).toHaveLength(2);
    expect(registros[0].dias).toEqual(["ter", "qui"]);
    expect(rejeitados).toBe(1);
  });
});
