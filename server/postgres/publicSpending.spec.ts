import { describe, expect, it } from "vitest";
import type { PublicSpendingRecord } from "@shared/public-spending";
import {
  aggregateCpgf,
  aggregateViagens,
  assertComparable,
  assertValidRecord,
  cpgfDownloadUrl,
  decodeLatin1,
  defaultGapsForRole,
  groupRecordsByCategory,
  isOfficialSourceUrl,
  mapNewsToPressLayer,
  matchesPersonAliases,
  parseCpgfCsv,
  parsePtBrMoneyToCents,
  parseViagensCsv,
  perCapitaCents,
  personalRecords,
  structureRecords,
  viagensDownloadUrl,
} from "./publicSpending";

const COLLECTED_AT = "2026-12-12T00:00:00.000Z";

// Amostra no formato real do CPGF (latin-1, ";", aspas, valor pt-BR),
// incluindo linhas "Sigiloso" da Presidência como no extrato 2025-01.
const CPGF_SAMPLE = [
  '"CÓDIGO ÓRGÃO SUPERIOR";"NOME ÓRGÃO SUPERIOR";"CÓDIGO ÓRGÃO";"NOME ÓRGÃO";"CÓDIGO UNIDADE GESTORA";"NOME UNIDADE GESTORA";"ANO EXTRATO";"MÊS EXTRATO";"CPF PORTADOR";"NOME PORTADOR";"CNPJ OU CPF FAVORECIDO";"NOME FAVORECIDO";"TRANSAÇÃO";"DATA TRANSAÇÃO";"VALOR TRANSAÇÃO"',
  '"20000";"Presidência da República";"20101";"Gabinete Pessoal";"110001";"PRESIDENCIA";"2025";"01";"***.111.222-**";"SERVIDOR EXEMPLO";"12345678000199";"LOJA EXEMPLO LTDA";"COMPRA A/V - R$ - APRES";"10/01/2025";"1.234,56"',
  '"20000";"Presidência da República";"60000";"Gabinete da Vice-Presidência da República";"110766";"VICE-PRESIDENCIA";"2025";"01";"";"Sigiloso";"-11";"Sigiloso";"Informações protegidas por sigilo";"";"14,19"',
  '"20000";"Presidência da República";"60000";"Gabinete da Vice-Presidência da República";"110766";"VICE-PRESIDENCIA";"2025";"01";"";"Sigiloso";"-11";"Sigiloso";"Informações protegidas por sigilo";"";"985,81"',
].join("\n");

// Amostra no formato real de Viagens (SCDP), com os valores reais do Lula em 2025
// e um homônimo parcial ("JANJAR") que não pode casar com "Janja".
const VIAGENS_SAMPLE = [
  '"Identificador do processo de viagem";"Número da Proposta (PCDP)";"Situação";"Viagem Urgente";"Justificativa Urgência Viagem";"Código do órgão superior";"Nome do órgão superior";"Código órgão solicitante";"Nome órgão solicitante";"CPF viajante";"Nome";"Cargo";"Função";"Descrição Função";"Período - Data de início";"Período - Data de fim";"Destinos";"Motivo";"Valor diárias";"Valor passagens";"Valor devolução";"Valor outros gastos"',
  '"1";"000001/25";"Realizada";"NÃO";"Sem informação";"20000";"Presidência da República";"20101";"Gabinete Pessoal";"***.000.000-**";"LUIZ INACIO LULA DA SILVA";"PRESIDENTE DA REPUBLICA";"";"";"11/10/2025";"12/10/2025";"Roma/Itália";"Viagem oficial";"0,00";"0,00";"0,00";"997,84"',
  '"2";"000002/25";"Realizada";"NÃO";"Sem informação";"20000";"Presidência da República";"20101";"Gabinete Pessoal";"***.000.000-**";"LUIZ INACIO LULA DA SILVA";"PRESIDENTE DA REPUBLICA";"";"";"21/10/2025";"22/10/2025";"Kuala Lumpur/Malásia";"Viagem oficial";"0,00";"0,00";"0,00";"2.006,81"',
  '"3";"000003/25";"Realizada";"NÃO";"Sem informação";"52000";"Ministério da Defesa";"52111";"Comando da Aeronáutica";"***.000.000-**";"ROVIAN ALEXANDRE JANJAR";"";"Sargento";"Sargentos";"07/04/2025";"08/04/2025";"Brasília/DF";"Curso";"2.047,50";"0,00";"0,00";"0,00"',
].join("\n");

