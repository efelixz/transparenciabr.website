import { describe, expect, it } from "vitest";
import { montarRede, type ArestaRelacao, type NoRelacao } from "./relacoes";

// FIXTURES FICTÍCIAS: pessoas/empresas abaixo não existem.
const fonteOficial = { nome: "TSE fictício", url: "https://example.gov.br/doacao", tipo: "oficial" as const, coletadoEm: "2026-01-10" };
const fonteNoticia = { nome: "Jornal fictício", url: "https://example.com/noticia", tipo: "noticia" as const, coletadoEm: "2026-01-10" };
const nos: NoRelacao[] = [
  { id: "doador-1", tipo: "doador", rotulo: "Doadora Fictícia", identificador: { tipo: "cpf_hash", valor: "hash-ficticio" } },
  { id: "pol-1", tipo: "politico", rotulo: "Político Fictício", identificador: { tipo: "slug", valor: "politico-ficticio" } },
  { id: "emp-1", tipo: "empresa", rotulo: "Empresa Fictícia LTDA", identificador: { tipo: "cnpj", valor: "00000000000100" } },
  { id: "emp-2", tipo: "empresa", rotulo: "Empresa Fictícia Filial LTDA" },
];
const aresta: ArestaRelacao = {
  id: "a1", deId: "doador-1", paraId: "pol-1", tipo: "doacao_registrada", data: "2024-09-01",
  fonte: fonteOficial, descricao: "Doação registrada na prestação de contas fictícia.", fundamento: "documento",
};

describe("item 6 — rede de relações: só documento gera aresta", () => {
  it("aresta documentada entra com aviso, lista acessível e fonte", () => {
    const rede = montarRede(nos, [aresta]);
    expect(rede.arestas).toHaveLength(1);
    expect(rede.aviso).toMatch(/não é acusação/);
    expect(rede.listaAcessivel[0].texto).toMatch(/doação registrada em 2024-09-01/);
    expect(rede.listaAcessivel[0].fonteUrl).toBe(fonteOficial.url);
    expect(rede.nosSemRelacaoDocumentada.map((n) => n.id)).toEqual(["emp-1", "emp-2"]);
  });

  it("proximidade, nome parecido e mesmo endereço são recusados (sem inferência)", () => {
    for (const fundamento of ["proximidade", "nome_parecido", "mesmo_endereco"] as const) {
      const rede = montarRede(nos, [{ ...aresta, id: `x-${fundamento}`, deId: "emp-1", paraId: "emp-2", fundamento }]);
      expect(rede.arestas).toHaveLength(0);
      expect(rede.rejeitadas[0].motivos.join(" ")).toMatch(/recusado/);
      expect(rede.lacuna).toMatch(/Nenhuma relação com documento/);
    }
  });

  it("notícia sozinha, sem data, sem URL e termo acusatório são rejeitados", () => {
    const casos: ArestaRelacao[] = [
      { ...aresta, id: "b1", fonte: fonteNoticia },
      { ...aresta, id: "b2", data: "2024-02-30" },
      { ...aresta, id: "b3", fonte: { ...fonteOficial, url: "" } },
      { ...aresta, id: "b4", descricao: "Esquema de propina fictício." },
      { ...aresta, id: "b5", paraId: "inexistente" },
    ];
    const rede = montarRede(nos, casos);
    expect(rede.arestas).toHaveLength(0);
    expect(rede.rejeitadas).toHaveLength(5);
  });

  it("duplicada do mesmo documento não dobra; CPF bruto é recusado", () => {
    const rede = montarRede(nos, [aresta, { ...aresta, id: "a1-copia" }]);
    expect(rede.arestas).toHaveLength(1);
    const comCpf = montarRede(
      [{ id: "d", tipo: "doador", rotulo: "X Fictício", identificador: { tipo: "cpf" as never, valor: "000" } }],
      [],
    );
    expect(comCpf.nos).toHaveLength(0);
  });
});
