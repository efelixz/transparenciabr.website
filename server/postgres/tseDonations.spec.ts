// @vitest-environment node
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { aggregateDonationStreams, donorKindFromDocument, moneyToCents, selectReceiptFiles } from "./tseDonations";
import { buildDonationSection } from "./donationSection";

const header = '"AA_ELEICAO";"SQ_CANDIDATO";"SQ_RECEITA";"NM_DOADOR";"NR_CPF_CNPJ_DOADOR";"VR_RECEITA"\n';
async function* csv(text: string) { yield Readable.from([Buffer.from(header + text, "latin1")]); }

describe("TSE receipts", () => {
  it("prefers the national partition without mixing states or origin donors", () => {
    const files = [{ path: "receitas_candidatos_2024_BRASIL.csv" }, { path: "receitas_candidatos_2024_SP.csv" }, { path: "receitas_candidatos_doador_originario_2024_BRASIL.csv" }];
    expect(selectReceiptFiles(files, 2024)).toEqual([files[0]]);
    expect(() => selectReceiptFiles(files.slice(1), 2024)).toThrow("incompleto");
    const states = "AC AL AM AP BA CE ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ").map((state) => ({ path: `receitas_candidatos_2024_${state}.csv` }));
    expect(selectReceiptFiles(states, 2024)).toHaveLength(26);
    expect(() => selectReceiptFiles([files[0], files[0]], 2024)).toThrow();
  });
  it("sums in cents, preserves itemized receipts, and keeps donor identities apart", async () => {
    const input = '2024;1;10;"Nome; com ""aspas""";001;0,10\n2024;1;10;"Nome; com ""aspas""";001;0,20\n2024;1;11;"Nome; com ""aspas""";002;2,00\n2024;9;99;Outro;003;99,00\n';
    const result = await aggregateDonationStreams(csv(input), 2024, new Set(["1"]));
    const summary = result.summaries.get("1")!;
    expect(summary.totalCents).toBe(230);
    expect(summary.receiptCount).toBe(3);
    expect(summary.receiptDocumentCount).toBe(2);
    expect(summary.donorCount).toBe(2);
    expect(summary.sumarioTop10.map((donor) => donor.amount)).toEqual([2, 0.3]);
    expect(summary.sumarioTop10[0].donor).toBe('Nome; com "aspas"');
    expect(JSON.stringify(summary)).not.toContain('"001"');
  });
  it("preserves totals with missing names and identifies incomplete coverage", async () => {
    const { summaries } = await aggregateDonationStreams(csv('2024;1;10;#NULO;001;10,00\n'), 2024, new Set(["1"]));
    const summary = summaries.get("1")!;
    expect(summary.totalCents).toBe(1000);
    expect(summary.missingDonorNameCount).toBe(1);
    const section = buildDonationSection(summary, "https://example.invalid/source");
    expect(section?.status).toBe("partial");
    expect(section?.resumo).toContain("2024");
    expect(section?.itens[0]).toMatchObject({ url: "https://example.invalid/source" });
  });
  it("classifies donor kind by document (CPF/CNPJ) for the corporate-donation design", async () => {
    expect(donorKindFromDocument("12345678901")).toBe("pessoaFisica");
    expect(donorKindFromDocument("12.345.678/0001-90")).toBe("pessoaJuridica");
    expect(donorKindFromDocument("001")).toBe("naoIdentificado");
    expect(donorKindFromDocument(null)).toBe("naoIdentificado");
    const input = '2024;1;10;Empresa Exemplo;12345678000190;100,00\n2024;1;11;Pessoa Exemplo;12345678901;50,00\n2024;1;12;Sem Documento;001;25,00\n';
    const { summaries } = await aggregateDonationStreams(csv(input), 2024, new Set(["1"]));
    const summary = summaries.get("1")!;
    expect(summary.byDonorKind).toEqual([
      { kind: "pessoaJuridica", totalCents: 10000, receiptCount: 1 },
      { kind: "pessoaFisica", totalCents: 5000, receiptCount: 1 },
      { kind: "naoIdentificado", totalCents: 2500, receiptCount: 1 },
    ]);
    expect(summary.sumarioTop10[0]).toMatchObject({ donor: "Empresa Exemplo", donorKind: "pessoaJuridica" });
    const section = buildDonationSection(summary, "https://example.invalid/source");
    const labels = (section?.itens ?? []).map((item) => (typeof item === "string" ? item : item.label));
    expect(labels.some((label) => label.includes("pessoas jurídicas"))).toBe(true);
    expect(labels.some((label) => label.includes("(pessoa jurídica)"))).toBe(true);
    // Documento nunca vaza para a saída
    expect(JSON.stringify(summary)).not.toContain("12345678000190");
    expect(JSON.stringify(summary)).not.toContain("12345678901");
  });
  it("rejects wrong election years, missing columns and malformed values", async () => {
    await expect(aggregateDonationStreams(csv('2026;1;10;Nome;001;10,00\n'), 2024, new Set(["1"]))).rejects.toThrow("Ano do CSV");
    await expect(aggregateDonationStreams(csv('2024;1;10;Nome;001;10,00extra\n'), 2024, new Set(["1"]))).rejects.toThrow("monetário");
    await expect(aggregateDonationStreams((async function* () { yield Readable.from(["SQ_CANDIDATO;VR_RECEITA\n1;10,00\n"]); })(), 2024, new Set(["1"]))).rejects.toThrow("Coluna obrigatória");
    expect(moneyToCents("1.234,56")).toBe(123456);
    expect(() => moneyToCents("1.23,45")).toThrow();
  });
});
