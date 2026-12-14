/**
 * Lista 50 · Rodada 3 (21–30) — testes da ligação. Fixtures SINTÉTICAS no
 * formato das fontes (cidade fictícia IBGE 9999999); nenhum valor daqui é
 * dado real nem vai para produção.
 */
import { describe, expect, it } from "vitest";
import type { RreoRow } from "../../fiscal/siconfi";
import type { IndicadorOficial } from "../../lista4/rodada3/fonte";
import { CATALOGO_SAUDE_CIDADE } from "../../lista4/rodada3/saudeCidade";
import { TRANSPORTE_SAO_PAULO_SP } from "../../local/transporte";
import {
  adaptarContratoCompleto, adaptarContratosCidade, parseAditivosPncp, parseItensCompraPncp,
  type LinhaContratoPncp,
} from "./adaptadoresPncp";
import { escolherColunaExecucao, montarOrcamentoLigado, FONTE_SICONFI } from "./orcamentoLigado";
import { montarCombustivelLigado, montarTransporteLigado } from "./combustivelTransporte";
import { montarComparacaoLigada, montarIndicadoresLigados } from "./indicadoresLigados";
import { montarPaginaMunicipio, montarRankingLigado, montarRastroLigado, montarAditivosLigado, montarPrecoLigado } from "./paginaMunicipio";
import { criarLoadersPadrao } from "./loadersPadrao";
import type { LoadersRodada3, MunicipioRef } from "./tipos";

const CIDADE: MunicipioRef = { codigoIbge: "9999999", nome: "Cidade Fictícia", uf: "SP" };
const SP: MunicipioRef = { codigoIbge: "3550308", nome: "São Paulo", uf: "SP" };
const FONTE = { nome: "Órgão Oficial Fictício", url: "https://exemplo.gov.br/dados", coletadoEm: "2026-01-10" };

const linhaPncp = (extra: Partial<LinhaContratoPncp> = {}): LinhaContratoPncp => ({
  pncp_id: "00000000000100-2-000001/2024",
  organization_name: "Prefeitura Fictícia",
  supplier_name: "Empresa Fictícia LTDA",
  supplier_cnpj: "11222333000181",
  supplier_type: "PJ",
  contract_object: "Objeto fictício de teste",
  initial_value: "100000.00",
  global_value: "130000.00",
  state: "SP",
  city: "Cidade Fictícia",
  publication_date: "2024-02-01",
  signing_date: "2024-01-15",
  start_date: "2024-02-01",
  end_date: "2025-02-01",
  source_url: "https://pncp.gov.br/app/contratos/00000000000100/2024/1",
  collected_at: "2026-01-10T00:00:00Z",
  ...extra,
});

const rreo = (extra: Partial<RreoRow>): RreoRow => ({
  exercicio: 2024, periodo: 6, cod_ibge: 9999999, uf: "SP",
  anexo: "RREO-Anexo 01", coluna: "Até o Bimestre (c)", cod_conta: "X",
  conta: "Receitas Correntes", valor: 600, ...extra,
});

describe("item 23 — adaptador PNCP do ranking", () => {
  it("ano é o de assinatura; sem assinatura fica fora e contado; valor é contratado", () => {
    const { registros, semDataAssinatura } = adaptarContratosCidade([
      linhaPncp(),
      linhaPncp({ pncp_id: "b", signing_date: null }),
      linhaPncp({ pncp_id: "c", supplier_type: "PF", supplier_cnpj: "12345678901" }),
    ]);
    expect(semDataAssinatura).toBe(1);
    expect(registros).toHaveLength(2);
    expect(registros[0].anoAssinatura).toBe(2024);
    expect(registros[0].valor).toBe(130000);
    // CPF nunca vira chave: pessoa física agrupa por nome.
    expect(registros[1].empresaDocumento).toBeNull();
  });

  it("ranking ligado rotula contratado ≠ pago", async () => {
    const loaders: LoadersRodada3 = {
      contratosCidade: async () => adaptarContratosCidade([linhaPncp()]),
    };
    const secao = await montarRankingLigado({ municipio: CIDADE, ano: 2024 }, loaders);
    expect(secao.dados?.ranking[0].totalContratos).toBe(130000);
    expect(secao.lacunas.some((l) => /CONTRATADO/.test(l.motivo) && /não é valor pago/.test(l.motivo))).toBe(true);
  });
});

