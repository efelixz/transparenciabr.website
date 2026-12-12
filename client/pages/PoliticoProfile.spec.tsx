import { describe, expect, it } from "vitest";
import {
  deriveAge,
  displaySectionValue,
  isPendingValue,
  isSectionInTriagem,
  isSocialProfileUrl,
  regionFromUf,
} from "./PoliticoProfile";
import type { PoliticianSection } from "@shared/api";

// Casos reais observados na auditoria de 2026-12-12 (docs/AUDITORIA_10_POLITICOS.md):
// a API de produção devolve placeholders com/sem acento, códigos crus
// (em_exercicio), regiao/idade nulos e redesSociais preenchido com
// e-mail + ficha oficial.
describe("PoliticoProfile — mapeamento de exibição", () => {
  it("trata placeholders com e sem acento como pendência, não como dado", () => {
    expect(isPendingValue("Nao informado na base integrada")).toBe(true);
    expect(isPendingValue("Não informada na base integrada")).toBe(true);
    expect(isPendingValue("Nao divulgado em base publica integrada")).toBe(true);
    expect(isPendingValue("Dados não disponíveis nesta base integrada.")).toBe(true);
    expect(isPendingValue("PL")).toBe(false);
    expect(isPendingValue("em_exercicio")).toBe(false);
  });

  it("humaniza códigos crus de seção e preserva valores reais", () => {
    expect(displaySectionValue("em_exercicio")).toBe("Em exercício");
    expect(displaySectionValue("R$ 1.234,56")).toBe("R$ 1.234,56");
  });

  it("deriva região da UF quando a API não traz regiao", () => {
    expect(regionFromUf("MG")).toBe("Sudeste");
    expect(regionFromUf("ap")).toBe("Norte");
    expect(regionFromUf("XX")).toBeNull();
    expect(regionFromUf(null)).toBeNull();
  });

  it("deriva idade da data de nascimento quando idade é nula", () => {
    const hoje = new Date("2026-12-12T12:00:00");
    expect(deriveAge(null, "1989-09-11", hoje)).toBe(37);
    expect(deriveAge(null, "1989-12-20", hoje)).toBe(36);
    expect(deriveAge(40, "1989-09-11", hoje)).toBe(40);
    expect(deriveAge(null, null, hoje)).toBeNull();
    expect(deriveAge(null, "data-invalida", hoje)).toBeNull();
  });

  it("não conta e-mail nem ficha oficial como rede social", () => {
    expect(isSocialProfileUrl("mailto:dep.exemplo@camara.leg.br")).toBe(false);
    expect(isSocialProfileUrl("https://dadosabertos.camara.leg.br/api/v2/deputados/160674")).toBe(false);
    expect(isSocialProfileUrl("http://www25.senado.leg.br/web/senadores/senador/-/perfil/3830")).toBe(false);
    expect(isSocialProfileUrl("https://www.instagram.com/exemplo/")).toBe(true);
    expect(isSocialProfileUrl(null)).toBe(false);
  });

  it("seção só com descrição real não é 'em triagem'", () => {
    const filiacao: PoliticianSection = {
      status: "available",
      resumo: "Filiacao partidaria visivel na base consolidada.",
      itens: [{ label: "PL", value: null, descricao: "Filiacao partidaria atual consolidada na base." }],
    };
    expect(isSectionInTriagem(filiacao)).toBe(false);

    const vazia: PoliticianSection = {
      status: "unavailable",
      resumo: "Dados não disponíveis nesta base integrada.",
      itens: [{ label: "Patrimonio", value: "Nao informado", descricao: null }],
    };
    expect(isSectionInTriagem(vazia)).toBe(true);
  });
});
