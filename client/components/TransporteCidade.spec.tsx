import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TransporteCidade, { type TransporteCidadeData } from "./TransporteCidade";

const FONTE = { nome: "Fonte oficial de teste", url: "https://example.gov.br/fonte", coletadoEm: "2026-12-12" };

// Fixture com os valores verificados do piloto (docs/TRANSPORTE_SP.md).
const PILOTO: TransporteCidadeData = {
  estado: "parcial",
  uf: "SP",
  municipioNome: "São Paulo",
  codigoIbge: "3550308",
  orgaoGestor: "SPTrans — São Paulo Transporte S/A",
  tarifa: {
    basicaOnibus: 5.3,
    valeTransporteOnibus: 5.82,
    estudanteOnibus: 2.65,
    integracaoOnibusTrilhosComum: 9.38,
    vigenciaInicio: "2026-01-06",
    ato: "Portaria SMT.GAB nº 005/2026, de 02/01/2026",
    fonte: FONTE,
  },
  subsidio: {
    valor: 7120000000,
    precisao: "arredondado",
    periodo: { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" },
    descricao: "Compensações Tarifárias (valor publicado arredondado: R$ 7,12 bilhões)",
    fonte: FONTE,
  },
  passageiros: {
    total: 2114696164,
    periodo: { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" },
    definicao: "Passageiros transportados (embarques)",
    fonte: FONTE,
  },
  subsidioPorPassageiro: {
    status: "ok",
    aproximado: true,
    porPassageiro: 7120000000 / 2114696164,
    subsidio: 7120000000,
    passageiros: 2114696164,
    periodo: { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" },
    formula: "subsídio do período ÷ passageiros transportados do mesmo período",
  },
  concessionariasQuantidade: {
    total: 39,
    periodo: { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" },
    fonte: FONTE,
  },
  concessionarias: [],
  custoReferencia: {
    custoPorPassageiroEquivalente: 13.55,
    tarifaTecnica: 13.49,
    base: "Planilha tarifária de dezembro/2025; denominador é passageiro equivalente",
    fonte: FONTE,
  },
  lacunas: ["Lista nominal de concessionárias ainda não importada."],
};

describe("TransporteCidade", () => {
  it("mostra tarifa com ato/vigência, passageiros, subsídio aproximado e fórmula", () => {
    render(<TransporteCidade data={PILOTO} />);
    expect(screen.getByRole("heading", { name: /Transporte público em São Paulo \(SP\)/ })).toBeTruthy();
    const texto = document.body.textContent || "";
    expect(texto).toMatch(/R\$\s*5,30/);
    expect(texto).toMatch(/Portaria SMT\.GAB nº 005\/2026/);
    expect(texto).toMatch(/06\/01\/2026/);
    expect(texto).toMatch(/2\.114\.696\.164 passageiros transportados/);
    expect(texto).toMatch(/≈\s*R\$\s*3,37 por passageiro/);
    expect(texto).toMatch(/Aproximado porque a fonte publica o subsídio arredondado/);
    expect(texto).toMatch(/não é o custo total/);
    expect(texto).toMatch(/39 concessionárias/);
    expect(texto).toMatch(/quantidade não substitui a lista/);
    expect(texto).toMatch(/O que ainda falta/);
  });

  it("sem dado: lacuna honesta, nenhum número de tarifa/subsídio", () => {
    render(
      <TransporteCidade
        data={{ ...PILOTO, estado: "sem-dado", municipioNome: "Campinas", tarifa: null, subsidio: null, passageiros: null }}
      />,
    );
    const texto = document.body.textContent || "";
    expect(texto).toMatch(/Ainda não há dados validados/);
    expect(texto).not.toMatch(/R\$\s*5,30/);
  });

  it("períodos diferentes: explica por que não calcula", () => {
    render(
      <TransporteCidade
        data={{
          ...PILOTO,
          subsidioPorPassageiro: {
            status: "periodos-diferentes",
            subsidioPeriodo: { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" },
            passageirosPeriodo: { inicio: "2024-01-01", fim: "2024-12-31", rotulo: "2024" },
          },
        }}
      />,
    );
    expect(document.body.textContent).toMatch(/Dividir períodos diferentes distorceria/);
  });
});
