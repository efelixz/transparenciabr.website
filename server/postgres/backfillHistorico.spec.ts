// @vitest-environment node
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  camaraBulkUrls,
  emptyBackfillState,
  isStepDone,
  loadBackfillState,
  parseBackfillCliArgs,
  parseYearList,
  planDateWindows,
  saveBackfillState,
  tseYearSources,
} from "./backfillPlan";
import { buildPlan } from "./backfillHistorico";
import { parseCamaraBulkVoting } from "./nominalVotes";
import { importCamaraBulkYear, importNominalVotes, parseVotesCliArgs } from "./importFederalVotes";
import { aggregateAssetStreams, selectAssetFiles } from "./tseAssets";
import {
  aggregateDonationStreams,
  legacyMoneyToCents,
  parseTseReceiptDate,
  selectReceiptFiles,
} from "./tseDonations";

async function* csv(text: string) {
  yield Readable.from([Buffer.from(text, "latin1")]);
}

describe("catálogo de fontes TSE histórico", () => {
  it("usa o nome de arquivo conferido por ano na prestação de contas", () => {
    expect(tseYearSources(2008).prestacaoUrl).toContain("prestacao_contas_2008.zip");
    expect(tseYearSources(2010).prestacaoUrl).toContain("prestacao_contas_2010.zip");
    expect(tseYearSources(2012).prestacaoUrl).toContain("prestacao_contas_final_2012.zip");
    expect(tseYearSources(2014).prestacaoUrl).toContain("prestacao_final_2014.zip");
    expect(tseYearSources(2016).prestacaoUrl).toContain("prestacao_contas_final_2016.zip");
    expect(tseYearSources(2022).prestacaoUrl).toContain("prestacao_de_contas_eleitorais_candidatos_2022.zip");
    expect(tseYearSources(2016).electionType).toBe("municipal");
    expect(tseYearSources(2018).electionType).toBe("geral");
    expect(() => tseYearSources(2019)).toThrow("Ano eleitoral inválido");
  });

  it("seleciona receitas legadas sem somar nacional, comitê ou partido", () => {
    expect(
      selectReceiptFiles(
        [
          { path: "prestacao_contas_2008/receitas_candidatos_2008_brasil.csv" },
          { path: "prestacao_contas_2008/receitas_comites_2008_brasil.csv" },
        ],
        2008,
      ),
    ).toHaveLength(1);
    expect(
      selectReceiptFiles([{ path: "receitas_candidatos_prestacao_contas_final_2016_brasil.txt" }], 2016),
    ).toHaveLength(1);
    const ufs2010 = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO BR"
      .split(" ")
      .map((uf) => ({ path: `candidato/${uf}/ReceitasCandidatos.txt` }));
    expect(selectReceiptFiles(ufs2010, 2010)).toHaveLength(28);
    expect(() => selectReceiptFiles(ufs2010.slice(1), 2010)).toThrow("incompleto");
  });

  it("bens: nacional preferido; conjunto estadual só completo", () => {
    expect(selectAssetFiles([{ path: "bem_candidato_2008_BRASIL.csv" }], 2008)).toHaveLength(1);
    expect(() => selectAssetFiles([{ path: "bem_candidato_2008_SP.csv" }], 2008)).toThrow("ausente");
  });
});

