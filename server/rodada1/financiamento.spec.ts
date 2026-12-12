import { describe, expect, it } from "vitest";
import { buildFinanciamentoResumo, removerDocumentos, type FinanciamentoEntrada } from "./financiamento";

const HASH = "a".repeat(64);

const entradas: FinanciamentoEntrada[] = [
  {
    electionYear: 2022,
    totalCents: 1_000_000_00,
    receiptCount: 120,
    receiptDocumentCount: 110,
    donorCount: 80,
    sourceGeneratedAt: "2023-01-10",
    missingDonorNameCount: 2,
    missingReceiptIdCount: 0,
    byDonorKind: [
      { kind: "pessoaFisica", totalCents: 600_000_00, receiptCount: 100 },
      { kind: "pessoaJuridica", totalCents: 300_000_00, receiptCount: 5 },
      { kind: "naoIdentificado", totalCents: 100_000_00, receiptCount: 15 },
    ],
    sumarioTop10: [
      { donor: "EMPRESA EXEMPLO LTDA", amount: 200_000, donorKind: "pessoaJuridica", donorHash: HASH },
      { donor: "Pessoa Exemplo", amount: 50_000, donorKind: "pessoaFisica" },
    ],
  },
  {
    electionYear: 2018,
    totalCents: 500_000_00,
    receiptCount: 60,
    receiptDocumentCount: 60,
    donorCount: 40,
    sourceGeneratedAt: "2019-01-10",
    missingDonorNameCount: 0,
    missingReceiptIdCount: 0,
    // sem byDonorKind: edição antiga não coletada -> parcial, nunca zero
    sumarioTop10: [
      { donor: "EMPRESA EXEMPLO LTDA", amount: 100_000, donorKind: "pessoaJuridica", donorHash: HASH },
    ],
  },
];

describe("quem financia quem (TSE)", () => {
  it("separa PF/PJ/não identificado e marca parcial quando falta um ano", () => {
    const resumo = buildFinanciamentoResumo(entradas);
    expect(resumo.eleicoes).toEqual([2018, 2022]);
    expect(resumo.totalDeclaradoCents).toBe(1_500_000_00);
    expect(resumo.porTipoParcial).toBe(true);
    const pf = resumo.porTipoDoador.find((t) => t.tipo === "pessoaFisica");
    const pj = resumo.porTipoDoador.find((t) => t.tipo === "pessoaJuridica");
    expect(pf?.totalCents).toBe(600_000_00);
    expect(pf?.percentualDoTotal).toBe(60);
    expect(pj?.percentualDoTotal).toBe(30);
    expect(resumo.lacunas.join(" ")).toMatch(/2018 sem separação PF\/PJ/);
  });

  it("agrega top doador entre eleições pelo hash e exibe só hash truncado", () => {
    const resumo = buildFinanciamentoResumo(entradas);
    expect(resumo.topDoadores[0]).toMatchObject({
      nomeDeclarado: "EMPRESA EXEMPLO LTDA",
      tipo: "pessoaJuridica",
      totalCents: 300_000_00,
      eleicoes: [2018, 2022],
      hashExibicao: "a".repeat(12),
      vinculo: null,
    });
  });

  it("anti-vazamento: documento em campo ou no nome nunca sai no JSON", () => {
    const sujas: FinanciamentoEntrada[] = [
      {
        ...entradas[0],
        sumarioTop10: [
          {
            donor: "123.456.789-09",
            amount: 10_000,
            donorKind: "pessoaFisica",
            cpf: "12345678909",
            NR_CPF_CNPJ_DOADOR: "123.456.789-09",
          } as never,
          {
            donor: "Empresa CNPJ no campo",
            amount: 20_000,
            donorKind: "pessoaJuridica",
            cnpj: "12.345.678/0001-90",
          } as never,
        ],
      },
    ];
    const resumo = buildFinanciamentoResumo(sujas);
    const json = JSON.stringify(resumo);
    expect(json).not.toContain("12345678909");
    expect(json).not.toContain("123.456.789-09");
    expect(json).not.toContain("12.345.678/0001-90");
    // A palavra CPF/CNPJ pode aparecer no texto de limitação; campo, nunca.
    expect(json).not.toContain('"cpf"');
    expect(json).not.toContain('"cnpj"');
    expect(json).not.toContain("NR_CPF_CNPJ_DOADOR");
    expect(resumo.topDoadores.some((d) => d.nomeDeclarado.includes("documento não exibido"))).toBe(true);
  });

  it("removerDocumentos limpa payload aninhado", () => {
    const limpo = removerDocumentos({ a: { cpfDoador: "111", nome: "X" }, lista: [{ cnpj: "222", v: 1 }] });
    expect(JSON.stringify(limpo)).toBe('{"a":{"nome":"X"},"lista":[{"v":1}]}');
  });

  it("vínculo só com verificação explícita e fonte https", () => {
    const semVerificacao = buildFinanciamentoResumo(entradas, {
      vinculosVerificados: {
        [HASH]: { slug: "empresa-exemplo", rotulo: "Empresa Exemplo", verificado: false as never, fonteUrl: "https://example.org" },
      },
    });
    expect(semVerificacao.topDoadores[0].vinculo).toBeNull();

    const comVerificacao = buildFinanciamentoResumo(entradas, {
      vinculosVerificados: {
        [HASH]: {
          slug: "empresa-exemplo",
          rotulo: "Empresa Exemplo (vínculo verificado)",
          verificado: true,
          fonteUrl: "https://www.tse.jus.br/",
        },
      },
    });
    expect(comVerificacao.topDoadores[0].vinculo?.slug).toBe("empresa-exemplo");
  });

  it("sem entradas: lacuna explícita, total zero não é apresentado como fato", () => {
    const resumo = buildFinanciamentoResumo([]);
    expect(resumo.topDoadores).toEqual([]);
    expect(resumo.lacunas.join(" ")).toMatch(/não significa receita zero/);
  });
});
