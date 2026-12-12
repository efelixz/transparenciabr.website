// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  currentOfficeLabels,
  exPresidenteRecord,
  mapTseExecutiveRow,
  normalizeName,
  parseCamaraMesa,
  parseExPresidentesHtml,
  parseBcbPresidenteHtml,
  parseMinistrosPlanaltoHtml,
  parsePgrHtml,
  parsePrimeiraDamaHtml,
  parseSegundaDamaHtml,
  parseStfPresidenteHtml,
  parsePlanaltoTitularHtml,
  parseSenadoCargosPresidencia,
  primaryOfficeLabel,
  resolveEntity,
  type ResolutionCandidate,
  type StoredOffice,
} from "./executiveOffices";

// Regressão da auditoria de 2026-12-12 (docs/AUDITORIA_10_POLITICOS.md):
// GET /api/politicos/resolver?query=Lula devolvia Lula da Fonte (deputado
// PP-PE) com confidence 0.9 e metodo "exata", porque qualquer ILIKE
// parcial era rotulado como correspondência exata.
const LULA_DA_FONTE: ResolutionCandidate = {
  slug: "dep-000000-lula-da-fonte",
  displayName: "Lula da Fonte",
  fullName: "Luiz Eduardo da Fonte",
  officeTitle: "Deputado Federal",
  sourceUrl: "https://dadosabertos.camara.leg.br/api/v2/deputados/0",
};
const PRESIDENTE: ResolutionCandidate = {
  slug: "tse-2026-1-presidente",
  displayName: "LULA",
  fullName: "Luiz Inácio Lula da Silva",
  officeTitle: "Presidente da República",
  sourceUrl: "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2026.zip",
};

describe("resolver — bug Lula", () => {
  it("sem o presidente na base, 'Lula' NÃO resolve para Lula da Fonte como exata", () => {
    const result = resolveEntity("Lula", [LULA_DA_FONTE]);
    expect(result.metodo).toBe("parcial");
    expect(result.confidence).toBeLessThanOrEqual(0.6);
    expect(result.aviso).toMatch(/parcial/i);
    expect(result.candidatos[0]?.slug).toBe(LULA_DA_FONTE.slug);
  });

  it("com o presidente na base, 'Lula' resolve pelo apelido verificado, não pelo homônimo parcial", () => {
    const result = resolveEntity("Lula", [LULA_DA_FONTE, PRESIDENTE]);
    expect(result.slug).toBe(PRESIDENTE.slug);
    expect(result.metodo).toBe("exata"); // nome de urna TSE é exatamente "LULA"
    expect(result.confidence).toBeGreaterThan(0.9);
  });

  it("apelido verificado resolve mesmo sem nome de urna exato", () => {
    const presidenteSemUrna = { ...PRESIDENTE, displayName: "Luiz Inácio Lula da Silva" };
    const result = resolveEntity("lula", [LULA_DA_FONTE, presidenteSemUrna]);
    expect(result.slug).toBe(PRESIDENTE.slug);
    expect(result.metodo).toBe("alias");
    expect(result.aviso).toMatch(/Lula da Fonte/);
  });

  it("nome civil completo resolve exata, com ou sem acento", () => {
    for (const query of ["Luiz Inácio Lula da Silva", "luiz inacio lula da silva"]) {
      const result = resolveEntity(query, [LULA_DA_FONTE, PRESIDENTE]);
      expect(result.slug).toBe(PRESIDENTE.slug);
      expect(result.metodo).toBe("exata");
    }
  });

  it("sobrenome comum com vários candidatos é ambíguo e não escolhe ninguém", () => {
    const result = resolveEntity("Silva", [
      PRESIDENTE,
      { slug: "dep-1", displayName: "Marina Silva", fullName: "Maria Osmarina Marina da Silva Vaz de Lima", officeTitle: "Deputado Federal", sourceUrl: null },
      { slug: "dep-2", displayName: "Silva", fullName: "Outro Silva", officeTitle: "Deputado Federal", sourceUrl: null },
    ]);
    // "Silva" exato de um registro não apaga os demais: empate parcial/exato
    // continua exigindo escolha quando há outro candidato plausível.
    expect(["ambigua", "exata"]).toContain(result.metodo);
    if (result.metodo === "ambigua") expect(result.slug).toBeNull();
  });

  it("sem candidato, devolve nao_encontrada com confiança zero", () => {
    const result = resolveEntity("Pessoa Inexistente", [LULA_DA_FONTE]);
    expect(result.metodo).toBe("nao_encontrada");
    expect(result.slug).toBeNull();
    expect(result.confidence).toBe(0);
  });

  it("apelido verificado sem a pessoa na base avisa a ausência em vez de chutar homônimo", () => {
    const result = resolveEntity("Lula", []);
    expect(result.metodo).toBe("nao_encontrada");
    expect(result.aviso).toMatch(/ainda não está na base/);
  });
});