describe("itens 24/25 — contrato completo, rastro e aditivos", () => {
  it("aditivos desconhecidos (null), nunca [] inventado", () => {
    expect(adaptarContratoCompleto(linhaPncp()).aditivos).toBeNull();
  });

  it("rastro documenta só empenho/contrato; pagamento/entrega lacuna; sem soma entre etapas", async () => {
    const loaders: LoadersRodada3 = {
      contratoPorId: async () => adaptarContratoCompleto(linhaPncp()),
    };
    const secao = await montarRastroLigado("00000000000100-2-000001/2024", loaders);
    const etapas = Object.fromEntries(secao.dados!.etapas.map((e) => [e.tipo, e]));
    expect(etapas["empenho-contrato"].status).toBe("documentada");
    expect(etapas["pagamento"].status).toBe("sem-documento");
    expect(etapas["entrega"].status).toBe("sem-documento");
    expect(etapas["origem"].status).toBe("sem-documento");
    expect(secao.dados!.nota).toMatch(/não são somados/);
  });

  it("alerta com aditivos desconhecidos = não calculado, sem declarar irregularidade", async () => {
    const loaders: LoadersRodada3 = {
      contratosCompletos: async () => [adaptarContratoCompleto(linhaPncp())],
    };
    const secao = await montarAditivosLigado({ municipio: CIDADE, ano: 2024, limiarPercentual: 25 }, loaders);
    expect(secao.dados?.alertas).toEqual([]);
    expect(secao.dados?.naoCalculados[0].lacuna).toMatch(/desconhecidos/);
    expect(secao.dados?.nota).toMatch(/Não declara irregularidade/);
    expect(secao.dados?.formula).toContain("25%");
  });

  it("parser de aditivos PNCP: campo ausente vira null, não zero", () => {
    const aditivos = parseAditivosPncp(
      [{ numeroTermoAditivo: "1", dataAssinatura: "2024-06-01", valorAcrescimo: 30000 }, { objetoTermo: "prazo" }],
      FONTE,
    );
    expect(aditivos[0].valorAcrescimo).toBe(30000);
    expect(aditivos[1].valorAcrescimo).toBeNull();
  });
});

describe("item 26 — preço de referência ligado", () => {
  it("parser só aceita preço homologado; estimado sozinho fica fora e contado", () => {
    const { itens, semPrecoHomologado, descartados } = parseItensCompraPncp([
      { descricao: "Item fictício", unidadeMedida: "un", dataCompra: "2024-03-01", valorUnitarioHomologado: 10 },
      { descricao: "Item fictício", unidadeMedida: "un", dataCompra: "2024-03-02", valorUnitarioEstimado: 12 },
      { unidadeMedida: "un" },
    ], FONTE);
    expect(itens).toHaveLength(1);
    expect(semPrecoHomologado).toBe(1);
    expect(descartados).toBe(1);
  });

  it("sem loader de itens = lacuna, sem acusação de preço", async () => {
    const secao = await montarPrecoLigado(
      { municipio: CIDADE, ano: 2024, unidade: "un", descricaoItem: "x", periodoInicio: "2024-01-01", periodoFim: "2024-12-31" },
      {},
    );
    expect(secao.status).toBe("lacuna");
    expect(secao.lacunas[0].motivo).toMatch(/nenhum preço é acusado/);
  });
});

describe("item 22 — orçamento ligado (Siconfi/RREO)", () => {
  const receita = [
    rreo({ coluna: "RECEITAS REALIZADAS Até o Bimestre (c)", conta: "Receitas Correntes", valor: 600 }),
    rreo({ coluna: "RECEITAS REALIZADAS Até o Bimestre (c)", conta: "Receitas de Capital", valor: 400 }),
    rreo({ coluna: "RECEITAS REALIZADAS Até o Bimestre (c)", conta: "TOTAL DAS RECEITAS (III)", valor: 1000 }),
    rreo({ coluna: "PREVISÃO INICIAL", conta: "TOTAL DAS RECEITAS (III)", valor: 9999 }),
  ];
  const despesa = [
    rreo({ anexo: "RREO-Anexo 02", coluna: "DESPESAS LIQUIDADAS ATÉ O BIMESTRE (h)", conta: "Saúde", valor: 250 }),
    rreo({ anexo: "RREO-Anexo 02", coluna: "DESPESAS LIQUIDADAS ATÉ O BIMESTRE (h)", conta: "TOTAL (XII)", valor: 1000 }),
  ];

  it("escolhe a coluna de execução presente nos dados, não chuta nome", () => {
    expect(escolherColunaExecucao(receita, "receita")).toContain("REALIZADAS");
    expect(escolherColunaExecucao(despesa, "despesa")).toContain("LIQUIDADAS");
    expect(escolherColunaExecucao([rreo({ coluna: "PREVISÃO" })], "receita")).toBeNull();
  });

  it("percentual só sobre total oficial, com fórmula visível", async () => {
    const loaders: LoadersRodada3 = {
      orcamentoLinhas: async () => ({ receita, despesa, fonte: FONTE_SICONFI("2026-01-10") }),
    };
    const secao = await montarOrcamentoLigado({ municipio: CIDADE, ano: 2024, bimestre: 6 }, loaders);
    const saude = secao.dados!.despesa.parcelas.find((p) => p.rotulo === "Saúde");
    expect(saude?.percentualDoTotal).toBe(25);
    expect(secao.dados!.formula).toMatch(/total oficial/);
  });

  it("sem coluna identificável = lacuna listando colunas, sem percentual", async () => {
    const loaders: LoadersRodada3 = {
      orcamentoLinhas: async () => ({ receita: [rreo({ coluna: "PREVISÃO INICIAL" })], despesa, fonte: FONTE_SICONFI("2026-01-10") }),
    };
    const secao = await montarOrcamentoLigado({ municipio: CIDADE, ano: 2024, bimestre: 6 }, loaders);
    expect(secao.status).toBe("lacuna");
    expect(secao.lacunas[0].motivo).toContain("PREVISÃO INICIAL");
  });
});

