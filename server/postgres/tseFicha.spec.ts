// @vitest-environment node
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { aggregateAssetStreams, selectAssetFiles } from "./tseAssets";
import { aggregateDonationStreams, parseTseReceiptDate } from "./tseDonations";
import { buildAssetSection, buildMultiYearDonationSection } from "./tseFichaSections";
import { mapTseBioRow, parseTseBirthDate, tseBioDetailFragment } from "./tseBio";
import { mergeTseBioDetail } from "./backfillTse2024BiographicalFields";
import { mapCsvRowToImportRow } from "./importTseMunicipalElected2024";

async function* csv(text: string) {
  yield Readable.from([Buffer.from(text, "latin1")]);
}

describe("TSE bens declarados", () => {
  const header =
    '"ANO_ELEICAO";"SQ_CANDIDATO";"DS_TIPO_BEM_CANDIDATO";"DS_BEM_CANDIDATO";"VR_BEM_CANDIDATO"\n';
  it("preserva total, itens, tipos e maiores bens sem somar outro candidato", async () => {
    const input =
      '2024;1;"Imóvel";"Casa declarada";300.000,00\n2024;1;"Veículo";"Carro";50.000,00\n2024;1;#NULO;#NULO;1.000,00\n2024;9;"Imóvel";"Outro";999,00\n';
    const { summaries, rowsRead } = await aggregateAssetStreams(csv(header + input), 2024, new Set(["1"]));
    const summary = summaries.get("1")!;
    expect(rowsRead).toBe(4);
    expect(summary.totalCents).toBe(35100000);
    expect(summary.itemCount).toBe(3);
    expect(summary.byType[0]).toEqual({ type: "Imóvel", itemCount: 1, totalCents: 30000000 });
    expect(summary.topItems[0].description).toBe("Casa declarada");
    expect(summary.missingTypeCount).toBe(1);
  });
  it("rejeita ano divergente e exige arquivo nacional único", async () => {
    await expect(
      aggregateAssetStreams(csv(header + '2022;1;"Imóvel";"Casa";1,00\n'), 2024, new Set(["1"])),
    ).rejects.toThrow("difere");
    expect(selectAssetFiles([{ path: "bem_candidato_2024_BRASIL.csv" }, { path: "bem_candidato_2024_SP.csv" }], 2024)).toHaveLength(1);
    expect(() => selectAssetFiles([{ path: "bem_candidato_2024_SP.csv" }], 2024)).toThrow("ausente");
  });
});

describe("TSE doações enriquecidas", () => {
  it("agrega natureza e período só quando as colunas existem", async () => {
    const header =
      '"AA_ELEICAO";"SQ_CANDIDATO";"SQ_RECEITA";"NM_DOADOR";"VR_RECEITA";"DS_NATUREZA_RECEITA";"DT_RECEITA"\n';
    const input =
      '2024;1;10;"Doador A";100,00;"Financeiro";05/09/2024\n2024;1;11;"Doador B";50,00;"Estimável em dinheiro";20/09/2024\n';
    const { summaries } = await aggregateDonationStreams(csv(header + input), 2024, new Set(["1"]));
    const summary = summaries.get("1")!;
    expect(summary.byNature?.[0]).toEqual({ nature: "Financeiro", totalCents: 10000, receiptCount: 1 });
    expect(summary.firstReceiptDate).toBe("2024-09-05");
    expect(summary.lastReceiptDate).toBe("2024-09-20");
    expect(parseTseReceiptDate("31/02/2024")).toBeNull();
  });
});

