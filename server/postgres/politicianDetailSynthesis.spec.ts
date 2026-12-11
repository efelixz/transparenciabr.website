import { expect, it } from "vitest";
import { synthesizePoliticianDetail } from "./politicianDetailSynthesis";

it("does not advertise unimplemented financial or legal collection as available data", () => {
  const result = synthesizePoliticianDetail({ slug: "almg-1", display_name: "Nome", source: "almg_api", source_house: "assembleia", source_url: "https://dadosabertos.almg.gov.br/api/v2/deputados/1" });
  for (const section of [result.doacoesRecebidas, result.empresasLigadas, result.processos, result.patrimonioDeclarado]) {
    expect(section?.status).toBe("unavailable");
    expect(section?.itens).toEqual([]);
  }
});

it("recalculates stored age and rejects invalid birth dates", () => {
  const invalid=synthesizePoliticianDetail({slug:"test",detail_json:{idade:99,dataNascimento:"31/02/2000"}});
  expect(invalid.idade).toBeNull();expect(invalid.dataNascimento).toBeNull();
  const valid=synthesizePoliticianDetail({slug:"test",detail_json:{idade:99,dataNascimento:"01/01/2000"}});
  expect(valid.idade).not.toBe(99);expect(valid.dataNascimento).toBe("2000-01-01");
});

it("does not turn party affiliation into an individual ideology assessment", () => {
  const result=synthesizePoliticianDetail({slug:"test",party_acronym:"PT",detail_json:{ideologiaEstimada:{classificacao:"rótulo antigo",baseadoEmPartido:"",baseadoEmVotacoes:"",baseadoEmDiscursos:""}}});
  expect(result.ideologiaEstimada?.classificacao).toBe("Não aferida individualmente");
});