describe("parser legado de receitas (2008–2016)", () => {
  it("lê colunas em português, valor inteiro e data legada", async () => {
    const text =
      '"Sequencial Candidato";"Nome do doador";"CPF/CNPJ do doador";"Valor receita";"Data da receita";"Tipo receita";"Numero Recibo Eleitoral"\n' +
      '"100";"Empresa Exemplo";"12345678000190";"5000";"04/10/12";"Recursos de pessoas jurídicas";"REC1"\n' +
      '"100";"Pessoa Exemplo";"12345678901";"250,50";"09/09/201600:00:00";"Recursos de pessoas físicas";"REC2"\n' +
      '"999";"Outro";"001";"10";"01/01/2012";"Outros";"REC3"\n';
    const { summaries, coverage } = await aggregateDonationStreams(csv(text), 2012, new Set(["100"]));
    const summary = summaries.get("100")!;
    expect(summary.totalCents).toBe(525050);
    expect(summary.firstReceiptDate).toBe("2012-10-04");
    expect(coverage).toMatchObject({
      rowsRead: 3, rowsMatched: 2, rowsUnmatched: 1,
      distinctCandidatesInFile: 2, distinctCandidatesMatched: 1, truncated: false,
    });
    expect(legacyMoneyToCents("5000")).toBe(500000);
    expect(legacyMoneyToCents("741,6")).toBe(74160);
    expect(legacyMoneyToCents(",04")).toBe(4);
    expect(legacyMoneyToCents("1.234,56")).toBe(123456);
    expect(parseTseReceiptDate("2/10/2008")).toBe("2008-10-02");
    expect(parseTseReceiptDate("31/02/2012")).toBeNull();
  });

  it("amostra com maxRows sai truncada e conta só o que leu", async () => {
    const header = '"ANO_ELEICAO";"SQ_CANDIDATO";"DS_TIPO_BEM_CANDIDATO";"DS_BEM_CANDIDATO";"VR_BEM_CANDIDATO"\n';
    const rows = Array.from({ length: 5 }, (_, i) => `2022;${i};"Casa";"Bem ${i}";1,00\n`).join("");
    const { coverage } = await aggregateAssetStreams(csv(header + rows), 2022, null, { maxRows: 2 });
    expect(coverage).toMatchObject({ rowsRead: 2, truncated: true, distinctCandidatesInFile: 2 });
  });
});

describe("janelas, CLI e estado de retomada", () => {
  it("divide sem buraco e rejeita janela inválida", () => {
    expect(planDateWindows("2019-01-01", "2019-03-15", 30, "votos:senado").map((w) => w.key)).toEqual([
      "votos:senado:2019-01-01..2019-01-30",
      "votos:senado:2019-01-31..2019-03-01",
      "votos:senado:2019-03-02..2019-03-15",
    ]);
    expect(() => planDateWindows("2019-02-30", "2019-03-01")).toThrow("data válida");
    expect(() => planDateWindows("2019-03-02", "2019-03-01")).toThrow("anterior");
    expect(parseYearList("2022-2016")).toEqual([2022, 2020, 2018, 2016]);
  });

  it("CLI consistente: dry-run, report, max-rows, posicional", () => {
    const cli = parseBackfillCliArgs(["2022", "--dry-run", "--report=reports/x.json", "--max-rows", "100"]);
    expect(cli).toMatchObject({ dryRun: true, reportPath: "reports/x.json", maxRows: 100, positional: ["2022"] });
    expect(parseVotesCliArgs(["--ano-camara=2019", "--dry-run"])).toEqual({ camaraBulkYear: 2019, dryRun: true });
  });

  it("estado: só ok sem dry-run conta como concluído; escrita atômica relê", async () => {
    const dir = await mkdtemp(join(tmpdir(), "backfill-"));
    const path = join(dir, "state.json");
    const state = emptyBackfillState();
    state.steps["tse:bens:2022"] = { key: "tse:bens:2022", status: "ok", finishedAt: "x", dryRun: false };
    state.steps["tse:bens:2020"] = { key: "tse:bens:2020", status: "ok", finishedAt: "x", dryRun: true };
    state.steps["tse:bens:2018"] = { key: "tse:bens:2018", status: "truncado", finishedAt: "x", dryRun: false };
    await saveBackfillState(path, state);
    const loaded = await loadBackfillState(path);
    expect(isStepDone(loaded, "tse:bens:2022")).toBe(true);
    expect(isStepDone(loaded, "tse:bens:2020")).toBe(false);
    expect(isStepDone(loaded, "tse:bens:2018")).toBe(false);
    expect(JSON.parse(await readFile(path, "utf8")).version).toBe(1);
    expect((await loadBackfillState(join(dir, "novo.json"))).steps).toEqual({});
  });

  it("plano TSE e votos sem rede/banco", () => {
    const tse = buildPlan(["--fonte=tse", "--anos=2022", "--plano"]);
    expect(tse.steps.map((s) => s.key)).toEqual([
      "tse:eleitos:2022", "tse:bens:2022", "tse:doacoes:2022", "tse:bio:2022",
    ]);
    const votos = buildPlan(["--fonte=votos", "--casa=senado", "--inicio=2019-01-01", "--fim=2019-02-15"]);
    expect(votos.steps).toHaveLength(2);
    expect(buildPlan(["--fonte=votos", "--anos-camara=2020-2019"]).steps.map((s) => s.key)).toEqual([
      "votos:camara-bulk:2020", "votos:camara-bulk:2019",
    ]);
    expect(camaraBulkUrls(2019).votacoesVotos).toContain("votacoesVotos-2019.csv");
  });
});

