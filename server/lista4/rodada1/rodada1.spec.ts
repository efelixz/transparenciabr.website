import { describe, expect, it } from "vitest";
import { alertasDeAditivos, explicarContrato, type ContratoOficial } from "./contrato";
import { montarRastro, type RegistroEtapa } from "./rastro";
import { rankingEmpresasCidade, type RegistroContratoCidade } from "./rankingCidade";
import { precoDeReferencia, type ItemCompraOficial } from "./precoReferencia";
import type { FonteOficial } from "./fonte";

// Fixtures sintéticas de teste (não são dados reais).
const FONTE: FonteOficial = { nome: "PNCP — Portal Nacional de Contratações Públicas",
  url: "https://pncp.gov.br/app/contratos/teste", coletadoEm: "2026-12-12" };
const IMPRENSA = { nome: "Jornal de teste", url: "https://exemplo.com/noticia", coletadoEm: "2026-12-12" };

const contrato = (p: Partial<ContratoOficial> = {}): ContratoOficial => ({
  idPncp: "teste-1", numeroContrato: "001/2026", orgaoNome: "Prefeitura de Teste",
  municipioNome: "Teste", uf: "SP", empresaNome: "Empresa Exemplo LTDA",
  objeto: "Merenda escolar", valorOriginal: 100_000, valorAtual: null,
  dataAssinatura: "2026-01-10", vigenciaInicio: "2026-01-15", vigenciaFim: "2026-12-31",
  aditivos: [], fonte: FONTE, ...p,
});

describe("item 2 · contrato explicado", () => {
  it("campo ausente vira lacuna visível, nunca some nem vira R$ 0", () => {
    const r = explicarContrato(contrato({ objeto: null, valorOriginal: null, aditivos: null }));
    expect(r.status).toBe("ok");
    const objeto = r.campos.find((c) => c.rotulo.includes("objeto"))!;
    const valor = r.campos.find((c) => c.rotulo === "Valor original")!;
    expect(objeto.valor).toBeNull(); expect(objeto.lacuna).toMatch(/não consta/);
    expect(valor.valor).toBeNull(); expect(valor.lacuna).toMatch(/não é R\$ 0/);
    expect(r.aditivos.quantidade).toBeNull();
    expect(r.aditivos.lacuna).toMatch(/não afirmamos que não houve aditivo/);
    expect(r.linkFonte).toBe(FONTE.url);
    expect(r.resumoSimples).not.toMatch(/entregue|entrega realizada/);
  });

  it("sem contrato = sem-dado; fonte de imprensa e CPF são rejeitados", () => {
    expect(explicarContrato(null).status).toBe("sem-dado");
    expect(explicarContrato(contrato({ fonte: IMPRENSA })).status).toBe("invalido");
    const comCpf = explicarContrato(contrato({ empresaDocumento: "123.456.789-09" }));
    expect(comCpf.status).toBe("invalido");
    expect(JSON.stringify(comCpf)).not.toContain("123.456.789");
  });

  it("aditivo sem valor: total não calculado (soma parcial não é total)", () => {
    const r = explicarContrato(contrato({ aditivos: [
      { numero: "1", valorAcrescimo: 10_000 }, { numero: "2", valorAcrescimo: null }] }));
    expect(r.aditivos.quantidade).toBe(2);
    expect(r.aditivos.totalAcrescimos).toBeNull();
    expect(r.aditivos.lacuna).toMatch(/soma parcial não é total/);
  });
});

describe("item 3 · aditivos que estouram", () => {
  it("alerta só acima do limiar, com fórmula e sem declarar irregularidade", () => {
    const r = alertasDeAditivos([
      contrato({ idPncp: "a", aditivos: [{ valorAcrescimo: 30_000 }, { valorAcrescimo: 5_000, valorSupressao: 5_000 }] }),
      contrato({ idPncp: "b", aditivos: [{ valorAcrescimo: 25_000 }] }), // = limiar, não passa
      contrato({ idPncp: "c", aditivos: [{ valorAcrescimo: 10_000 }] }),
    ], { limiarPercentual: 25 });
    expect(r.alertas.map((a) => a.idPncp)).toEqual(["a"]);
    expect(r.alertas[0].percentualLiquido).toBe(30);
    expect(r.formula).toMatch(/acréscimos.*supressões.*valor original.*> 25%/);
    expect(r.nota).toMatch(/Não declara irregularidade/);
    expect(JSON.stringify(r)).not.toMatch(/irregular(?!idade: aditivo pode)/);
  });

  it("limiar configurável muda o alerta; lacuna não vira 0%", () => {
    const cs = [contrato({ aditivos: [{ valorAcrescimo: 30_000 }] })];
    expect(alertasDeAditivos(cs, { limiarPercentual: 50 }).alertas).toHaveLength(0);
    const r = alertasDeAditivos([
      contrato({ idPncp: "sem-valor", valorOriginal: null, aditivos: [{ valorAcrescimo: 1 }] }),
      contrato({ idPncp: "sem-aditivos", aditivos: null }),
      contrato({ idPncp: "aditivo-sem-fato", aditivos: [{ valorAcrescimo: null }] }),
      contrato({ idPncp: "aditivo-imprensa", aditivos: [{ valorAcrescimo: 90_000, fonte: IMPRENSA }] }),
      contrato({ idPncp: "fonte-imprensa", fonte: IMPRENSA, aditivos: [{ valorAcrescimo: 90_000 }] }),
    ]);
    expect(r.alertas).toHaveLength(0);
    expect(r.contratosAvaliados).toBe(0);
    expect(r.naoCalculados).toHaveLength(4);
    expect(r.descartadosInvalidos).toBe(1);
    expect(r.naoCalculados[0].lacuna).toMatch(/não é 0%/);
    expect(() => alertasDeAditivos([], { limiarPercentual: 0 })).toThrow();
  });

  it("sem contratos = sem-dado explícito", () => {
    const r = alertasDeAditivos([]);
    expect(r.status).toBe("sem-dado");
    expect(r.lacunas[0].motivo).toMatch(/ausência não é 0%/);
  });
});

