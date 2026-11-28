import { expect, it } from "vitest";
import { normalizeCamaraBiography } from "./camaraBiography";
it("requires exact official identity and stores only the masked tax identifier", () => {
  expect(() => normalizeCamaraBiography("123",{id:456},"2026-11-19")).toThrow(/Identificador/);
  const result=normalizeCamaraBiography("123",{id:123,dataNascimento:"2000-02-29",municipioNascimento:"Município",ufNascimento:"SP",cpf:"12345678900"},"2026-11-19T12:00:00Z");
  expect(result.values.cpf).toBe("***.456.789-**");
  expect(JSON.stringify(result)).not.toContain("12345678900");
  expect(result.fields.every((field)=>field.fonteUrl?.endsWith("/123")&&field.coletadoEm==="2026-11-19T12:00:00Z")).toBe(true);
  expect(result.values.naturalidade).toBe("Município");
});
