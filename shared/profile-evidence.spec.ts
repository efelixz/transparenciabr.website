import { expect, it } from "vitest";
import { ageAt, birthDate, maskedCpf, meaningful, publicSourceUrl, reviewProfile } from "./profile-evidence";
import type { PoliticianDetailResponse } from "./api";
it("rejects impossible calendar dates and calculates birthdays in Sao Paulo", () => {
  expect(birthDate("31/02/2026")).toBeNull();
  expect(birthDate("2025-02-29")).toBeNull();
  expect(birthDate("29/02/2024")).toBe("2024-02-29");
  expect(ageAt("2000-11-19", new Date("2026-11-19T02:00:00Z"))).toBe(25);
  expect(ageAt("2000-11-19", new Date("2026-11-19T03:00:00Z"))).toBe(26);
  expect(ageAt("2100-01-01")).toBeNull();
});
it("does not expose a complete CPF or accept executable URLs", () => {
  expect(maskedCpf("12345678900")).toBe("***.456.789-**");
  expect(maskedCpf("Nao divulgado em base publica integrada")).toBe("Não integrado");
  expect(publicSourceUrl("javascript:alert(1)")).toBeNull();
  expect(publicSourceUrl("https://user:pass@example.com")).toBeNull();
});
it("does not count pending narrative or a source registry as documentary coverage", () => {
  const profile = {estado:"SP",detalhe:{camposEstruturados:[],patrimonioDeclarado:{status:"unavailable",itens:[{descricao:"Aguardando integração",url:"https://www.tse.jus.br"}]},dossieMeta:{fontesObrigatorias:[{url:"https://www.tse.jus.br"}]}}} as unknown as PoliticianDetailResponse;
  const audit=reviewProfile(profile);
  expect(audit.documented).toBe(0);
  expect(audit.rows.find((row)=>row.key==="patrimonioDeclarado")?.status).toBe("Não integrado");
  expect(meaningful("Nenhum vínculo confirmado")).toBe(false);
});

it("flags incompatible versions instead of picking a convenient field value", () => {
  const fields=["São Paulo","Manaus"].map((valor,index)=>({campo:"naturalidade",valor,fonteUrl:`https://example.com/${index}`,fonteNome:"Fonte",statusVerificacao:"confirmado",coletadoEm:"2026-11-19"}));
  const profile={detalhe:{camposEstruturados:fields}} as unknown as PoliticianDetailResponse;
  expect(reviewProfile(profile).rows.find((row)=>row.key==="naturalidade")?.status).toBe("Divergência entre registros");
  expect(maskedCpf("***.456.789-**")).toBe("***.456.789-**");
});