describe("item 1 · rastro do real", () => {
  const etapa = (p: Partial<RegistroEtapa>): RegistroEtapa => ({
    tipo: "origem", descricao: "Emenda de teste", valor: 500_000, data: "2026-02-01", fonte: FONTE, ...p });

  it("etapa sem documento é nomeada; entrega nunca é afirmada sem documento", () => {
    const r = montarRastro("Obra de teste", [
      etapa({}),
      etapa({ tipo: "empenho-contrato", descricao: "Contrato 001/2026", valor: 480_000 }),
      etapa({ tipo: "pagamento", descricao: "Pagamento 1", valor: 200_000 }),
    ]);
    expect(r.etapas.map((e) => e.status)).toEqual(
      ["documentada", "documentada", "documentada", "sem-documento"]);
    const entrega = r.etapas[3];
    expect(entrega.totalEtapa).toBeNull();
    expect(entrega.lacuna).toMatch(/não afirmamos que foi entregue/);
    expect(r.lacunas.some((l) => l.motivo.startsWith("Entrega:"))).toBe(true);
  });

  it("registro de imprensa não documenta etapa; valor lacuna zera o total (null)", () => {
    const r = montarRastro("X", [
      etapa({ tipo: "entrega", descricao: "Notícia diz que entregou", fonte: IMPRENSA }),
      etapa({ tipo: "pagamento", descricao: "Pagamento sem valor", valor: null }),
      etapa({ tipo: "pagamento", descricao: "Pagamento 2", valor: 10_000 }),
    ]);
    expect(r.registrosDescartados).toBe(1);
    expect(r.etapas[3].status).toBe("sem-documento");
    expect(r.etapas[2].totalEtapa).toBeNull();
    expect(r.etapas[2].lacuna).toMatch(/soma parcial não é total/);
  });

  it("sem nenhum registro: 4 lacunas nomeadas, nenhum total zero", () => {
    const r = montarRastro("X", []);
    expect(r.status).toBe("sem-dado");
    expect(r.etapas).toHaveLength(4);
    expect(r.etapas.every((e) => e.totalEtapa === null && e.lacuna)).toBe(true);
  });
});

