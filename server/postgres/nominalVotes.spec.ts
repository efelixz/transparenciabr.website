// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  chunkVoteWindow,
  labelVoteChoice,
  nextPageUrl,
  normalizeVoteChoice,
  parseCamaraVoting,
  parseMatterReference,
  parseSenadoVotings,
  persistNominalVoting,
  resolveVoteWindow,
  summarizeVotes,
} from "./nominalVotes";
import { parseVotesCliArgs } from "./importFederalVotes";

// Fixtures no formato publicado pelas APIs oficiais (nomes fictícios de exemplo).
const camaraVotacao = {
  id: "2270800-42",
  uri: "https://dadosabertos.camara.leg.br/api/v2/votacoes/2270800-42",
  data: "2026-12-09",
  dataHoraRegistro: "2026-12-09T21:14:00",
  siglaOrgao: "PLEN",
  uriOrgao: "https://dadosabertos.camara.leg.br/api/v2/orgaos/180",
  proposicaoObjeto: "PL 1234/2025",
  uriProposicaoObjeto: "https://dadosabertos.camara.leg.br/api/v2/proposicoes/2270800",
  descricao: "Aprovado o Projeto de Lei nº 1.234, de 2025, ressalvados os destaques.",
  aprovacao: 1,
};
const camaraVotos = {
  dados: [
    {
      tipoVoto: "Sim",
      dataRegistroVoto: "2026-12-09T21:10:11",
      deputado_: { id: 204554, nome: "Deputada Exemplo", siglaPartido: "ABC", siglaUf: "SP" },
    },
    {
      tipoVoto: "Não",
      dataRegistroVoto: "2026-12-09T21:10:12",
      deputado_: { id: 204555, nome: "Deputado Exemplo", siglaPartido: "XYZ", siglaUf: "RJ" },
    },
    {
      tipoVoto: "Abstenção",
      deputado_: { id: 204556, nome: "Outra Deputada", siglaPartido: "ABC", siglaUf: "MG" },
    },
    // duplicado no payload: não pode contar duas vezes
    {
      tipoVoto: "Sim",
      deputado_: { id: 204554, nome: "Deputada Exemplo", siglaPartido: "ABC", siglaUf: "SP" },
    },
  ],
  links: [{ rel: "self", href: "https://dadosabertos.camara.leg.br/api/v2/votacoes/2270800-42/votos" }],
};

const senadoPayload = [
  {
    codigoSessaoVotacao: 7097,
    codigoMateria: 167890,
    sigla: "PEC",
    numero: "14",
    ano: "2021",
    ementa: "Altera os arts. 40, 198 e 201 da Constituição Federal.",
    dataSessao: "2026-12-10",
    descricaoVotacao: "Votação nominal da PEC 14/2021, em segundo turno.",
    resultado: "Aprovada",
    votos: [
      {
        codigoParlamentar: 5012,
        nomeParlamentar: "Senadora Exemplo",
        siglaVotoParlamentar: "Sim",
        descricaoVotoParlamentar: "Sim",
        siglaPartido: "ABC",
        ufParlamentar: "BA",
      },
      {
        codigoParlamentar: 5013,
        nomeParlamentar: "Senador Exemplo",
        siglaVotoParlamentar: "Ausente",
        descricaoVotoParlamentar: "Ausente",
        siglaPartido: "XYZ",
        ufParlamentar: "GO",
      },
      {
        codigoParlamentar: 5014,
        nomeParlamentar: "Senador Presidente",
        siglaVotoParlamentar: "Presidente",
        descricaoVotoParlamentar: "Presidente (art. 51 RISF)",
        siglaPartido: "ABC",
        ufParlamentar: "DF",
      },
    ],
  },
  { codigoSessaoVotacao: 7098, codigoMateria: 167891, sigla: "PL", numero: "1", ano: "2026", votos: [] },
];

describe("parsing Câmara", () => {
  it("liga votação à matéria e ao deputado por ID oficial, com partido/UF da data", () => {
    const voting = parseCamaraVoting(camaraVotacao, camaraVotos)!;
    expect(voting.matterExternalId).toBe("2270800");
    expect(voting.matter).toMatchObject({ type: "PL", number: "1234", year: "2025" });
    expect(voting.result).toBe("Aprovada");
    expect(voting.organ).toBe("PLEN");
    expect(voting.votes).toHaveLength(3); // duplicado removido
    expect(voting.votes[0]).toMatchObject({
      voterExternalId: "204554",
      party: "ABC",
      state: "SP",
      voteChoice: "SIM",
      presence: null, // voto "Sim" não vira presença declarada
    });
    expect(summarizeVotes(voting.votes)).toEqual({ SIM: 1, NAO: 1, ABSTENCAO: 1 });
  });

  it("aprovacao null não é rejeição e votação simbólica não inventa votos", () => {
    const voting = parseCamaraVoting({ ...camaraVotacao, aprovacao: null }, { dados: [] })!;
    expect(voting.result).toBeNull();
    expect(voting.votes).toEqual([]);
    expect(parseCamaraVoting({ ...camaraVotacao, aprovacao: 0 }, camaraVotos)!.result).toBe("Rejeitada");
  });
});

