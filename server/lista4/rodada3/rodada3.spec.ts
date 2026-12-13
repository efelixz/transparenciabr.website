import { describe, expect, it } from "vitest";
import type { RreoRow } from "../../fiscal/siconfi";
import { compararIndicadoresCidade, type FonteOficial, type IndicadorOficial } from "./fonte";
import { montarOrcamentoCidade } from "./orcamentoCidade";
import { CATALOGO_SAUDE_CIDADE, montarSaudeCidade } from "./saudeCidade";
import { interpolarIdeb, montarEducacaoCidade, type RegistroEducacaoCidade } from "./educacaoCidade";
import { montarSegurancaCidade, rankingSegurancaCidade, type OcorrenciaOficial } from "./segurancaCidade";
import { CATALOGO_SANEAMENTO_CIDADE, montarSaneamentoCidade } from "./saneamentoCidade";

// FIXTURES FICTÍCIAS: município, valores e datas abaixo não são reais.
const MUNICIPIO = { codigoIbge: "9999999", nome: "Cidade Fictícia", uf: "SP" };
const FONTE: FonteOficial = { nome: "Órgão Oficial Fictício", url: "https://www.gov.br/ficticio", coletadoEm: "2026-12-13" };

const linha = (p: Partial<RreoRow>): RreoRow => ({
  exercicio: 2024, periodo: 6, cod_ibge: 9999999, uf: "SP", anexo: "RREO-Anexo 02",
  coluna: "Despesas Liquidadas Até o Bimestre", cod_conta: "X", conta: "Saúde", valor: 0, ...p,
});

describe("item 11 — orçamento: fórmula, total oficial, sem duplicar subfunção", () => {
  const entrada = {
    ente: MUNICIPIO, ano: 2024, bimestre: 6, fonte: FONTE,
    colunaReceita: "Receitas Realizadas Até o Bimestre",
    colunaDespesa: "Despesas Liquidadas Até o Bimestre",
    receitaLinhas: [
      linha({ anexo: "RREO-Anexo 01", coluna: "Receitas Realizadas Até o Bimestre", conta: "Receitas Correntes", cod_conta: "RC", valor: 800 }),
      linha({ anexo: "RREO-Anexo 01", coluna: "Receitas Realizadas Até o Bimestre", conta: "Receitas de Capital", cod_conta: "RK", valor: 200 }),
      linha({ anexo: "RREO-Anexo 01", coluna: "Receitas Realizadas Até o Bimestre", conta: "Subtotal das Receitas", cod_conta: "SUB", valor: 1000 }),
      linha({ anexo: "RREO-Anexo 01", coluna: "Receitas Realizadas Até o Bimestre", conta: "Total das Receitas", cod_conta: "TOT", valor: 1000 }),
    ],
    despesaLinhas: [
      linha({ conta: "Saúde", cod_conta: "F10", valor: 300 }),
      linha({ conta: "Atenção Básica", cod_conta: "SF301", valor: 180 }), // subfunção: fora
      linha({ conta: "Assistência Hospitalar", cod_conta: "SF302", valor: 120 }), // subfunção: fora
      linha({ conta: "Educação", cod_conta: "F12", valor: 250 }),
      linha({ conta: "Saúde", cod_conta: "F10", valor: 300 }), // duplicata exata: conta 1x
      linha({ conta: "Urbanismo", cod_conta: "F15", valor: null }), // lacuna, não zero
      linha({ conta: "Total das Despesas", cod_conta: "TOT", valor: 1000 }),
      linha({ conta: "Saúde", cod_conta: "F10", valor: 999, exercicio: 2023 }), // outro exercício: fora
    ],
  };

  it("percentual = 100 × parcela ÷ total oficial; subfunção não soma", () => {
    const o = montarOrcamentoCidade(entrada);
    const saude = o.despesa.parcelas.find((p) => p.rotulo === "Saúde")!;
    expect(saude.valorReais).toBe(300); // não 300+180+120, não 600 da duplicata
    expect(saude.percentualDoTotal).toBeCloseTo(30);
    expect(saude.formula).toMatch(/100 ×/);
    expect(o.despesa.totalOficialReais).toBe(1000);
    expect(o.despesa.linhasDetalheIgnoradas).toBe(2);
    expect(o.despesa.duplicatasExatasIgnoradas).toBe(1);
    expect(o.despesa.linhasDeOutroEnteOuExercicioDescartadas).toBe(1);
    const urbanismo = o.despesa.parcelas.find((p) => p.rotulo === "Urbanismo")!;
    expect(urbanismo.valorReais).toBeNull();
    expect(urbanismo.lacuna?.motivo).toMatch(/não R\$ 0/);
    expect(o.receita.parcelas.find((p) => p.rotulo === "Receitas Correntes")!.percentualDoTotal).toBeCloseTo(80);
    expect(o.ano).toBe(2024);
    expect(o.ente.codigoIbge).toBe("9999999");
  });

  it("sem total oficial: valor exibido, percentual null com lacuna", () => {
    const o = montarOrcamentoCidade({
      ...entrada,
      despesaLinhas: entrada.despesaLinhas.filter((l) => !/Total/.test(l.conta)),
    });
    const saude = o.despesa.parcelas.find((p) => p.rotulo === "Saúde")!;
    expect(saude.valorReais).toBe(300);
    expect(saude.percentualDoTotal).toBeNull();
    expect(saude.lacuna?.motivo).toMatch(/Sem total oficial/);
    expect(o.status).toBe("parcial");
  });

  it("total ambíguo também não gera percentual; fonte não oficial é recusada", () => {
    const o = montarOrcamentoCidade({
      ...entrada,
      despesaLinhas: [...entrada.despesaLinhas, linha({ conta: "Total Geral", cod_conta: "TOT2", valor: 1100 })],
    });
    expect(o.despesa.totalOficialReais).toBeNull();
    expect(o.despesa.parcelas.every((p) => p.percentualDoTotal === null)).toBe(true);
    expect(() => montarOrcamentoCidade({ ...entrada, fonte: { ...FONTE, url: "https://exemplo.com/x" } }))
      .toThrow(/recusado/);
  });
});

