// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  montarVacinacao,
  parseCampanhasCsv,
  parseRegrasVacinaisCsv,
  situacaoCampanha,
  type DadosVacinacao,
} from "./vacinacao";
import type { FonteOficial } from "../../rodada3/fonte";

// Fixtures sintéticas (não são regra/campanha reais do calendário).
const FONTE: FonteOficial = {
  nome: "Ministério da Saúde/PNI (fixture de teste)",
  url: "https://www.gov.br/saude/fixture",
  coletadoEm: "2026-12-13",
};

const DADOS: DadosVacinacao = {
  regras: [
    { vacina: "Vacina Fixture A", doseDescricao: "dose fixture", idadeMinMeses: 0, idadeMaxMeses: 11, fonte: FONTE },
    { vacina: "Vacina Fixture B", doseDescricao: "reforço fixture", idadeMinMeses: 48, idadeMaxMeses: 59, fonte: FONTE },
  ],
  campanhas: [
    { nome: "Campanha Vigente Fixture", publicoDescricao: "público fixture", inicioEm: "2026-12-01", fimEm: "2026-12-31", fonte: FONTE },
    { nome: "Campanha Encerrada Fixture", publicoDescricao: "público fixture", inicioEm: "2026-01-01", fimEm: "2026-01-31", fonte: FONTE },
    { nome: "Campanha Futura Fixture", publicoDescricao: "público fixture", inicioEm: "2027-02-01", fimEm: "2027-02-28", fonte: FONTE },
  ],
  postos: [],
};

describe("vacinação (item 18)", () => {
  it("regra para a idade só vem do calendário coletado, com aviso de não substituir profissional", () => {
    const montado = montarVacinacao(DADOS, { idadeMeses: 6 }, "2026-12-13");
    expect(montado.regrasParaIdade?.map((r) => r.vacina)).toEqual(["Vacina Fixture A"]);
    expect(montado.aviso).toMatch(/Não substitui/);
  });

  it("idade sem regra oficial coletada é lacuna, nunca 'nada devido' nem recomendação inventada", () => {
    const montado = montarVacinacao(DADOS, { idadeMeses: 30 }, "2026-12-13");
    expect(montado.regrasParaIdade).toEqual([]);
    expect(montado.lacunas.map((l) => l.motivo).join(" ")).toMatch(/não significa que não haja vacina devida/);
  });

  it("campanha vigente, futura e encerrada são separadas pela data", () => {
    expect(situacaoCampanha(DADOS.campanhas[0], "2026-12-13")).toBe("vigente");
    const montado = montarVacinacao(DADOS, {}, "2026-12-13");
    expect(montado.campanhasVigentes.map((c) => c.nome)).toEqual(["Campanha Vigente Fixture"]);
    expect(montado.campanhasEncerradas).toHaveLength(1);
    expect(montado.campanhasFuturas).toHaveLength(1);
  });

  it("sem coleta: lacunas de calendário/campanha/posto, nenhum dado inventado", () => {
    const montado = montarVacinacao({ regras: [], campanhas: [], postos: [] }, { codigoIbge: "3550308" }, "2026-12-13");
    expect(montado.calendarioColetado).toEqual([]);
    const motivos = montado.lacunas.map((l) => l.motivo).join(" ");
    expect(motivos).toMatch(/calendário oficial.*ainda não foi coletado/);
    expect(motivos).toMatch(/Não exibimos posto de outra cidade/);
  });

  it("idade inválida não seleciona regra e vira lacuna", () => {
    const montado = montarVacinacao(DADOS, { idadeMeses: -3 }, "2026-12-13");
    expect(montado.idadeMesesConsultada).toBeNull();
    expect(montado.regrasParaIdade).toBeNull();
    expect(montado.lacunas.map((l) => l.motivo).join(" ")).toMatch(/Idade consultada inválida/);
  });

  it("parsers rejeitam regra sem faixa válida e campanha sem período", () => {
    const regras = parseRegrasVacinaisCsv(
      ["vacina;dose;idade_min_meses;idade_max_meses", "Vacina X Fixture;dose;12;11", "Vacina Y Fixture;dose;12;23"].join("\n"),
      FONTE,
    );
    expect(regras.regras).toHaveLength(1);
    expect(regras.rejeitados).toBe(1);
    const campanhas = parseCampanhasCsv(
      ["nome;publico;inicio;fim", "Campanha Sem Fim Fixture;público;2026-12-01;"].join("\n"),
      FONTE,
    );
    expect(campanhas.campanhas).toHaveLength(0);
    expect(campanhas.rejeitados).toBe(1);
  });
});
