// @vitest-environment node
import { afterEach,expect,it,vi } from "vitest";
import { validateReferences } from "./registerVerifiedReferences";
import { assertDataJudReady,importDataJudEvents } from "./importDataJud";

const db=vi.hoisted(()=>({query:vi.fn(),connect:vi.fn()}));
vi.mock("./client",()=>({getPgPool:()=>db,closePgPool:vi.fn()}));
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.clearAllMocks();});
const example={politicianSlug:"test-profile",type:"judicial_case",sourceUrl:"https://www.tjsp.jus.br/documento",reviewedBy:"Revisor de teste",payload:{numeroProcesso:"00000014520248260001",tribunalAlias:"api_publica_tjsp",papel:"interessado"}};
it("requires a documentary reference, a reviewer, and exact identifiers",()=>{
  expect(validateReferences([example])[0].field).toBe("processo_cnj_verificado");
  expect(()=>validateReferences([{...example,reviewedBy:""}])).toThrow();
  expect(()=>validateReferences([{...example,payload:{nome:"Pessoa com nome semelhante"}}])).toThrow();
  expect(()=>validateReferences([{...example,sourceUrl:"https://example.invalid/claim"}])).toThrow();
  expect(()=>validateReferences([{...example,type:"company",payload:{cnpj:"00000000000000",relationship:"socio"}}])).toThrow();
});
it("blocks DataJud before network or database writes when no key is configured",async()=>{
  vi.stubEnv("DATAJUD_API_KEY","");
  await expect(assertDataJudReady()).rejects.toThrow("DATAJUD_API_KEY");
  expect(db.query).not.toHaveBeenCalled();
  expect(db.connect).not.toHaveBeenCalled();
});
it("queries only the verified case number and rejects confidential responses before saving",async()=>{
  vi.stubEnv("DATAJUD_API_KEY","test-key");
  db.query.mockResolvedValue({rows:[{politician_id:"1",field_value_json:example.payload,source_url:example.sourceUrl}]});
  const request=vi.fn().mockResolvedValue(new Response(JSON.stringify({hits:{hits:[{_source:{numeroProcesso:example.payload.numeroProcesso,tribunal:"TJSP",nivelSigilo:1}}]}}),{status:200}));
  vi.stubGlobal("fetch",request);
  await expect(importDataJudEvents()).rejects.toThrow("sigiloso");
  const body=JSON.parse(request.mock.calls[0][1].body);
  expect(body.query.match).toEqual({numeroProcesso:example.payload.numeroProcesso});
  expect(JSON.stringify(body)).not.toContain("nomeParte");
  expect(db.connect).not.toHaveBeenCalled();
});