describe("votos: dry-run e arquivo anual da Câmara", () => {
  it("dry-run busca/parseia/conta sem persistir nem registrar cobertura", async () => {
    let persisted = 0;
    let coverageRecorded = 0;
    const summary = await importNominalVotes(
      { start: "2019-03-01", end: "2019-03-07", houses: ["senado"], dryRun: true, delayMs: 0 },
      {
        fetchJson: async () => [
          {
            codigoSessaoVotacao: 1, codigoMateria: 10, sigla: "PL", numero: "1", ano: "2019",
            dataSessao: "2019-03-05", resultado: "Aprovada",
            votos: [
              { codigoParlamentar: 11, nomeParlamentar: "Senadora Exemplo", descricaoVotoParlamentar: "Sim" },
              { nomeParlamentar: "Sem ID", descricaoVotoParlamentar: "Não" },
            ],
          },
          { codigoSessaoVotacao: 2, codigoMateria: 11, votos: [] },
        ],
        persist: async () => { persisted += 1; return { persisted: 0, matchedPolitician: 0, unmatchedPolitician: 0 }; },
        recordCoverage: async () => { coverageRecorded += 1; },
      },
    );
    expect(persisted).toBe(0);
    expect(coverageRecorded).toBe(0);
    expect(summary.dryRun).toBe(true);
    expect(summary.houses[0]).toMatchObject({
      votingsSeen: 2, votingsWithNominalVotes: 1, votingsWithoutNominalVotes: 1,
      votesSeen: 2, votesWithExternalId: 1, votesWithoutExternalId: 1,
      votesPersisted: 0, votesMatchedPolitician: null,
    });
  });

  it("janela inválida é erro, não zero silencioso", async () => {
    await expect(importNominalVotes({ start: "2019-02-30", end: "2019-03-01" })).rejects.toThrow("data válida");
    await expect(importNominalVotes({ start: "2019-03-01" })).rejects.toThrow("juntos");
  });

  it("arquivo anual: agrupa votos, aprovacao vazia não é rejeição, simbólica contada", async () => {
    const votacoes =
      "id;data;dataHoraRegistro;siglaOrgao;proposicaoObjeto;uriProposicaoObjeto;descricao;aprovacao\n" +
      "100-1;2019-03-05;2019-03-05T20:00:00;PLEN;PL 1/2019;https://dadosabertos.camara.leg.br/api/v2/proposicoes/100;Aprovado;1\n" +
      "101-1;2019-03-06;2019-03-06T20:00:00;PLEN;PL 2/2019;https://dadosabertos.camara.leg.br/api/v2/proposicoes/101;Simbólica;\n";
    const votos =
      "idVotacao;dataHoraVoto;voto;deputado_id;deputado_nome;deputado_siglaPartido;deputado_siglaUf\n" +
      "100-1;2019-03-05T20:01:00;Sim;11;Deputada Exemplo;ABC;SP\n" +
      "100-1;2019-03-05T20:01:01;Não;12;Deputado Exemplo;XYZ;RJ\n";
    const voting = parseCamaraBulkVoting(
      { id: "101-1", aprovacao: "", uriProposicaoObjeto: "https://x/proposicoes/101" },
      [],
    )!;
    expect(voting.result).toBeNull();

    let persistedVotes = 0;
    const summary = await importCamaraBulkYear(
      2019,
      { dryRun: false },
      {
        fetchText: async (url) => (url.includes("votacoesVotos") ? votos : votacoes),
        persist: async (v) => {
          persistedVotes += v.votes.length;
          return { persisted: v.votes.length, matchedPolitician: 1, unmatchedPolitician: v.votes.length - 1 };
        },
        recordCoverage: async () => {},
      },
    );
    expect(persistedVotes).toBe(2);
    expect(summary.houses[0]).toMatchObject({
      votingsSeen: 2, votingsWithNominalVotes: 1, votingsWithoutNominalVotes: 1,
      votesSeen: 2, votesPersisted: 2, votesMatchedPolitician: 1, votesUnmatchedPolitician: 1,
    });
  });
});
