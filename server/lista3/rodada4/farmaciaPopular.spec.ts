// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  montarFarmaciaPopular,
  parseEstoqueCsv,
  validarEstoque,
  type ApuracaoEstoque,
  type DadosFarmaciaPopular,
} from "./farmaciaPopular";
import type { FonteOficial } from "../../rodada3/fonte";

// Fixtures sintéticas (não são unidade/medicamento reais).
const FONTE: FonteOficial = {
  nome: "Ministério da Saúde (fixture de teste)",
  url: "https://www.gov.br/saude/fixture",
  coletadoEm: "2026-12-13",
};

const DADOS: DadosFarmaciaPopular = {
  unidades: [
    {
      id: "unidade-fixture-1",
      nome: "Farmácia Fixture 1",
      codigoIbge: "3550308",
      municipioNome: "Cidade Fixture",
      uf: "SP",
      fonte: FONTE,
    },
    {
      id: "unidade-fixture-2",
      nome: "Farmácia Fixture 2",
      codigoIbge: "3550308",
      municipioNome: "Cidade Fixture",
      uf: "SP",
      fonte: FONTE,
    },
  ],
  medicamentos: [{ id: "med-fixture", nome: "Medicamento Fixture", fonte: FONTE }],
  estoques: [],
};

describe("farmácia popular (item 17)", () => {
  it("estoque sem data de apuração ou sem fonte é inválido — disponibilidade não é exibida", () => {
    const base: ApuracaoEstoque = {
      unidadeId: "unidade-fixture-1",
      medicamentoId: "med-fixture",
      disponivel: true,
      apuradoEm: "2026-12-12",
      fonte: FONTE,
    };
    expect(validarEstoque(base)).toEqual([]);
    expect(validarEstoque({ ...base, apuradoEm: "" }).join(" ")).toMatch(/data de apuração/);
    expect(validarEstoque({ ...base, disponivel: undefined }).join(" ")).toMatch(/sem quantidade nem disponibilidade/);
    expect(validarEstoque({ ...base, fonte: { ...FONTE, url: "https://exemplo.com" } }).join(" ")).toMatch(/fonte/);
  });

  it("sem apuração coletada: lacuna de estoque, nunca promessa de disponibilidade", () => {
    const montado = montarFarmaciaPopular(DADOS, { codigoIbge: "3550308" }, "2026-12-13");
    expect(montado.unidades).toHaveLength(2);
    expect(montado.estoquePorUnidade).toEqual({});
    expect(montado.lacunas.map((l) => l.motivo).join(" ")).toMatch(/desconhecida aqui — nunca presumida/);
    expect(montado.nota).toMatch(/não promete disponibilidade/);
  });

  it("apuração datada aparece com idade; antiga é rotulada desatualizada", () => {
    const dados: DadosFarmaciaPopular = {
      ...DADOS,
      estoques: [
        { unidadeId: "unidade-fixture-1", medicamentoId: "med-fixture", quantidade: 10, apuradoEm: "2026-12-12", fonte: FONTE },
        { unidadeId: "unidade-fixture-2", medicamentoId: "med-fixture", disponivel: true, apuradoEm: "2026-11-01", fonte: FONTE },
      ],
    };
    const montado = montarFarmaciaPopular(dados, { codigoIbge: "3550308" }, "2026-12-13");
    const recente = montado.estoquePorUnidade["unidade-fixture-1"][0];
    expect(recente.apuradoHaDias).toBe(1);
    expect(recente.desatualizado).toBe(false);
    expect(recente.aviso).toMatch(/pode ter mudado/);
    const antigo = montado.estoquePorUnidade["unidade-fixture-2"][0];
    expect(antigo.desatualizado).toBe(true);
    expect(antigo.aviso).toMatch(/não use como garantia/);
  });

  it("cidade sem unidade coletada é lacuna, não 'não existe unidade'", () => {
    const montado = montarFarmaciaPopular(DADOS, { codigoIbge: "3304557" }, "2026-12-13");
    expect(montado.unidades).toEqual([]);
    expect(montado.lacunas.map((l) => l.motivo).join(" ")).toMatch(/não significa que não exista/);
  });

  it("parser de estoque rejeita linha sem apurado_em", () => {
    const csv = [
      "unidade_id;medicamento_id;quantidade;disponivel;apurado_em",
      "unidade-fixture-1;med-fixture;5;;2026-12-12",
      "unidade-fixture-1;med-fixture;;sim;",
    ].join("\n");
    const { estoques, rejeitados } = parseEstoqueCsv(csv, FONTE);
    expect(estoques).toHaveLength(1);
    expect(rejeitados).toBe(1);
  });
});