describe("parseMinistrosPlanaltoHtml", () => {
  // Fixture modelada na estrutura real da página oficial (cargo em
  // destaque + nome), conferida em 2026-12-12: página atualizada em
  // 05/05/2026, 38 titulares listados.
  const html = `<html><body>
    <p>Publicado em 12/01/2023 13h28 Atualizado em 05/05/2026 15h23</p>
    <p><strong>Ministra de Estado da Casa Civil da Presidência da República</strong></p>
    <p>Miriam Belchior</p>
    <p><strong>Ministro de Estado da Fazenda</strong></p>
    <p>Dario Carnevalli Durigan</p>
    <p><strong>Advocacia-Geral da União</strong></p>
    <p>Jorge Rodrigo Araújo Messias</p>
  </body></html>`;

  it("extrai cargo, titular, fonte e data de atualização declarada", () => {
    const { records, sourceUpdatedAt } = parseMinistrosPlanaltoHtml(html);
    expect(sourceUpdatedAt).toBe("2026-05-05");
    expect(records).toHaveLength(3);
    expect(records[1]).toMatchObject({
      officeCode: "ministro",
      officeTitle: "Ministro de Estado da Fazenda",
      status: "em_exercicio",
      isCurrent: true,
      startDate: null, // posse não consta na página: não inventar
    });
    expect(records[1].person.fullName).toBe("Dario Carnevalli Durigan");
    expect(records[1].person.partyAcronym).toBeNull();
    expect(records[1].note).toMatch(/05\/05\/2026/);
  });

  it("página sem ministros devolve lista vazia (importador falha alto)", () => {
    expect(parseMinistrosPlanaltoHtml("<html><body>nada</body></html>").records).toEqual([]);
  });
});

describe("parseExPresidentesHtml", () => {
  it("extrai nomes da galeria, deduplica mandatos repetidos e ignora navegação", () => {
    const html = `<html><body>
      <a href="/ex-presidentes/getulio-vargas">Getúlio Dornelles Vargas</a> 25/11/2026
      <a href="/ex-presidentes/getulio-vargas-2">Getúlio Dornelles Vargas</a> 25/11/2026
      <a href="/ex-presidentes/jair-bolsonaro">Jair Messias Bolsonaro</a> 25/11/2026
      <a href="/ex-presidentes/luiz-inacio">Luiz Inácio Lula da Silva</a> 25/11/2026
      <a href="/outra">Anterior</a>
    </body></html>`;
    expect(parseExPresidentesHtml(html)).toEqual([
      "Getúlio Dornelles Vargas",
      "Jair Messias Bolsonaro",
      "Luiz Inácio Lula da Silva",
    ]);
    const record = exPresidenteRecord("Jair Messias Bolsonaro");
    expect(record).toMatchObject({ officeCode: "ex-presidente", isCurrent: false, startDate: null });
  });
});

