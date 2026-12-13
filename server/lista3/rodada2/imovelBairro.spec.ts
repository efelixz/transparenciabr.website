import { describe, expect, it } from "vitest";
import { consultarImovelBairro, parseImovelCsv, type RegistroIndiceImovel } from "./imovelBairro";

// Fixtures sintéticas rotuladas (não são índice real de nenhuma cidade).
const FONTE = { nome: "Pesquisa de teste", url: "https://www.fipe.org.br/teste",
  coletadoEm: "2026-12-12", natureza: "pesquisa-identificada" as const,
  metodologiaUrl: "https://www.fipe.org.br/metodologia" };
const LIMITACAO = "Preços anunciados, não contratos fechados (fixture).";
const reg = (p: Partial<RegistroIndiceImovel>): RegistroIndiceImovel => ({
  municipioNome: "Cidade Exemplo", uf: "SP", bairro: "Centro", periodo: "2026-11",
  tipo: "aluguel", valorM2: 50, variacao12MesesPercentual: 5, amostra: 120,
  fonte: FONTE, limitacao: LIMITACAO, ...p });

describe("item 8 · aluguel/imóvel por bairro (só pesquisa identificada)", () => {
  it("bairro exato (sem acento/caixa) retorna o registro mais recente", () => {
    const r = consultarImovelBairro(
      [reg({ periodo: "2026-10", valorM2: 48 }), reg({ bairro: "Cêntro" })],
      { municipioNome: "cidade exemplo", uf: "sp", bairro: "centro", tipo: "aluguel" });
    expect(r.status).toBe("ok");
    expect(r.registro?.valorM2).toBe(50);
    expect(r.registro?.fonte.natureza).toBe("pesquisa-identificada");
  });

  it("bairro sem pesquisa = lacuna; índice da cidade só como contexto rotulado", () => {
    const r = consultarImovelBairro([reg({ bairro: null, valorM2: 40 })],
      { municipioNome: "Cidade Exemplo", uf: "SP", bairro: "Jardim Longe", tipo: "aluguel" });
    expect(r.status).toBe("sem-pesquisa");
    expect(r.registro).toBeNull();
    expect(r.contextoCidade?.valorM2).toBe(40);
    expect(r.lacunas[0].motivo).toMatch(/Não estimamos por cidade vizinha/);
    expect(r.lacunas[0].motivo).toMatch(/contexto rotulado/);
  });

  it("cidade vizinha/outro bairro nunca substitui; tipo diferente não serve", () => {
    const r = consultarImovelBairro(
      [reg({ municipioNome: "Vizinha", bairro: "Centro" }), reg({ bairro: "Outro" }),
       reg({ tipo: "venda", valorM2: 8000 })],
      { municipioNome: "Cidade Exemplo", uf: "SP", bairro: "Centro", tipo: "aluguel" });
    expect(r.status).toBe("sem-pesquisa");
    expect(r.registro).toBeNull();
    expect(r.contextoCidade).toBeNull();
  });

  it("registro sem metodologia/limitação ou de site qualquer é descartado", () => {
    const semMetodologia = reg({ fonte: { ...FONTE, metodologiaUrl: undefined } });
    const siteQualquer = reg({ fonte: { ...FONTE, url: "https://imobiliaria.exemplo.com/indice" } });
    const semLimitacao = reg({ limitacao: " " });
    for (const mau of [semMetodologia, siteQualquer, semLimitacao]) {
      const r = consultarImovelBairro([mau],
        { municipioNome: "Cidade Exemplo", uf: "SP", bairro: "Centro", tipo: "aluguel" });
      expect(r.status).toBe("sem-pesquisa");
    }
  });

  it("parser CSV: bairro vazio = cidade, número BR, linha inválida descartada", () => {
    const csv = ["municipio;uf;bairro;periodo;tipo;valor_m2;variacao_12m;amostra",
      "Cidade Exemplo;SP;Centro;2026-11;aluguel;52,30;4,5;98",
      "Cidade Exemplo;SP;;2026-11;aluguel;41,00;;",
      "Cidade Exemplo;SP;Centro;2026-13;aluguel;52,30;;"].join("\n");
    const { registros, descartadas } = parseImovelCsv(csv, FONTE, LIMITACAO);
    expect(registros).toHaveLength(2);
    expect(descartadas).toBe(1);
    expect(registros[0].valorM2).toBe(52.3);
    expect(registros[1].bairro).toBeNull();
    expect(registros[1].amostra).toBeNull();
    expect(() => parseImovelCsv("a;b\n1;2", FONTE, LIMITACAO)).toThrow(/sem coluna/);
  });
});
