import { describe, expect, it } from "vitest";
import { coletarPublicacoes, traduzirPublicacao, type PublicacaoDiario } from "./diarioOficial";

// FIXTURES FICTÍCIAS.
const base: PublicacaoDiario = {
  id: "do-1", orgao: "Prefeitura Fictícia", tipoAto: "nomeacao", numero: "10/2026",
  dataPublicacao: "2026-12-10", titulo: "Portaria fictícia de nomeação",
  textoOficial: "Fica nomeada Pessoa Fictícia...",
  fonte: { nome: "Diário Oficial fictício", url: "https://example.gov.br/diario/1", tipo: "oficial", coletadoEm: "2026-12-11" },
  campos: { pessoa: "Pessoa Fictícia", cargo: "Secretária fictícia" },
};

describe("item 8 — Diário Oficial traduzido: fato × interpretação", () => {
  it("resumo por regra rotulado como interpretação, fato com link oficial separado", () => {
    const traduzida = traduzirPublicacao(base);
    expect(traduzida.interpretacao.rotulo).toMatch(/não é a fonte/);
    expect(traduzida.interpretacao.resumoSimples).toMatch(/Pessoa Fictícia foi nomeado\(a\)/);
    expect(traduzida.interpretacao.regrasAplicadas).toEqual(["template:nomeacao"]);
    expect(traduzida.fato.fonteUrl).toBe(base.fonte.url);
    expect(traduzida.fato.textoOficial).toBe(base.textoOficial);
  });

  it("sem campos estruturados não inventa resumo: lacuna explícita", () => {
    const traduzida = traduzirPublicacao({ ...base, campos: {} });
    expect(traduzida.interpretacao.resumoSimples).toBeNull();
    expect(traduzida.interpretacao.lacuna).toMatch(/leia o texto oficial/);
  });

  it("lei sem data de efeito não presume vigência no resumo", () => {
    const traduzida = traduzirPublicacao({ ...base, tipoAto: "lei", numero: "1/2026", titulo: "Lei fictícia", campos: {} });
    expect(traduzida.interpretacao.resumoSimples).toMatch(/não presumimos vigência/);
  });

  it("coletor rejeita notícia como fonte, duplicada e data inválida", () => {
    const { publicacoes, rejeitadas } = coletarPublicacoes([
      base,
      { ...base, id: "do-2", fonte: { ...base.fonte, tipo: "noticia" } },
      { ...base },
      { ...base, id: "do-3", dataPublicacao: "2026-02-30" },
    ]);
    expect(publicacoes).toHaveLength(1);
    expect(rejeitadas).toHaveLength(3);
    expect(() => coletarPublicacoes({ nao: "lista" })).toThrow(/lista/);
  });
});
