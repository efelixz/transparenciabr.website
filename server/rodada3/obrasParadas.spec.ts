// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  agregarObras,
  montarObras,
  parseObrasCsv,
  quantoFalta,
  tempoParada,
  validarObra,
  type ObraParada,
} from "./obrasParadas";
import type { FonteOficial } from "./fonte";

const FONTE: FonteOficial = {
  nome: "TCU — Painel de Obras Paralisadas (fixture de teste)",
  url: "https://paineis.tcu.gov.br/obrasparalisadas",
  coletadoEm: "2026-12-12",
};

const OBRA: ObraParada = {
  idExterno: "obra-1",
  nome: "Construção de escola (exemplo)",
  municipioNome: "Cidade Exemplo",
  uf: "SP",
  orgaoContratante: "FNDE",
  situacao: "paralisada",
  dataBase: "2026-06-30",
  dataParalisacao: "2025-06-30",
  valorPrevisto: 1_000_000,
  valorPago: 400_000,
  fonte: FONTE,
};

describe("obras paradas (item 13)", () => {
  it("obra completa passa; sem data-base ou paralisação após a base, falha", () => {
    expect(validarObra(OBRA)).toEqual([]);
    expect(validarObra({ ...OBRA, dataBase: "" }).join(" ")).toMatch(/data-base/);
    expect(validarObra({ ...OBRA, dataParalisacao: "2027-01-01" }).join(" ")).toMatch(/posterior/);
  });

  it("tempo parada usa referência explícita; sem data da fonte é lacuna", () => {
    const t = tempoParada(OBRA, OBRA.dataBase);
    expect(t).toMatchObject({ status: "ok", dias: 365 });
    expect(tempoParada({ ...OBRA, dataParalisacao: undefined }, OBRA.dataBase).status).toBe("sem-dado");
  });

  it("quanto falta: publicado > diferença rotulada > lacuna (nunca estimativa)", () => {
    const publicado = quantoFalta({ ...OBRA, valorFaltaPublicado: { valor: 700_000, fonte: FONTE } });
    expect(publicado).toMatchObject({ status: "publicado-pela-fonte", valor: 700_000 });

    const diferenca = quantoFalta(OBRA);
    expect(diferenca).toMatchObject({ status: "diferenca-previsto-pago", valor: 600_000 });
    if (diferenca.status === "diferenca-previsto-pago") {
      expect(diferenca.aviso).toMatch(/Não é o custo para concluir/);
    }

    expect(quantoFalta({ ...OBRA, valorPago: undefined }).status).toBe("sem-dado");
  });

  it("parser CSV lê números BR e rejeita situação desconhecida/linha inválida", () => {
    const csv = [
      "id;nome;municipio;uf;orgao;situacao;data-base;paralisada desde;valor previsto;valor pago;% executado",
      "o1;Escola Exemplo;Cidade Exemplo;SP;FNDE;Paralisada;30/06/2026;30/06/2025;1.000.000,00;400.000,00;40,0",
      "o2;Obra em execução;Cidade Exemplo;SP;FNDE;Em execução;30/06/2026;;10,00;5,00;50,0",
      "o3;;Cidade Exemplo;SP;FNDE;Inacabada;30/06/2026;;10,00;;",
    ].join("\n");
    const { obras, rejeitadas } = parseObrasCsv(csv, FONTE);
    expect(obras).toHaveLength(1);
    expect(obras[0]).toMatchObject({ valorPrevisto: 1_000_000, valorPago: 400_000, percentualExecutado: 40 });
    expect(rejeitadas).toBe(2);
  });

  it("agregado não mistura data-bases diferentes", () => {
    const outraBase = { ...OBRA, idExterno: "obra-2", dataBase: "2025-12-31" };
    const agregados = agregarObras([OBRA, outraBase]);
    expect(agregados).toHaveLength(2);
    expect(agregados.map((a) => a.somaPrevisto)).toEqual([1_000_000, 1_000_000]);
    expect(montarObras([OBRA], { uf: "RJ" }).obras).toHaveLength(0);
  });
});