describe("item 27 — combustível ANP ligado", () => {
  const resultadoOk = {
    municipio: { ibgeId: 9999999, nome: "Cidade Fictícia", uf: "SP" },
    unidade: "R$/litro",
    serie: [{ semanaInicio: "2026-01-04", coletas: 3, precoMedio: 5.5, precoMinimo: 5.2, precoMaximo: 5.9, primeiraColeta: "2026-01-05", ultimaColeta: "2026-01-09", arquivoUrl: "https://www.gov.br/anp/x.csv", coletadoEm: "2026-01-10" }],
    comparacao: { semanaInicio: "2026-01-04", estado: { precoMedioPonderado: 5.6, coletas: 100, municipios: 20 }, nacional: null },
    cobertura: { semanaMaisRecente: "2026-01-04", municipiosNaSemanaMaisRecente: 20, coletadoEm: "2026-01-10" },
  };

  it("amostra/semana/comparação presentes; amostra pequena sinalizada", async () => {
    const secao = await montarCombustivelLigado(CIDADE, "GASOLINA", { combustivel: async () => resultadoOk });
    expect(secao.dados?.coletasSemanaMaisRecente).toBe(3);
    expect(secao.dados?.amostraPequena).toBe(true);
    expect(secao.dados?.comparacao?.estado?.precoMedioPonderado).toBe(5.6);
    expect(secao.status).toBe("parcial");
  });

  it("série de outra cidade é descartada (anti-piloto)", async () => {
    const secao = await montarCombustivelLigado(CIDADE, "GASOLINA", {
      combustivel: async () => ({ ...resultadoOk, municipio: { ibgeId: 3550308, nome: "São Paulo", uf: "SP" } }),
    });
    expect(secao.status).toBe("lacuna");
    expect(secao.lacunas[0].motivo).toMatch(/outro município/);
  });

  it("município fora da amostra ≠ sem dados importados", async () => {
    const secao = await montarCombustivelLigado(CIDADE, "GASOLINA", {
      combustivel: async () => ({ municipio: null, unidade: null, serie: [], comparacao: null, cobertura: resultadoOk.cobertura }),
    });
    expect(secao.dados?.estado).toBe("municipio-sem-coleta");
  });
});

describe("item 28 — transporte além de SP", () => {
  it("cidade sem registro: lacuna honesta + checklist, sem tarifa de SP", () => {
    const secao = montarTransporteLigado(CIDADE, [TRANSPORTE_SAO_PAULO_SP]);
    expect(secao.status).toBe("lacuna");
    expect(secao.dados?.resposta.tarifa).toBeNull();
    expect(secao.dados?.faltaMapear.length).toBeGreaterThan(0);
    expect(secao.lacunas[0].motivo).toMatch(/NÃO são usados/);
  });

  it("piloto SP continua respondendo o próprio registro", () => {
    const secao = montarTransporteLigado(SP, [TRANSPORTE_SAO_PAULO_SP]);
    expect(secao.dados?.resposta.tarifa?.basicaOnibus).toBeGreaterThan(0);
    expect(secao.dados?.faltaMapear).toEqual([]);
  });
});