describe("item 4 · ranking da cidade", () => {
  const reg = (p: Partial<RegistroContratoCidade>): RegistroContratoCidade => ({
    municipioNome: "Teste", uf: "SP", anoAssinatura: 2026, empresaNome: "Empresa A",
    valor: 100_000, fonte: FONTE, ...p });

  it("metodologia visível, empate compartilha posição, duplicado conta uma vez", () => {
    const r = rankingEmpresasCidade([
      reg({ idPncp: "1", empresaNome: "Empresa B", valor: 300_000 }),
      reg({ idPncp: "2", empresaNome: "Empresa A", valor: 200_000 }),
      reg({ idPncp: "3", empresaNome: "Empresa A", valor: 100_000 }),
      reg({ idPncp: "3", empresaNome: "Empresa A", valor: 100_000 }), // duplicado
      reg({ idPncp: "4", empresaNome: "Empresa C", valor: 100_000 }),
      reg({ idPncp: "5", empresaNome: "Empresa D", valor: null }),
      reg({ idPncp: "6", empresaNome: "Outra Cidade SA", municipioNome: "Outra", valor: 999_999 }),
      reg({ idPncp: "7", empresaNome: "Ano Passado SA", anoAssinatura: 2025, valor: 999_999 }),
    ], { municipioNome: "teste", uf: "sp", ano: 2026 });
    expect(r.status).toBe("ok");
    expect(r.metodologia).toMatch(/Soma do valor dos contratos oficiais \(PNCP\) assinados em 2026/);
    expect(r.metodologia).toMatch(/não é valor pago nem entregue/);
    expect(r.ranking.map((l) => [l.posicao, l.empresaNome, l.totalContratos, l.empate])).toEqual([
      [1, "Empresa A", 300_000, true], [1, "Empresa B", 300_000, true], [3, "Empresa C", 100_000, false]]);
    expect(r.duplicadosIgnorados).toBe(1);
    expect(r.contratosSemValor).toBe(1);
    expect(r.lacunas[0].motivo).toMatch(/ranking é parcial/);
  });

  it("município sem dado = lacuna; só contrato sem valor = não calculado", () => {
    const sem = rankingEmpresasCidade([], { municipioNome: "Teste", uf: "SP", ano: 2026 });
    expect(sem.status).toBe("sem-dado");
    expect(sem.ranking).toEqual([]);
    expect(sem.lacunas[0].motivo).toMatch(/ausência não é total zero/);
    const naoCalc = rankingEmpresasCidade([reg({ valor: null })],
      { municipioNome: "Teste", uf: "SP", ano: 2026 });
    expect(naoCalc.status).toBe("nao-calculado");
    expect(naoCalc.ranking).toEqual([]);
  });

  it("CNPJ agrupa mas não aparece na saída; CPF descarta o registro", () => {
    const r = rankingEmpresasCidade([
      reg({ idPncp: "1", empresaNome: "Empresa A LTDA", empresaDocumento: "12.345.678/0001-90", valor: 10 }),
      reg({ idPncp: "2", empresaNome: "EMPRESA A", empresaDocumento: "12345678000190", valor: 5 }),
      reg({ idPncp: "3", empresaNome: "Pessoa Física", empresaDocumento: "123.456.789-09", valor: 999 }),
    ], { municipioNome: "Teste", uf: "SP", ano: 2026 });
    expect(r.ranking).toHaveLength(1);
    expect(r.ranking[0].totalContratos).toBe(15);
    expect(r.descartadosInvalidos).toBe(1);
    expect(JSON.stringify(r)).not.toContain("12345678000190");
    expect(JSON.stringify(r)).not.toContain("123.456.789");
  });
});

describe("item 5 · preço de referência", () => {
  const item = (p: Partial<ItemCompraOficial>): ItemCompraOficial => ({
    descricaoItem: "Arroz tipo 1", codigoCatalogo: "CAT-1", unidade: "kg",
    precoUnitario: 10, dataCompra: "2026-03-01", fonte: FONTE, ...p });
  const consulta = { codigoCatalogo: "CAT-1", unidade: "kg",
    periodoInicio: "2026-01-01", periodoFim: "2026-06-30" };

  it("mediana com amostra, período e critério; desvio neutro, sem acusação", () => {
    const r = precoDeReferencia(
      [8, 9, 10, 11, 12].map((precoUnitario) => item({ precoUnitario })),
      { ...consulta, precoComparado: 13 });
    expect(r.status).toBe("ok");
    expect(r.mediana).toBe(10); expect(r.amostra).toBe(5);
    expect(r.criterioComparabilidade).toMatch(/código de catálogo \(CAT-1\).*unidade \(kg\).*2026-01-01.*2026-06-30/);
    expect(r.desvio?.percentualEmRelacaoAMediana).toBe(30);
    expect(r.desvio?.leitura).toMatch(/30% acima da mediana/);
    expect(r.nota).toMatch(/não conclui nada/);
    expect(JSON.stringify(r)).not.toMatch(/superfatur|irregular|fraude|crime/i);
    expect(r.limitacoes.length).toBeGreaterThan(0);
  });

  it("amostra abaixo do mínimo: mediana null (lacuna), nunca zero", () => {
    const r = precoDeReferencia([item({ precoUnitario: 10 }), item({ precoUnitario: 20 })], consulta);
    expect(r.status).toBe("amostra-insuficiente");
    expect(r.mediana).toBeNull();
    expect(r.lacunas[0].motivo).toMatch(/abaixo do mínimo de 5/);
    const sem = precoDeReferencia([], consulta);
    expect(sem.status).toBe("sem-dado"); expect(sem.mediana).toBeNull();
  });

  it("incomparável e sem preço ficam fora, contados; imprensa descartada", () => {
    const r = precoDeReferencia([
      ...[8, 9, 10, 11, 12, 13].map((precoUnitario) => item({ precoUnitario })),
      item({ unidade: "saco 5kg", precoUnitario: 50 }),
      item({ codigoCatalogo: "CAT-2", precoUnitario: 50 }),
      item({ dataCompra: "2025-12-31", precoUnitario: 50 }),
      item({ precoUnitario: null }),
      item({ precoUnitario: 50, fonte: IMPRENSA }),
    ], consulta);
    expect(r.amostra).toBe(6);
    expect(r.mediana).toBe(10.5);
    expect(r.itensForaDaAmostra).toEqual({ semPreco: 1, incompativeis: 3, descartadosInvalidos: 1 });
  });
});