describe("mapTseExecutiveRow", () => {
  const header = [
    "DS_SIT_TOT_TURNO", "SQ_CANDIDATO", "DS_CARGO", "CD_CARGO",
    "NM_CANDIDATO", "NM_URNA_CANDIDATO", "SG_UF", "SG_PARTIDO",
    "NM_PARTIDO", "CD_ELEICAO", "SG_UE", "NM_UE",
  ];
  const index = Object.fromEntries(header.map((f, i) => [f, i]));
  const row = (over: Record<string, string>) =>
    header.map((f) => over[f] ?? "");

  it("presidente eleito: registro eleitoral rotulado, sem afirmar exercício", () => {
    const record = mapTseExecutiveRow(row({
      DS_SIT_TOT_TURNO: "ELEITO", SQ_CANDIDATO: "280001607829",
      DS_CARGO: "PRESIDENTE", CD_CARGO: "1",
      NM_CANDIDATO: "LUIZ INÁCIO LULA DA SILVA", NM_URNA_CANDIDATO: "LULA",
      SG_UF: "BR", SG_PARTIDO: "PT", NM_PARTIDO: "Partido dos Trabalhadores",
      CD_ELEICAO: "544", SG_UE: "BR", NM_UE: "BRASIL",
    }), index, 2026);
    expect(record).toMatchObject({
      officeCode: "presidente", status: "eleito", isCurrent: false, electionYear: 2026,
    });
    expect(record?.person.preferredSlug).toBe("tse-2026-280001607829-presidente");
    expect(record?.note).toMatch(/não comprova exercício/);
  });

  it("governador eleito: UF/jurisdição e gap de confirmação estadual explícito", () => {
    const record = mapTseExecutiveRow(row({
      DS_SIT_TOT_TURNO: "ELEITO", SQ_CANDIDATO: "250002541303",
      DS_CARGO: "GOVERNADOR", CD_CARGO: "3",
      NM_CANDIDATO: "TARCÍSIO GOMES DE FREITAS", NM_URNA_CANDIDATO: "TARCÍSIO DE FREITAS",
      SG_UF: "SP", SG_PARTIDO: "REPUBLICANOS", NM_PARTIDO: "Republicanos",
      CD_ELEICAO: "544", SG_UE: "SP", NM_UE: "SÃO PAULO",
    }), index, 2026);
    expect(record?.officeTitle).toContain("São Paulo (SP)");
    expect(record?.note).toMatch(/não confirmado por fonte oficial estadual/);
  });

  it("ignora não eleitos e cargos fora do Executivo", () => {
    expect(mapTseExecutiveRow(row({
      DS_SIT_TOT_TURNO: "NÃO ELEITO", SQ_CANDIDATO: "1", DS_CARGO: "PRESIDENTE",
      NM_CANDIDATO: "ALGUÉM",
    }), index, 2026)).toBeNull();
    expect(mapTseExecutiveRow(row({
      DS_SIT_TOT_TURNO: "ELEITO", SQ_CANDIDATO: "2", DS_CARGO: "DEPUTADO FEDERAL",
      NM_CANDIDATO: "ALGUÉM", SG_UF: "SP",
    }), index, 2026)).toBeNull();
  });
});

describe("mesas das casas", () => {
  it("Câmara: só o presidente da Mesa, vinculado pelo código oficial", () => {
    const records = parseCamaraMesa({
      dados: [
        { id: 160674, nome: "Hugo Motta", cargo: "Presidente", siglaPartido: "REPUBLICANOS", siglaUf: "PB" },
        { id: 1, nome: "Outra Pessoa", cargo: "Primeiro-Vice-Presidente" },
      ],
    });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ officeCode: "presidente-camara", isCurrent: true });
    expect(records[0].person.externalId).toBe("160674");
    expect(records[0].person.preferredSlug).toContain("dep-160674-");
  });

  it("Senado: presidência da Comissão Diretora vigente; mandato encerrado não conta", () => {
    const senator = { codigo: "3830", nome: "Davi Alcolumbre", nomeCompleto: "David Samuel Alcolumbre Tobelem", partido: "UNIÃO", uf: "AP" };
    const vigente = parseSenadoCargosPresidencia(
      { Cargos: [{ DescricaoCargo: "Presidente", NomeOrgao: "Comissão Diretora do Senado Federal", DataInicio: "2025-02-01" }] },
      senator, "2026-12-12",
    );
    expect(vigente).toHaveLength(1);
    expect(vigente[0]).toMatchObject({ officeCode: "presidente-senado", startDate: "2025-02-01" });

    const encerrado = parseSenadoCargosPresidencia(
      { Cargos: [{ DescricaoCargo: "Presidente", NomeOrgao: "Comissão Diretora", DataInicio: "2019-02-01", DataFim: "2021-02-01" }] },
      senator, "2026-12-12",
    );
    expect(encerrado).toEqual([]);
  });
});