const indicadorSaude = (p: Partial<IndicadorOficial>): IndicadorOficial => {
  const c = CATALOGO_SAUDE_CIDADE[0];
  return {
    indicadorId: c.id, nome: c.nome, municipio: MUNICIPIO, ano: 2024, valor: 72.5,
    unidade: c.unidade, definicao: c.definicao, fonte: FONTE, ...p,
  };
};

describe("item 12 — saúde: catálogo com ano/unidade/definição; ausente ≠ zero", () => {
  it("valor válido entra; demais itens do catálogo viram lacuna nomeada", () => {
    const s = montarSaudeCidade([indicadorSaude({})], { municipio: MUNICIPIO, ano: 2024 });
    expect(s.indicadores.find((i) => i.indicadorId === "cobertura-aps")!.valor).toBe(72.5);
    const mortalidade = s.indicadores.find((i) => i.indicadorId === "mortalidade-infantil")!;
    expect(mortalidade.valor).toBeNull();
    expect(mortalidade.lacuna?.motivo).toMatch(/não é zero/);
    expect(mortalidade.definicao).toBeTruthy();
    expect(s.status).toBe("parcial");
  });

  it("sem ano, sem definição, unidade divergente ou fora da faixa: recusado", () => {
    const s = montarSaudeCidade([
      indicadorSaude({ ano: null }),
      indicadorSaude({ definicao: "" }),
      indicadorSaude({ unidade: "pessoas" }),
      indicadorSaude({ valor: 150 }),
      indicadorSaude({ fonte: null }),
    ], { municipio: MUNICIPIO, ano: 2024 });
    // ano null cai como outro ano; os demais são recusados com motivos.
    expect(s.recusados.length).toBe(5);
    expect(s.indicadores.every((i) => i.valor === null)).toBe(true);
    expect(s.recusados.flatMap((r) => r.motivos).join(" ")).toMatch(/definição|unidade|faixa|fonte/);
  });

  it("comparação só mesmo indicador/ano/unidade/definição", () => {
    const a = indicadorSaude({});
    const b = indicadorSaude({ municipio: { codigoIbge: "8888888", nome: "Outra Fictícia", uf: "RJ" }, valor: 62.5 });
    const ok = compararIndicadoresCidade(a, b);
    expect(ok.comparavel).toBe(true);
    if (ok.comparavel) expect(ok.diferenca).toBeCloseTo(10);
    expect(compararIndicadoresCidade(a, { ...b, ano: 2023 }).comparavel).toBe(false);
    expect(compararIndicadoresCidade(a, { ...b, definicao: "outra definição" }).comparavel).toBe(false);
    expect(compararIndicadoresCidade(a, { ...b, unidade: "outra" }).comparavel).toBe(false);
  });
});

const registroEdu = (p: Partial<RegistroEducacaoCidade>): RegistroEducacaoCidade => ({
  tipo: "ideb", municipio: MUNICIPIO, ano: 2023, etapa: "anos-iniciais-fundamental",
  rede: "municipal", valor: 5.8, unidade: "índice de 0 a 10",
  definicao: "IDEB dos anos iniciais da rede municipal (INEP).", fonte: FONTE, ...p,
});