describe("seções TSE da ficha", () => {
  it("mostra doações de todos os anos importados, sem inventar ano ausente", () => {
    const section = buildMultiYearDonationSection([
      { field_value_json: { electionYear: 2022, totalCents: 10000, receiptCount: 2, sumarioTop10: [{ donor: "A", amount: 100 }] }, source_url: "u22" },
      { field_value_json: { electionYear: 2024, totalCents: 20000, receiptCount: 3, sumarioTop10: [{ donor: "B", amount: 200 }] }, source_url: "u24" },
    ])!;
    expect(section.resumo).toContain("2024, 2022");
    expect(section.resumo).toContain("não significa receita zero");
    expect(section.itens).toHaveLength(4);
  });
  it("bens: detalhe quando existe, total rotulado quando não", () => {
    const section = buildAssetSection(
      [{ asset_year: 2022, declared_total: "1000.00", source_url: "u22" }],
      [{
        field_value_json: {
          electionYear: 2024, totalCents: 30000000, itemCount: 2,
          byType: [{ type: "Imóvel", itemCount: 1, totalCents: 30000000 }],
          topItems: [{ type: "Imóvel", description: "Casa", amountCents: 30000000 }],
        },
        source_url: "u24",
      }],
    )!;
    expect(section.status).toBe("partial");
    expect(section.resumo).toContain("2024, 2022");
    expect(JSON.stringify(section.itens)).toContain("Descrição declarada ao TSE: Casa");
    expect(JSON.stringify(section.itens)).toContain("sem detalhamento por item");
  });
});

describe("biografia TSE", () => {
  const header = [
    "SQ_CANDIDATO", "DS_EMAIL", "DT_NASCIMENTO", "SG_UF_NASCIMENTO", "NM_MUNICIPIO_NASCIMENTO",
    "DS_OCUPACAO", "DS_GRAU_INSTRUCAO", "DS_ESTADO_CIVIL", "DS_GENERO", "NM_UE", "SG_UE",
    "NR_CANDIDATO", "DS_SIT_TOT_TURNO", "ST_REELEICAO", "NM_COLIGACAO",
  ];
  const index = Object.fromEntries(header.map((name, i) => [name, i]));
  const columns = [
    "123", "CAMPANHA@EXEMPLO.BR", "10/03/1980", "SP", "Campinas", "Professor", "Superior completo",
    "Casado(a)", "Masculino", "Campinas", "3509502", "12345", "ELEITO POR QP", "S", "Coligação X",
  ];
  it("naturalidade é município + UF e resultado é o exato do TSE", () => {
    const bio = mapTseBioRow(columns, index);
    expect(bio.naturalidade).toBe("Campinas - SP");
    expect(bio.birthDate).toBe("1980-03-10");
    expect(bio.resultStatus).toBe("ELEITO POR QP");
    const fragment = tseBioDetailFragment(bio, 2024, "fonte");
    expect(fragment.grauInstrucao).toBe("Superior completo");
    expect(JSON.stringify(fragment.desempenhoEleitoral)).toContain("não significa necessariamente em exercício");
    expect(parseTseBirthDate("31/02/1980")).toBeNull();
  });
  it("merge não apaga seção rica nem escalar existente", () => {
    const existing = {
      naturalidade: "São Paulo - SP",
      historicoDeTrabalho: { status: "available", resumo: "rico", itens: [{ label: "a" }, { label: "b" }] },
    };
    const merged = mergeTseBioDetail(existing, tseBioDetailFragment(mapTseBioRow(columns, index), 2024, "f"));
    expect(merged.naturalidade).toBe("São Paulo - SP");
    expect((merged.historicoDeTrabalho as { resumo: string }).resumo).toBe("rico");
    expect(merged.dataNascimento).toBe("1980-03-10");
  });
  it("importador de eleitos captura bio e descarta não eleito", () => {
    const fullHeader = [...header, "DS_CARGO", "NM_CANDIDATO", "NM_URNA_CANDIDATO", "SG_UF", "SG_PARTIDO", "NM_PARTIDO", "CD_CARGO", "CD_ELEICAO"];
    const fullIndex = Object.fromEntries(fullHeader.map((name, i) => [name, i]));
    const row = [...columns, "VEREADOR", "Nome Completo", "Nome Urna", "SP", "ABC", "Partido ABC", "13", "619"];
    const mapped = mapCsvRowToImportRow(row, fullIndex)!;
    expect(mapped.detailJson.naturalidade).toBe("Campinas - SP");
    expect(mapped.email).toBe("campanha@exemplo.br");
    const loser = [...row];
    loser[fullIndex.DS_SIT_TOT_TURNO] = "NÃO ELEITO";
    expect(mapCsvRowToImportRow(loser, fullIndex)).toBeNull();
  });
});