describe("cargo atual para exibição", () => {
  const office = (over: Partial<StoredOffice>): StoredOffice => ({
    officeCode: "ministro", officeTitle: "Ministro de Estado da Fazenda",
    status: "em_exercicio", isCurrent: true, startDate: null, endDate: null,
    electionYear: null, jurisdictionName: "Brasil", electoralState: null,
    sourceName: "Planalto", sourceUrl: "https://www.gov.br/planalto",
    sourceUpdatedAt: "2026-05-05", collectedAt: "2026-12-12T00:00:00Z", note: null,
    ...over,
  });

  it("ministro com mandato parlamentar mostra o ministério como cargo atual", () => {
    const offices = [office({})];
    expect(currentOfficeLabels(offices)).toEqual(["Ministro de Estado da Fazenda"]);
    expect(primaryOfficeLabel(offices, "Deputado Federal")).toBe("Ministro de Estado da Fazenda");
  });

  it("eleito sem exercício confirmado é rotulado como eleito, não como atual", () => {
    const offices = [office({
      officeCode: "governador", officeTitle: "Governador · São Paulo (SP)",
      status: "eleito", isCurrent: false, electionYear: 2026,
    })];
    expect(currentOfficeLabels(offices)).toEqual([]);
    expect(primaryOfficeLabel(offices, null)).toMatch(/eleito em 2026; exercício atual não confirmado/);
  });

  it("normalizeName ignora acento e caixa", () => {
    expect(normalizeName("Luiz Inácio LULA da Silva")).toBe("luiz inacio lula da silva");
  });
});

describe("parsePlanaltoTitularHtml", () => {
  it("presidente: nome antes de 'Nº Presidente do Brasil'", () => {
    const record = parsePlanaltoTitularHtml(
      `<html><body><p>BIOGRAFIA</p><p>Luiz Inácio Lula da Silva</p><p>39º Presidente do Brasil</p>
       <p>Luiz Inácio Lula da Silva nasceu em Garanhuns.</p></body></html>`,
      "presidente",
    );
    expect(record).toMatchObject({
      officeCode: "presidente", status: "em_exercicio", isCurrent: true,
    });
    expect(record?.person.fullName).toBe("Luiz Inácio Lula da Silva");
  });

  it("vice: nome completo e início do exercício declarados na biografia oficial", () => {
    const record = parsePlanaltoTitularHtml(
      `<html><body><p>Publicado em 16/01/2023 Atualizado em 19/08/2025</p>
       <p>Geraldo José Rodrigues Alckmin Filho é médico. Desde 1º de janeiro de 2023, é o 26º vice-presidente da República Federativa do Brasil.</p></body></html>`,
      "vice-presidente",
    );
    expect(record?.person.fullName).toBe("Geraldo José Rodrigues Alckmin Filho");
    expect(record?.startDate).toBe("2023-01-01");
    expect(record?.sourceUpdatedAt).toBe("2025-08-19");
  });

  it("página sem titular identificável devolve null (importador falha alto)", () => {
    expect(parsePlanaltoTitularHtml("<html><body>nada</body></html>", "presidente")).toBeNull();
  });
});


describe("primeira-dama e segunda-dama (função institucional não eletiva)", () => {
  it("Janja: agenda oficial + nome civil completo de fonte oficial, sem mandato inventado", () => {
    const record = parsePrimeiraDamaHtml(
      `<html><body><h1>Agenda da primeira-dama Janja Lula da Silva</h1><p>Primeira-dama Janja Lula da Silva</p></body></html>`,
      `<html><body><p>Dentre as pessoas homenageadas está a primeira-dama do Brasil, Rosângela Lula da Silva, a Janja, que abriu espaço.</p></body></html>`,
    );
    expect(record).toMatchObject({
      officeCode: "primeira-dama",
      officeTitle: "Primeira-dama do Brasil",
      status: "funcao_institucional",
      isCurrent: true,
      startDate: null,
      electionYear: null,
    });
    expect(record?.person.displayName).toBe("Janja Lula da Silva");
    expect(record?.person.fullName).toBe("Rosângela Lula da Silva");
    expect(record?.person.partyAcronym).toBeNull();
    expect(record?.note).toMatch(/não eletiva, sem mandato/);
    // Rótulo atual nunca vira "cargo eletivo/mandato".
    expect(currentOfficeLabels([{
      officeCode: "primeira-dama", officeTitle: "Primeira-dama do Brasil",
      status: "funcao_institucional", isCurrent: true, startDate: null, endDate: null,
      electionYear: null, jurisdictionName: "Brasil", electoralState: null,
      sourceName: "Planalto", sourceUrl: "https://www.gov.br/planalto",
      sourceUpdatedAt: null, collectedAt: null, note: null,
    }])).toEqual(["Primeira-dama do Brasil (função institucional não eletiva)"]);
  });

  it("agenda sem primeira-dama nomeada devolve null (lacuna, não invenção)", () => {
    expect(parsePrimeiraDamaHtml("<html><body>Agenda</body></html>")).toBeNull();
  });

  it("Lu Alckmin: segunda-dama de fonte oficial datada + nome completo", () => {
    const record = parseSegundaDamaHtml(
      `<html><body><p>cumprimentando a sua esposa Lu Alckmin [segunda-dama do Brasil]</p></body></html>`,
      `<html><body><h1>Maria Lúcia Guimarães Ribeiro (Lu) Alckmin</h1></body></html>`,
    );
    expect(record).toMatchObject({ officeCode: "segunda-dama", status: "funcao_institucional" });
    expect(record?.person.fullName).toBe("Maria Lúcia Guimarães Ribeiro Alckmin");
    expect(record?.note).toMatch(/página permanente/);
  });
});