describe("itens 29/30 — indicadores e comparação ligados", () => {
  const indicadorSaude = (municipio: MunicipioRef, valor: number): IndicadorOficial => {
    const cat = CATALOGO_SAUDE_CIDADE[0];
    return {
      indicadorId: cat.id, nome: cat.nome, municipio, ano: 2024, valor,
      unidade: cat.unidade, definicao: cat.definicao, fonte: FONTE,
    };
  };

  it("sem loaders: catálogos em lacuna com ano/definição, áreas nomeadas", async () => {
    const secao = await montarIndicadoresLigados({ municipio: CIDADE, ano: 2024 }, {});
    expect(secao.status).toBe("lacuna");
    expect(secao.dados?.areasSemLoader).toHaveLength(4);
    expect(secao.dados?.saude.indicadores.every((i) => i.valor === null && i.definicao && i.ano === 2024)).toBe(true);
  });

  it("comparação mesma régua/ano, sem vencedora; cidade sem registro fora da tabela", async () => {
    const outra: MunicipioRef = { codigoIbge: "3509502", nome: "Campinas", uf: "SP" };
    const terceira: MunicipioRef = { codigoIbge: "3304557", nome: "Rio de Janeiro", uf: "RJ" };
    const loaders: LoadersRodada3 = {
      indicadoresComparacao: async () => [indicadorSaude(CIDADE, 80), indicadorSaude(outra, 70)],
    };
    const secao = await montarComparacaoLigada(
      { indicadorId: CATALOGO_SAUDE_CIDADE[0].id, ano: 2024, municipios: [CIDADE, outra, terceira] }, loaders);
    expect(secao.dados?.resultado.status).toBe("comparavel");
    expect(secao.dados?.semRegistro).toEqual([terceira]);
    expect(secao.dados?.aviso).toMatch(/Não há vencedora/);
    expect(JSON.stringify(secao.dados)).not.toMatch(/vencedora":|melhorCidade/);
  });

  it("anos diferentes não comparam (registro de outro ano não entra)", async () => {
    const outra: MunicipioRef = { codigoIbge: "3509502", nome: "Campinas", uf: "SP" };
    const loaders: LoadersRodada3 = {
      indicadoresComparacao: async () => [
        indicadorSaude(CIDADE, 80),
        { ...indicadorSaude(outra, 70), ano: 2023 },
      ],
    };
    const secao = await montarComparacaoLigada(
      { indicadorId: CATALOGO_SAUDE_CIDADE[0].id, ano: 2024, municipios: [CIDADE, outra] }, loaders);
    expect(secao.status).toBe("lacuna");
    expect(secao.lacunas[0].motivo).toMatch(/não entra com zero/);
  });
});

describe("item 21 — página do município ligada", () => {
  it("sem nenhum loader: todas as seções em lacuna, cobertura honesta, sem piloto", async () => {
    const pagina = await montarPaginaMunicipio({ municipio: CIDADE, ano: 2024 }, {});
    expect(pagina.cobertura.totalSecoes).toBe(6);
    expect(pagina.cobertura.lacunas).toBe(6);
    expect(pagina.nota).toMatch(/Nenhuma seção usa dado de outra cidade/);
    expect(JSON.stringify(pagina)).not.toContain("3550308");
  });

  it("erro de um loader isola a seção e não derruba a página", async () => {
    const pagina = await montarPaginaMunicipio(
      { municipio: CIDADE, ano: 2024 },
      { contratosCidade: async () => { throw new Error("banco fora (teste)"); } },
    );
    expect(pagina.secoes.contratosRanking.status).toBe("indisponivel");
    expect(pagina.secoes.orcamento.status).toBe("lacuna");
    expect(pagina.cobertura.indisponiveis).toBe(1);
  });
});

describe("loaders padrão (pool/fetch injetados, sem banco nem rede)", () => {
  it("contratos da cidade consultam public_contracts por UF+nome", async () => {
    const consultas: { sql: string; params?: unknown[] }[] = [];
    const loaders = criarLoadersPadrao({
      pool: { query: async (sql, params) => { consultas.push({ sql, params }); return { rows: [linhaPncp()] }; } },
      hojeIso: () => "2026-01-10",
    });
    const { registros } = await loaders.contratosCidade!({ municipio: CIDADE, ano: 2024 });
    expect(registros).toHaveLength(1);
    expect(consultas[0].sql).toContain("public_contracts");
    expect(consultas[0].params).toEqual(["SP", "Cidade Fictícia"]);
    // Indicadores/itens sem loader padrão = lacuna nomeada nas seções.
    expect(loaders.indicadores).toBeUndefined();
    expect(loaders.itensCompra).toBeUndefined();
  });

  it("orçamento busca Anexos 01/02 esfera M do ente pedido", async () => {
    const chamadas: unknown[] = [];
    const loaders = criarLoadersPadrao({
      buscarRreo: async (query) => { chamadas.push(query); return []; },
      hojeIso: () => "2026-01-10",
    });
    await loaders.orcamentoLinhas!({ municipio: CIDADE, ano: 2024, bimestre: 6 });
    expect(chamadas).toEqual([
      { year: 2024, period: 6, ibgeCode: 9999999, sphere: "M", annex: "RREO-Anexo 01" },
      { year: 2024, period: 6, ibgeCode: 9999999, sphere: "M", annex: "RREO-Anexo 02" },
    ]);
  });
});
