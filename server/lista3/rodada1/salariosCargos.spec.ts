import { describe, expect, it } from "vitest";
import {
  CARGOS_MODELO,
  compararSalariosCargos,
  type RegistroSalarioCargo,
} from "./salariosCargos";

const registro = (extra: Partial<RegistroSalarioCargo> = {}): RegistroSalarioCargo => ({
  cargo: "senador",
  valorMensalCents: 4_000_000,
  periodo: "2026-11",
  regua: "subsidio_bruto_mensal",
  fonteNome: "Senado Federal",
  fonteUrl: "https://www.senado.leg.br/remuneracao",
  ...extra,
});

describe("comparador de salários de cargos", () => {
  it("mesma régua/período compara; período diferente é não comparável; lacuna ≠ zero", () => {
    const env = compararSalariosCargos(
      [
        registro(),
        registro({
          cargo: "deputado_federal",
          valorMensalCents: 3_900_000,
          fonteNome: "Câmara dos Deputados",
          fonteUrl: "https://www.camara.leg.br/remuneracao",
        }),
        registro({
          cargo: "presidente",
          periodo: "2025-01", // período diferente da referência
          fonteNome: "Presidência",
          fonteUrl: "https://www.gov.br/planalto/remuneracao",
        }),
        registro({
          cargo: "ministro",
          regua: "remuneracao_liquida_mensal", // régua diferente
          fonteNome: "Ministério",
          fonteUrl: "https://www.gov.br/ministerio/remuneracao",
        }),
      ],
      {
        periodoReferencia: "2026-11",
        reguaReferencia: "subsidio_bruto_mensal",
        municipio: "Campinas",
      },
    );
    const porCargo = Object.fromEntries(env.dados.linhas.map((l) => [l.cargo, l]));
    expect(env.dados.linhas.map((l) => l.cargo)).toEqual(CARGOS_MODELO.map((c) => c.cargo));
    expect(porCargo.senador).toMatchObject({ comparavel: true, valorMensalCents: 4_000_000 });
    expect(porCargo.deputado_federal.comparavel).toBe(true);
    expect(porCargo.presidente.comparavel).toBe(false);
    expect(porCargo.presidente.motivoNaoComparavel).toMatch(/Período 2025-01 ≠ referência/);
    expect(porCargo.ministro.motivoNaoComparavel).toMatch(/Régua/);
    // Prefeito/vereador sem registro: lacuna visível, valor null (nunca 0).
    expect(porCargo.prefeito.valorMensalCents).toBeNull();
    expect(porCargo.vereador.valorMensalCents).toBeNull();
    expect(env.dados.semVencedor).toBe(true);
    expect(JSON.stringify(env.dados)).not.toMatch(/vencedor":(?!true)|ranking/i);
  });

  it("fonte não oficial é descartada e sem referência nada é comparável", () => {
    const env = compararSalariosCargos(
      [registro({ fonteUrl: "https://jornal.exemplo.com/salarios" })],
      {},
    );
    expect(env.status).toBe("lacuna");
    expect(env.dados.descartadosSemFonteOficial).toBe(1);
    expect(env.dados.linhas.every((l) => !l.comparavel && l.valorMensalCents === null)).toBe(true);
    expect(env.lacunas.join(" ")).toMatch(/Lacuna não é zero/);
  });

  it("registros conflitantes na mesma referência não escolhem valor", () => {
    const env = compararSalariosCargos(
      [registro(), registro({ valorMensalCents: 4_100_000 })],
      {
        periodoReferencia: "2026-11",
        reguaReferencia: "subsidio_bruto_mensal",
        municipio: "Campinas",
      },
    );
    const senador = env.dados.linhas.find((l) => l.cargo === "senador")!;
    expect(senador.valorMensalCents).toBeNull();
    expect(senador.motivoNaoComparavel).toMatch(/conflitantes/);
  });
});