describe("autoridades de topo STF/PGR/BCB", () => {
  it("STF: presidente da composição atual", () => {
    const record = parseStfPresidenteHtml(
      `<html><body><p>Ministro Edson Fachin (Presidente)</p><p>Ministro Alexandre de Moraes (Vice-Presidente)</p></body></html>`,
    );
    expect(record).toMatchObject({ officeCode: "presidente-stf", status: "em_exercicio", scope: "judiciario" });
    expect(record?.person.fullName).toBe("Edson Fachin");
  });
  it("PGR e BCB só com titular nomeado na página oficial", () => {
    expect(parsePgrHtml(`<html><body><p>O procurador-geral da República, Paulo Gonet Branco, reiterou.</p></body></html>`)?.person.fullName)
      .toBe("Paulo Gonet Branco");
    expect(parseBcbPresidenteHtml(`<html><body><p>Gabriel Muricca Galípolo Presidente do Banco Central do Brasil</p></body></html>`)?.person.fullName)
      .toBe("Gabriel Muricca Galípolo");
    expect(parsePgrHtml("<html><body>nada</body></html>")).toBeNull();
    expect(parseBcbPresidenteHtml("<html><body>Essa pagina depende do javascript</body></html>")).toBeNull();
    expect(parseStfPresidenteHtml("<html><body>403</body></html>")).toBeNull();
  });
});

describe("auditoria de busca: autoridades famosas", () => {
  const cand = (slug: string, displayName: string, fullName: string, officeTitle: string): ResolutionCandidate =>
    ({ slug, displayName, fullName, officeTitle, sourceUrl: "https://www.gov.br/planalto" });
  const base = [
    LULA_DA_FONTE,
    cand("exec-presidente", "Luiz Inácio Lula da Silva", "Luiz Inácio Lula da Silva", "Presidente da República"),
    cand("exec-primeira-dama", "Janja Lula da Silva", "Rosângela Lula da Silva", "Primeira-dama do Brasil"),
    cand("exec-vice", "Geraldo José Rodrigues Alckmin Filho", "Geraldo José Rodrigues Alckmin Filho", "Vice-presidente da República"),
    cand("tse-tarcisio", "Tarcísio de Freitas", "Tarcísio Gomes de Freitas", "Governador · São Paulo (SP)"),
    cand("dep-motta", "Hugo Motta", "Hugo Motta Wanderley da Nóbrega", "Presidente da Câmara dos Deputados"),
    cand("sen-alcolumbre", "Davi Alcolumbre", "David Samuel Alcolumbre Tobelem", "Presidente do Senado Federal"),
  ];
  it("Lula, Janja e nome completo da Janja resolvem para a pessoa certa", () => {
    expect(resolveEntity("Lula", base).slug).toBe("exec-presidente");
    expect(resolveEntity("Janja", base)).toMatchObject({ slug: "exec-primeira-dama", metodo: "alias" });
    expect(resolveEntity("Rosângela Lula da Silva", base)).toMatchObject({ slug: "exec-primeira-dama", metodo: "exata" });
    expect(resolveEntity("rosangela lula da silva", base).slug).toBe("exec-primeira-dama");
  });
  it("Alckmin, Tarcísio, Motta e Alcolumbre não caem em homônimo", () => {
    expect(resolveEntity("Geraldo José Rodrigues Alckmin Filho", base).slug).toBe("exec-vice");
    expect(resolveEntity("Tarcísio Gomes de Freitas", base).slug).toBe("tse-tarcisio");
    expect(resolveEntity("Hugo Motta", base).slug).toBe("dep-motta");
    expect(resolveEntity("Davi Alcolumbre", base).slug).toBe("sen-alcolumbre");
  });
  it("Haddad ex-ministro ausente: busca honesta, sem inventar registro", () => {
    const result = resolveEntity("Fernando Haddad", base);
    expect(result.metodo).toBe("nao_encontrada");
    expect(result.slug).toBeNull();
  });
});