describe("item 13 — educação: IDEB bianual sem interpolação", () => {
  const registros = [
    registroEdu({ ano: 2021, valor: 5.4 }),
    registroEdu({ ano: 2023, valor: 5.8 }),
    registroEdu({ tipo: "matricula", ano: 2022, valor: 12345, unidade: "matrículas",
      definicao: "Matrículas do Censo Escolar (INEP)." }),
  ];
  const consulta = { municipio: MUNICIPIO, etapa: "anos-iniciais-fundamental" as const, rede: "municipal" as const };

  it("ano sem IDEB (2022) é lacuna; série só tem pontos observados", () => {
    const e = montarEducacaoCidade(registros, { ...consulta, ano: 2022 });
    expect(e.ideb).toBeNull();
    expect(e.serieIdebObservada.map((p) => p.ano)).toEqual([2021, 2023]);
    expect(e.lacunas[0].motivo).toMatch(/bianual: não interpolamos/);
    expect(e.matricula?.valor).toBe(12345);
    expect(interpolarIdeb().status).toBe("recusado");
  });

  it("ano divulgado entra; sem etapa/rede ou fora de 0–10 é recusado", () => {
    const e = montarEducacaoCidade(
      [...registros, registroEdu({ etapa: null }), registroEdu({ valor: 11 })],
      { ...consulta, ano: 2023 });
    expect(e.ideb?.valor).toBe(5.8);
    expect(e.recusados.flatMap((r) => r.motivos).join(" ")).toMatch(/etapa|faixa 0–10/);
  });
});

const ocorrencia = (p: Partial<OcorrenciaOficial>): OcorrenciaOficial => ({
  indicadorId: "ocorrencia-ficticia", nome: "Ocorrências registradas (indicador fictício)",
  municipio: MUNICIPIO, ano: 2024, periodoRotulo: "janeiro a dezembro de 2024",
  definicao: "Contagem oficial fictícia conforme a definição da base de origem.",
  ocorrencias: 50, populacao: { valor: 100_000, ano: 2024, fonte: FONTE }, fonte: FONTE, ...p,
});

describe("item 14 — segurança: sem ranking, taxa só com população do mesmo ano", () => {
  it("taxa com fórmula quando a população é do mesmo ano", () => {
    const s = montarSegurancaCidade([ocorrencia({})], { municipio: MUNICIPIO, ano: 2024 });
    expect(s.indicadores[0].taxaPor100Mil).toBeCloseTo(50);
    expect(s.indicadores[0].formulaTaxa).toMatch(/100\.000 ×/);
    expect(s.ranking).toBeNull();
    expect(rankingSegurancaCidade().status).toBe("recusado");
  });

  it("população de outro ano: contagem fica, taxa é lacuna", () => {
    const s = montarSegurancaCidade(
      [ocorrencia({ populacao: { valor: 90_000, ano: 2022, fonte: FONTE } })],
      { municipio: MUNICIPIO, ano: 2024 });
    expect(s.indicadores[0].ocorrencias).toBe(50);
    expect(s.indicadores[0].taxaPor100Mil).toBeNull();
    expect(s.indicadores[0].lacunas[0].motivo).toMatch(/mesmo ano/);
  });

  it("sem definição/período ou com linguagem de medo: recusado; sem dado ≠ zero", () => {
    const s = montarSegurancaCidade([
      ocorrencia({ definicao: "" }),
      ocorrencia({ periodoRotulo: "" }),
      ocorrencia({ nome: "Cidade mais violenta do país" }),
    ], { municipio: MUNICIPIO, ano: 2024 });
    expect(s.indicadores).toEqual([]);
    expect(s.recusados.length).toBe(3);
    expect(s.lacunas[0].motivo).toMatch(/não significa zero/);
  });
});

describe("item 15 — saneamento: definição de atendido e lacuna nomeada", () => {
  const agua = CATALOGO_SANEAMENTO_CIDADE[0];
  const valorAgua: IndicadorOficial = {
    indicadorId: agua.id, nome: agua.nome, municipio: MUNICIPIO, ano: 2023, valor: 91.2,
    unidade: agua.unidade, definicao: agua.definicao, fonte: FONTE,
  };

  it("cobertura entra com o que conta como atendido; esgoto sem dado é lacuna nomeada", () => {
    const s = montarSaneamentoCidade([valorAgua], { municipio: MUNICIPIO, ano: 2023 });
    const a = s.indicadores.find((i) => i.indicadorId === "cobertura-agua")!;
    expect(a.valor).toBe(91.2);
    expect(a.oQueContaComoAtendido).toMatch(/rede pública/);
    const esgoto = s.indicadores.find((i) => i.indicadorId === "cobertura-esgoto-coleta")!;
    expect(esgoto.valor).toBeNull();
    expect(esgoto.lacuna?.motivo).toContain("Cidade Fictícia/SP (IBGE 9999999) em 2023");
    expect(esgoto.lacuna?.motivo).toMatch(/não é 0%/);
    expect(esgoto.oQueContaComoAtendido).toMatch(/fossa/);
  });

  it("percentual fora de 0–100 ou de outro município/ano não substitui o dado", () => {
    const s = montarSaneamentoCidade(
      [{ ...valorAgua, valor: 140 }, { ...valorAgua, ano: 2022 }],
      { municipio: MUNICIPIO, ano: 2023 });
    expect(s.indicadores.every((i) => i.valor === null)).toBe(true);
    expect(s.recusados.length).toBe(2);
  });
});