const baseRecord = (overrides: Partial<PublicSpendingRecord> = {}): PublicSpendingRecord => ({
  category: "diarias_viagens",
  isStructure: false,
  amountCents: 100_00,
  period: "2025",
  payerOrganization: "Presidência da República",
  description: "exemplo",
  sourceName: "Portal da Transparência (CGU)",
  sourceUrl: viagensDownloadUrl("2025"),
  collectedAt: COLLECTED_AT,
  limitation: null,
  recordCount: 1,
  ...overrides,
});

describe("parse de valores e CSV", () => {
  it("converte valor pt-BR para centavos sem float", () => {
    expect(parsePtBrMoneyToCents("1.454.014,28")).toBe(145_401_428);
    expect(parsePtBrMoneyToCents("0,00")).toBe(0);
    expect(parsePtBrMoneyToCents("14,19")).toBe(1419);
    expect(parsePtBrMoneyToCents("")).toBeNull();
    expect(parsePtBrMoneyToCents("abc")).toBeNull();
  });

  it("decodifica latin-1 e parseia o CPGF", () => {
    const latin1 = Buffer.from(CPGF_SAMPLE, "latin1");
    const rows = parseCpgfCsv(decodeLatin1(latin1));
    expect(rows).toHaveLength(3);
    expect(rows[0].orgaoSuperiorNome).toBe("Presidência da República");
    expect(rows[0].valorCents).toBe(123_456);
    expect(rows[0].sealed).toBe(false);
    expect(rows[1].sealed).toBe(true);
  });

  it("parseia viagens com componentes separados", () => {
    const rows = parseViagensCsv(VIAGENS_SAMPLE);
    expect(rows).toHaveLength(3);
    expect(rows[0].outrosGastosCents).toBe(99_784);
    expect(rows[1].outrosGastosCents).toBe(200_681);
  });

  it("casa nome só por igualdade normalizada, nunca substring", () => {
    expect(matchesPersonAliases("LUIZ INACIO LULA DA SILVA", ["Luiz Inácio Lula da Silva"])).toBe(true);
    expect(matchesPersonAliases("ROVIAN ALEXANDRE JANJAR", ["JANJA", "ROSANGELA LULA DA SILVA"])).toBe(false);
  });
});

describe("agregação CPGF: sigilo vira lacuna, estrutura não vira pessoal", () => {
  const rows = parseCpgfCsv(CPGF_SAMPLE);
  const aggregation = aggregateCpgf(rows, {
    period: "2025-01",
    sourceUrl: cpgfDownloadUrl("202501"),
    collectedAt: COLLECTED_AT,
  });

  it("sigilo vira PublicSpendingGap com sealedAmountCents e contagem", () => {
    expect(aggregation.sealedRows).toBe(2);
    expect(aggregation.gaps).toHaveLength(1);
    expect(aggregation.gaps[0].subjectName).toBe("Presidência da República");
    expect(aggregation.gaps[0].gap.reason).toBe("sigilo");
    expect(aggregation.gaps[0].gap.sealedAmountCents).toBe(100_000);
    expect(aggregation.gaps[0].gap.sealedRecordCount).toBe(2);
  });

  it("portador identificado vira registro pessoal de cartão; órgão vira estrutura", () => {
    expect(aggregation.byHolder).toHaveLength(1);
    expect(aggregation.byHolder[0].record.category).toBe("cartao_corporativo");
    expect(aggregation.byHolder[0].record.isStructure).toBe(false);
    expect(aggregation.byHolder[0].record.amountCents).toBe(123_456);

    expect(aggregation.byOrganization).toHaveLength(1);
    const org = aggregation.byOrganization[0].record;
    expect(org.category).toBe("estrutura_gabinete");
    expect(org.isStructure).toBe(true);
    // Estrutura soma só linhas identificadas; sigilo fica na lacuna.
    expect(org.amountCents).toBe(123_456);
  });

  it("estrutura nunca aparece entre registros pessoais", () => {
    const all = [...aggregation.byHolder, ...aggregation.byOrganization].map((e) => e.record);
    expect(personalRecords(all)).toHaveLength(1);
    expect(structureRecords(all)).toHaveLength(1);
    const forced = assertValidRecord(baseRecord({ category: "estrutura_gabinete", isStructure: false }));
    expect(forced.isStructure).toBe(true);
  });
});