describe("parsing Senado", () => {
  it("preserva ausência declarada e presidência sem inferir presença dos demais", () => {
    const [voting, empty] = parseSenadoVotings(senadoPayload);
    expect(voting.matterExternalId).toBe("167890");
    expect(voting.matter).toMatchObject({ type: "PEC", number: "14", year: "2021" });
    expect(voting.result).toBe("Aprovada");
    expect(voting.votedAt).toBe("2026-12-10T12:00:00.000Z"); // sem hora: dia preservado
    expect(voting.votes[0]).toMatchObject({ voteChoice: "SIM", presence: null, party: "ABC", state: "BA" });
    expect(voting.votes[1]).toMatchObject({ voteChoice: "AUSENTE", presence: "ausente" });
    expect(voting.votes[2]).toMatchObject({ voteChoice: "PRESIDENTE", presence: null });
    expect(empty.votes).toEqual([]);
    expect(parseSenadoVotings({ inesperado: true })).toEqual([]);
  });
});

describe("normalização honesta", () => {
  it("não adivinha sigla ambígua nem presença", () => {
    expect(normalizeVoteChoice("A")).toEqual({ choice: "OUTRO", presence: null });
    expect(normalizeVoteChoice("Obstrução").choice).toBe("OBSTRUCAO");
    expect(normalizeVoteChoice("Art. 17").choice).toBe("PRESIDENTE");
    expect(normalizeVoteChoice("")).toEqual({ choice: "OUTRO", presence: null });
    expect(labelVoteChoice("NAO")).toBe("Não");
    expect(labelVoteChoice(null)).toBe("Não informado");
  });

  it("extrai referência de matéria nos formatos das duas casas", () => {
    expect(parseMatterReference("PEC nº 14, de 2021")).toEqual({ type: "PEC", number: "14", year: "2021" });
    expect(parseMatterReference("sem código")).toBeNull();
  });
});

describe("janela, paginação e CLI", () => {
  it("janela diária com sobreposição e blocos de até 30 dias", () => {
    const window = resolveVoteWindow(7, new Date("2026-12-12T15:00:00Z"));
    expect(window).toEqual({ start: "2026-12-06", end: "2026-12-12" });
    expect(chunkVoteWindow("2026-10-01", "2026-12-12", 30)).toEqual([
      { start: "2026-10-01", end: "2026-10-30" },
      { start: "2026-10-31", end: "2026-11-29" },
      { start: "2026-11-30", end: "2026-12-12" },
    ]);
    expect(chunkVoteWindow("2026-12-12", "2026-12-01")).toEqual([]);
  });

  it("só segue paginação para o mesmo host oficial", () => {
    const current = "https://dadosabertos.camara.leg.br/api/v2/votacoes?pagina=1";
    expect(
      nextPageUrl({ links: [{ rel: "next", href: "https://dadosabertos.camara.leg.br/api/v2/votacoes?pagina=2" }] }, current),
    ).toContain("pagina=2");
    expect(nextPageUrl({ links: [{ rel: "next", href: "https://exemplo.invalid/x" }] }, current)).toBeNull();
    expect(nextPageUrl({ links: [] }, current)).toBeNull();
  });

  it("parseia argumentos de importação/backfill", () => {
    expect(parseVotesCliArgs(["--days=90", "--casa=senado"])).toEqual({ days: 90, houses: ["senado"] });
    expect(parseVotesCliArgs(["--inicio=2026-01-01", "--fim=2026-01-31", "--max=10"])).toEqual({
      start: "2026-01-01",
      end: "2026-01-31",
      maxVotingsPerHouse: 10,
    });
  });
});

describe("persistência idempotente", () => {
  it("grava com ON CONFLICT e rodar de novo usa as mesmas chaves", async () => {
    const calls: Array<{ sql: string; params: unknown[] }> = [];
    const query = async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      return { rows: sql.startsWith("SELECT id FROM legislative_matters") ? [{ id: 77 }] : [] };
    };
    const voting = parseCamaraVoting(camaraVotacao, camaraVotos)!;
    expect(await persistNominalVoting(query, voting)).toBe(3);
    const firstRun = calls.map((c) => JSON.stringify(c.params));
    calls.length = 0;
    expect(await persistNominalVoting(query, voting)).toBe(3);
    expect(calls.map((c) => JSON.stringify(c.params))).toEqual(firstRun);
    const voteInserts = calls.filter((c) => c.sql.includes("INSERT INTO legislative_votes"));
    expect(voteInserts).toHaveLength(3);
    for (const insert of voteInserts) {
      expect(insert.sql).toContain("ON CONFLICT (matter_id, external_vote_id, voter_name) DO UPDATE");
      expect(insert.sql).toContain("source_house = $2 AND external_id = $3"); // vínculo por ID oficial
    }
  });

  it("não grava votação sem matéria identificável nem sem votos nominais", async () => {
    const query = async () => ({ rows: [] });
    const semMateria = { ...parseCamaraVoting(camaraVotacao, camaraVotos)!, matterExternalId: null };
    expect(await persistNominalVoting(query, semMateria)).toBe(0);
    const simbolica = parseCamaraVoting(camaraVotacao, { dados: [] })!;
    expect(await persistNominalVoting(query, simbolica)).toBe(0);
  });
});
