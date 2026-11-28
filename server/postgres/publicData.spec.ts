import { describe, expect, it } from "vitest";
import { normalizeCnpj,normalizeCnjNumber,requireOfficialJudicialUrl } from "./publicIdentifiers";
import { normalizePncpContract } from "./pncp";
import { normalizeDataJudCase,parseVerifiedCaseReference } from "./dataJud";
import { selectSaplCurrentMembers } from "./saplAssembly";

const contract={numeroControlePNCP:"83074302000131-2-000001/2026",anoContrato:2026,sequencialContrato:1,objetoContrato:"Serviço público",nomeRazaoSocialFornecedor:"Fornecedor",tipoPessoa:"PJ",niFornecedor:"12ABC34501DE35",valorInicial:0,valorGlobal:10.50,dataPublicacaoPncp:"2026-11-19T10:00:00",dataAssinatura:null,dataVigenciaInicio:null,dataVigenciaFim:null,orgaoEntidade:{cnpj:"83074302000131",razaoSocial:"Órgão"},unidadeOrgao:{ufSigla:"SC",municipioNome:"Caçador"}};
describe("identifiers and public contracts",()=>{
  it("validates numerical and alphanumeric CNPJ check digits",()=>{
    expect(normalizeCnpj("83.074.302/0001-31")).toBe("83074302000131");
    expect(normalizeCnpj("12.ABC.345/01DE-35")).toBe("12ABC34501DE35");
    expect(()=>normalizeCnpj("00000000000000")).toThrow();
    expect(()=>normalizeCnpj("12ABC34501DE00")).toThrow();
  });
  it("uses PNCP identifiers and omits individual tax IDs",()=>{
    const normalized=normalizePncpContract(contract);
    expect(normalized.supplierCnpj).toBe("12ABC34501DE35");
    expect(normalized.sourceUrl).toBe("https://pncp.gov.br/app/contratos/83074302000131/2026/1");
    expect(normalized.initialValue).toBe("0.00");
    expect(normalizePncpContract({...contract,tipoPessoa:"PF",niFornecedor:"12345678909"}).supplierCnpj).toBeNull();
    expect(()=>normalizePncpContract({...contract,sequencialContrato:2})).toThrow("Identificador");
    expect(()=>normalizePncpContract({...contract,dataPublicacaoPncp:"2026-02-31"})).toThrow();
  });
});
describe("verified judicial metadata",()=>{
  const number="00000014520248260001";
  const reference=parseVerifiedCaseReference({numeroProcesso:number,tribunalAlias:"api_publica_tjsp",papel:"interessado"},"https://www.tjsp.jus.br/consulta");
  it("requires a valid case number and an official reference URL",()=>{
    expect(normalizeCnjNumber("0000001-45.2024.8.26.0001")).toBe(number);
    expect(()=>normalizeCnjNumber("0000001-00.2024.8.26.0001")).toThrow();
    expect(()=>requireOfficialJudicialUrl("https://tjsp.jus.br.evil.invalid/case")).toThrow();
    expect(()=>parseVerifiedCaseReference({numeroProcesso:number,tribunalAlias:"../../private",papel:"reu"},reference.evidenceUrl)).toThrow();
  });
  it("rejects secrecy and mismatches, and sorts actual movement dates",()=>{
    const record={numeroProcesso:number,tribunal:"TJSP",nivelSigilo:0,classe:{codigo:1,nome:"Classe"},movimentos:[{codigo:1,nome:"Movimento antigo",dataHora:"2024-01-01T10:00:00Z"},{codigo:2,nome:"Juntada",dataHora:"2026-11-01T10:00:00Z"}]};
    const result=normalizeDataJudCase(record,reference);
    expect(result.lastMovement).toBe("Juntada");
    expect(result.summary).toContain("não comprovam culpa");
    expect(()=>normalizeDataJudCase({...record,nivelSigilo:1},reference)).toThrow("sigiloso");
    expect(()=>normalizeDataJudCase({...record,tribunal:"TJMG"},reference)).toThrow("Tribunal");
  });
});
it("selects the current SAPL legislature and excludes inactive, future and ended mandates",()=>{
  const legislature=[{id:20,numero:20,data_inicio:"2023-02-01",data_fim:"2027-01-31"}];
  const mandate={id:1,parlamentar:1,legislatura:20,data_inicio_mandato:"2023-02-01",data_fim_mandato:"2027-01-31",tipo_causa_fim_mandato:null,tipo_afastamento:null,titular:true};
  const person={id:1,nome_parlamentar:"Nome",nome_completo:"Nome completo",ativo:true,email:"nome@aleam.gov.br",telefone:"",biografia:"<p>Biografia &amp; contexto</p><script>alert(1)</script>"};
  const result=selectSaplCurrentMembers(legislature,[mandate,{...mandate,id:2,parlamentar:2,data_inicio_mandato:"2027-02-01"},{...mandate,id:3,parlamentar:3,data_fim_mandato:"2026-01-01"},{...mandate,id:4,parlamentar:4}],[person,{...person,id:2},{...person,id:3},{...person,id:4,ativo:false}],"2026-11-19");
  expect(result).toHaveLength(1);
  expect(result[0].slug).toBe("aleam-1");
  expect(result[0].detail.carreiraPolitica).toBe("Biografia & contexto");
});