describe("agregação de viagens", () => {
  it("agrupa por viajante e por órgão sem misturar categorias", () => {
    const aggregation = aggregateViagens(parseViagensCsv(VIAGENS_SAMPLE), {
      period: "2025",
      sourceUrl: viagensDownloadUrl("2025"),
      collectedAt: COLLECTED_AT,
    });
    const lula = aggregation.byTraveler.find((e) => e.subjectName.includes("LULA"));
    expect(lula?.record.category).toBe("diarias_viagens");
    expect(lula?.record.amountCents).toBe(300_465);
    expect(lula?.record.recordCount).toBe(2);
    const presidencia = aggregation.byOrganization.find((e) => e.subjectName.includes("Presidência"));
    expect(presidencia?.record.category).toBe("eventos_viagens_orgao");
    expect(presidencia?.record.isStructure).toBe(true);
  });

  it("agrupa por categoria sem produzir total entre categorias", () => {
    const grouped = groupRecordsByCategory([
      baseRecord(),
      baseRecord({ category: "cartao_corporativo", period: "2025-01" }),
      baseRecord({ category: "estrutura_gabinete", isStructure: true }),
    ]);
    expect(Object.keys(grouped).sort()).toEqual([
      "cartao_corporativo",
      "diarias_viagens",
      "estrutura_gabinete",
    ]);
    expect(grouped.diarias_viagens).toHaveLength(1);
  });
});

describe("fonte obrigatória e guardas", () => {
  it("rejeita registro sem sourceUrl https oficial", () => {
    expect(isOfficialSourceUrl("https://portaldatransparencia.gov.br/download-de-dados/cpgf/202501")).toBe(true);
    expect(isOfficialSourceUrl("http://portaldatransparencia.gov.br/x")).toBe(false);
    expect(isOfficialSourceUrl("https://exemplo.com/x")).toBe(false);
    expect(() => assertValidRecord(baseRecord({ sourceUrl: "" }))).toThrow(/rejeitado/);
    expect(() => assertValidRecord(baseRecord({ sourceUrl: "https://noticia.example.com/materia" }))).toThrow(
      /rejeitado/,
    );
    expect(() =>
      aggregateCpgf([], { period: "2025-01", sourceUrl: "https://exemplo.com", collectedAt: COLLECTED_AT }),
    ).toThrow(/rejeitada/);
  });

  it("comparação entre pares só na mesma categoria e período", () => {
    expect(() => assertComparable(baseRecord(), baseRecord())).not.toThrow();
    expect(() => assertComparable(baseRecord(), baseRecord({ category: "cartao_corporativo" }))).toThrow(
      /categorias diferentes/,
    );
    expect(() => assertComparable(baseRecord(), baseRecord({ period: "2024" }))).toThrow(/períodos diferentes/);
    expect(() =>
      assertComparable(
        baseRecord({ category: "estrutura_gabinete", isStructure: true }),
        baseRecord({ category: "estrutura_gabinete", isStructure: false }),
      ),
    ).toThrow(/estrutura/);
  });

  it("per capita só com ano compatível", () => {
    expect(perCapitaCents(baseRecord({ amountCents: 1000 }), 100, 2025)).toBe(10);
    expect(perCapitaCents(baseRecord({ period: "2025-01", amountCents: 1000 }), 100, 2025)).toBe(10);
    expect(() => perCapitaCents(baseRecord(), 100, 2024)).toThrow(/ano compatível/);
    expect(() => perCapitaCents(baseRecord(), 0, 2025)).toThrow(/positiva/);
  });
});

describe("lacunas padrão e camada de imprensa", () => {
  it("primeira-dama: remuneração não aplicável com descrição cuidadosa, sem afirmar valor", () => {
    const gaps = defaultGapsForRole("Primeira-dama");
    const remuneracao = gaps.find((g) => g.category === "remuneracao");
    expect(remuneracao?.reason).toBe("nao_aplicavel");
    expect(remuneracao?.description).toMatch(/não.*afirma nenhum valor/i);
    expect(remuneracao?.sealedAmountCents).toBeNull();
  });

  it("sem importação, demais categorias são aguardando_importacao (não zero)", () => {
    const gaps = defaultGapsForRole("Presidente da República", new Set(["diarias_viagens"]));
    expect(gaps.find((g) => g.category === "diarias_viagens")).toBeUndefined();
    expect(gaps.find((g) => g.category === "cartao_corporativo")?.reason).toBe("aguardando_importacao");
    expect(gaps.find((g) => g.category === "cota_parlamentar")?.reason).toBe("nao_aplicavel");
  });

  it("imprensa: deduplica republicação e nunca inventa valor alegado", () => {
    const press = mapNewsToPressLayer([
      { title: "Matéria X", url: "https://a.example.com/1", publisher: "A", published_at: "2025-01-01" },
      { title: "Matéria X", url: "https://b.example.com/2", publisher: "B", published_at: "2025-01-02" },
      { title: "Matéria Y", url: "https://a.example.com/3", publisher: null, published_at: null },
    ]);
    expect(press).toHaveLength(2);
    expect(press[0].republicationCount).toBe(1);
    expect(press.every((item) => item.allegedAmountCents === null)).toBe(true);
  });
});
