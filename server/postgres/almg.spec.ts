import { expect, it } from "vitest";
import { normalizeAlmgDeputy, parseAlmgList } from "./almg";

it("uses the official identity and preserves a complete email without doubling its domain", () => {
  const deputy = normalizeAlmgDeputy({ deputado: { id: 1, nome: "Nome Público", situacao: "Em exercício", dataNascimento: "5/12/1995", emails: [{ endereco: "nome@almg.gov.br" }], vidaProfissionalPolitica: "Biografia oficial" } }, 1);
  expect(deputy.slug).toBe("almg-1");
  expect(deputy.email).toBe("nome@almg.gov.br");
  expect(deputy.detail.dataNascimento).toBe("1995-12-05");
  expect(deputy.evidence.biografia).toBe("Biografia oficial");
  expect(deputy.detail.naturalidade).toBeNull();
});
it("rejects duplicate IDs, mismatched identities, invalid dates and changed office status", () => {
  expect(() => parseAlmgList({ list: [{ id: 1, nome: "A" }, { id: 1, nome: "B" }] })).toThrow("duplicados");
  expect(() => parseAlmgList({ list: [] })).toThrow();
  const deputado = { id: 1, nome: "Nome", situacao: "Em exercício" };
  expect(() => normalizeAlmgDeputy({ deputado }, 2)).toThrow("Identificador");
  expect(() => normalizeAlmgDeputy({ deputado: { ...deputado, situacao: "Afastado" } }, 1)).toThrow("Situação");
  expect(() => normalizeAlmgDeputy({ deputado: { ...deputado, dataNascimento: "31/02/1995" } }, 1)).toThrow();
});

it("keeps sentinel affiliation dates and planned legislature dates from becoming real end dates", () => {
 const result=normalizeAlmgDeputy({deputado:{id:1,nome:"Nome",situacao:"Em exercício",atividadeProfissional:"Professor",filiacoes:[{dataInicio:{$:"2020-01-01"},dataTermino:{$:"2999-12-31"},partido:{sigla:"PARTIDO"}}],legislaturas:[{numeroLegislatura:20,inicioLegislatura:{$:"2023-02-01"},terminoLegislatura:{$:"2027-01-31"}}]}},1);
 expect(result.detail.mandatos).toEqual([]);
 expect(result.detail.filiacao?.itens[0]).toMatchObject({descricao:expect.stringContaining("sentinela 2999")});
 expect(result.detail.historicoDeTrabalho?.status).toBe("partial");
});
