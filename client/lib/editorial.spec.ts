import { describe, expect, it } from "vitest";
import { canonicalLinkKey, dedupeEditorialItems, editorialStageLabel, normalizeEditorialKey } from "./editorial";

describe("dedupeEditorialItems", () => {
  it("deduplica por id, link canônico e título normalizado", () => {
    const items = [
      { id: "a", link: "https://Exemplo.gov.br/caso/#topo", title: "Operação X — PF" },
      { id: "a", link: "https://outro.gov.br/y", title: "Outro título" },
      { id: "b", link: "https://exemplo.gov.br/caso", title: "Título diferente" },
      { id: "c", link: "https://exemplo.gov.br/outro", title: "operacao x | jornal" },
      { id: "d", link: "https://exemplo.gov.br/d", title: "Caso distinto" },
    ];
    const result = dedupeEditorialItems(items, (item) => item);
    expect(result.map((item) => item.id)).toEqual(["a", "d"]);
  });

  it("mantém registros sem nenhuma chave", () => {
    const items = [{ id: "", link: "", title: "" }, { id: "", link: "", title: "" }];
    expect(dedupeEditorialItems(items, (item) => item)).toHaveLength(2);
  });
});

describe("chaves e rótulos editoriais", () => {
  it("normaliza acentos e sufixo de veículo", () => {
    expect(normalizeEditorialKey("Investigação no INSS - Jornal")).toBe("investigacao no inss");
  });

  it("rejeita link não http(s)", () => {
    expect(canonicalLinkKey("javascript:alert(1)")).toBe("");
    expect(canonicalLinkKey(null)).toBe("");
  });

  it("monitoramento nunca é rotulado como acusação", () => {
    expect(editorialStageLabel("monitoramento")).toContain("ainda não é dossiê confirmado");
    expect(editorialStageLabel("investigacao")).toContain("sem conclusão");
  });
});
