/**
 * Votações nominais federais (Câmara e Senado): parsing e normalização.
 *
 * Regras de honestidade:
 * - voto e presença só existem quando a fonte oficial os traz explicitamente;
 *   nunca inferimos ausência pela falta de um nome na lista, nem presença
 *   a partir de um voto "Sim";
 * - `aprovacao: null` na Câmara NÃO significa rejeição: resultado fica null;
 * - o rótulo bruto da fonte é preservado em `voteLabelRaw` para auditoria.
 */

export type VoteHouse = "camara" | "senado";

export type VoteChoice =
  | "SIM"
  | "NAO"
  | "ABSTENCAO"
  | "OBSTRUCAO"
  | "AUSENTE"
  | "PRESENTE_SEM_VOTO"
  | "PRESIDENTE"
  | "OUTRO";

export interface NormalizedNominalVote {
  voterExternalId: string | null;
  voterName: string;
  party: string | null;
  state: string | null;
  voteChoice: VoteChoice;
  voteLabelRaw: string;
  /** Só quando a fonte declara presença/ausência no próprio registro. */
  presence: "presente" | "ausente" | null;
  votedAt: string | null;
}

export interface NormalizedVoting {
  house: VoteHouse;
  externalVoteId: string;
  matterExternalId: string | null;
  matter: {
    type: string | null;
    number: string | null;
    year: string | null;
    summary: string | null;
  } | null;
  description: string | null;
  /** Resultado oficial ("Aprovada", "Rejeitada", ...); null = fonte não informou. */
  result: string | null;
  organ: string | null;
  votedAt: string | null;
  sourceUrl: string;
  votes: NormalizedNominalVote[];
}

const CHOICE_LABELS: Record<VoteChoice, string> = {
  SIM: "Sim",
  NAO: "Não",
  ABSTENCAO: "Abstenção",
  OBSTRUCAO: "Obstrução",
  AUSENTE: "Ausente",
  PRESENTE_SEM_VOTO: "Presente, sem votar",
  PRESIDENTE: "Presidindo a sessão",
  OUTRO: "Outro registro da fonte",
};

export function labelVoteChoice(choice: string | null | undefined): string {
  if (!choice) return "Não informado";
  return CHOICE_LABELS[choice as VoteChoice] ?? choice;
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

function clean(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text : null;
}

/**
 * Normaliza o voto bruto. Aceita as formas publicadas pelas duas casas
 * ("Sim", "Não", "Abstenção", "Obstrução", "Ausente", "Presidente ...",
 * "Art. 17" na Câmara para quem preside, siglas "S"/"N" do Senado).
 * Siglas ambíguas de uma letra (ex.: "A", "P") NÃO são adivinhadas:
 * viram OUTRO com o rótulo bruto preservado.
 */
export function normalizeVoteChoice(raw: unknown): { choice: VoteChoice; presence: "presente" | "ausente" | null } {
  const text = stripAccents(String(raw ?? ""));
  if (!text) return { choice: "OUTRO", presence: null };
  if (text === "sim" || text === "s") return { choice: "SIM", presence: null };
  if (text === "nao" || text === "n") return { choice: "NAO", presence: null };
  if (text.startsWith("abstenc") || text.startsWith("absteve")) return { choice: "ABSTENCAO", presence: null };
  if (text.startsWith("obstruc") || text.startsWith("obstru")) return { choice: "OBSTRUCAO", presence: null };
  if (text.includes("ausent") || text.includes("ausencia") || text.includes("licenca") || text.includes("afastad")) {
    return { choice: "AUSENTE", presence: "ausente" };
  }
  if (text.startsWith("presidente") || text.includes("art. 17") || text.includes("art.17") || text.includes("art. 51")) {
    return { choice: "PRESIDENTE", presence: null };
  }
  if (text.startsWith("presente")) return { choice: "PRESENTE_SEM_VOTO", presence: "presente" };
  return { choice: "OUTRO", presence: null };
}

function validIsoOrNull(value: unknown): string | null {
  const text = clean(value);
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** "2026-12-10" (Senado, sem hora) vira meio-dia UTC para não trocar o dia no fuso. */
function senadoDateOrNull(value: unknown, time?: unknown): string | null {
  const text = clean(value);
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const hora = clean(time);
    if (hora && /^\d{2}:\d{2}/.test(hora)) {
      return validIsoOrNull(`${text}T${hora.slice(0, 5)}:00-03:00`);
    }
    return `${text}T12:00:00.000Z`;
  }
  return validIsoOrNull(text);
}

/** Extrai tipo/número/ano de textos como "PL 1234/2025" ou "PEC nº 14, de 2021". */
export function parseMatterReference(text: unknown): { type: string; number: string; year: string } | null {
  const value = clean(text);
  if (!value) return null;
  const slash = value.match(/\b([A-Z]{2,6})\s*(?:n[ºo.]?\s*)?(\d{1,6})\s*\/\s*(\d{4})\b/);
  if (slash) return { type: slash[1], number: slash[2], year: slash[3] };
  const comma = value.match(/\b([A-Z]{2,6})\s*(?:n[ºo.]?\s*)?(\d{1,6})\s*,\s*de\s*(\d{4})\b/i);
  if (comma) return { type: comma[1].toUpperCase(), number: comma[2], year: comma[3] };
  return null;
}

function trailingId(uri: unknown): string | null {
  const text = clean(uri);
  if (!text) return null;
  const match = text.match(/\/(\d+)(?:\?.*)?$/);
  return match ? match[1] : null;
}

/**
 * Câmara: item de GET /votacoes (ou /proposicoes/{id}/votacoes) +
 * payload de GET /votacoes/{id}/votos ({ dados: [{ tipoVoto, dataRegistroVoto,
 * deputado_: { id, nome, siglaPartido, siglaUf } }] }).
 * Votação simbólica retorna `dados: []`: votes fica vazio, sem inventar nomes.
 */
export function parseCamaraVoting(votacao: any, votosPayload: any): NormalizedVoting | null {
  const externalVoteId = clean(votacao?.id);
  if (!externalVoteId) return null;
  const matterExternalId = trailingId(votacao?.uriProposicaoObjeto);
  const reference = parseMatterReference(votacao?.proposicaoObjeto);
  const votedAt = validIsoOrNull(votacao?.dataHoraRegistro) ?? senadoDateOrNull(votacao?.data);
  const rows: any[] = Array.isArray(votosPayload?.dados) ? votosPayload.dados : [];
  const votes: NormalizedNominalVote[] = [];
  for (const row of rows) {
    const deputado = row?.deputado_ ?? row?.deputado ?? {};
    const voterName = clean(deputado?.nome ?? row?.deputado_nome);
    const raw = clean(row?.tipoVoto);
    if (!voterName || !raw) continue;
    const { choice, presence } = normalizeVoteChoice(raw);
    votes.push({
      voterExternalId: clean(deputado?.id ?? row?.deputado_id),
      voterName,
      party: clean(deputado?.siglaPartido),
      state: clean(deputado?.siglaUf),
      voteChoice: choice,
      voteLabelRaw: raw,
      presence,
      votedAt: validIsoOrNull(row?.dataRegistroVoto) ?? votedAt,
    });
  }
  return {
    house: "camara",
    externalVoteId,
    matterExternalId,
    matter: reference ? { ...reference, summary: null } : null,
    description: clean(votacao?.descricao),
    // aprovacao: 1 = aprovada, 0 = rejeitada, null = fonte não declarou resultado.
    result: votacao?.aprovacao === 1 ? "Aprovada" : votacao?.aprovacao === 0 ? "Rejeitada" : null,
    organ: clean(votacao?.siglaOrgao),
    votedAt,
    sourceUrl: `https://dadosabertos.camara.leg.br/api/v2/votacoes/${externalVoteId}/votos`,
    votes: dedupeVotes(votes),
  };
}

/**
 * Senado: item de GET legis.senado.leg.br/dadosabertos/votacao?dataInicio&dataFim
 * (array; cada item traz a matéria e `votos` nominais embutidos).
 */
export function parseSenadoVoting(item: any): NormalizedVoting | null {
  const externalVoteId = clean(item?.codigoSessaoVotacao ?? item?.codigoVotacao);
  if (!externalVoteId) return null;
  const matterExternalId = clean(item?.codigoMateria);
  const votedAt = senadoDateOrNull(item?.dataSessao ?? item?.data, item?.horaInicio ?? item?.hora);
  const rows: any[] = Array.isArray(item?.votos) ? item.votos : item?.votos ? [item.votos] : [];
  const votes: NormalizedNominalVote[] = [];
  for (const row of rows) {
    const voterName = clean(row?.nomeParlamentar);
    // A descrição por extenso é menos ambígua que a sigla; a sigla é o fallback.
    const raw = clean(row?.descricaoVotoParlamentar) ?? clean(row?.siglaVotoParlamentar);
    if (!voterName || !raw) continue;
    const { choice, presence } = normalizeVoteChoice(raw);
    votes.push({
      voterExternalId: clean(row?.codigoParlamentar),
      voterName,
      party: clean(row?.siglaPartido ?? row?.partido),
      state: clean(row?.ufParlamentar ?? row?.siglaUf ?? row?.uf),
      voteChoice: choice,
      voteLabelRaw: raw,
      presence,
      votedAt,
    });
  }
  const type = clean(item?.sigla);
  return {
    house: "senado",
    externalVoteId,
    matterExternalId,
    matter:
      type || matterExternalId
        ? {
            type,
            number: clean(item?.numero),
            year: clean(item?.ano),
            summary: clean(item?.ementa),
          }
        : null,
    description: clean(item?.descricaoVotacao ?? item?.descricao),
    result: clean(item?.resultado ?? item?.descricaoResultado),
    organ: clean(item?.siglaOrgao ?? item?.orgao),
    votedAt,
    sourceUrl: matterExternalId
      ? `https://legis.senado.leg.br/dadosabertos/votacao?codigoMateria=${matterExternalId}`
      : `https://legis.senado.leg.br/dadosabertos/votacao?codigoSessaoVotacao=${externalVoteId}`,
    votes: dedupeVotes(votes),
  };
}

export function parseSenadoVotings(payload: unknown): NormalizedVoting[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .map((item) => parseSenadoVoting(item))
    .filter((voting): voting is NormalizedVoting => voting !== null);
}

/** Idempotência dentro do payload: mesmo parlamentar na mesma votação conta uma vez. */
export function dedupeVotes(votes: NormalizedNominalVote[]): NormalizedNominalVote[] {
  const seen = new Map<string, NormalizedNominalVote>();
  for (const vote of votes) {
    const key = vote.voterExternalId ? `id:${vote.voterExternalId}` : `nome:${stripAccents(vote.voterName)}`;
    if (!seen.has(key)) seen.set(key, vote);
  }
  return [...seen.values()];
}

export function summarizeVotes(votes: Array<{ voteChoice: string }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const vote of votes) counts[vote.voteChoice] = (counts[vote.voteChoice] ?? 0) + 1;
  return counts;
}

/** Janela de coleta em datas America/Sao_Paulo (AAAA-MM-DD), fim = hoje. */
export function resolveVoteWindow(days: number, now = new Date()): { start: string; end: string } {
  const safeDays = Math.max(1, Math.min(730, Math.floor(days) || 7));
  const fmt = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return { start: fmt(new Date(now.getTime() - (safeDays - 1) * 86_400_000)), end: fmt(now) };
}

/** Divide a janela em blocos respeitosos com os limites das APIs (Câmara ~3 meses). */
export function chunkVoteWindow(start: string, end: string, maxDays = 30): Array<{ start: string; end: string }> {
  const chunks: Array<{ start: string; end: string }> = [];
  const startMs = Date.parse(`${start}T12:00:00Z`);
  const endMs = Date.parse(`${end}T12:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return [];
  const step = Math.max(1, maxDays) * 86_400_000;
  for (let cursor = startMs; cursor <= endMs; cursor += step) {
    const chunkEnd = Math.min(cursor + step - 86_400_000, endMs);
    chunks.push({
      start: new Date(cursor).toISOString().slice(0, 10),
      end: new Date(chunkEnd).toISOString().slice(0, 10),
    });
  }
  return chunks;
}

/**
 * Próxima página da Câmara a partir de `links`, aceita apenas se apontar
 * para o mesmo host oficial da URL atual (não seguir link arbitrário).
 */
export function nextPageUrl(payload: any, currentUrl: string): string | null {
  const links: any[] = Array.isArray(payload?.links) ? payload.links : [];
  const next = links.find((link) => link?.rel === "next")?.href;
  if (!next) return null;
  try {
    const resolved = new URL(String(next), currentUrl);
    return resolved.hostname === new URL(currentUrl).hostname && resolved.protocol === "https:"
      ? resolved.toString()
      : null;
  } catch {
    return null;
  }
}

export type QueryFn = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

/**
 * Persiste uma votação nominal de forma idempotente: rodar de novo com o
 * mesmo payload atualiza as mesmas linhas (ON CONFLICT), sem duplicar.
 * Retorna quantos votos foram gravados; 0 quando não há matéria identificável
 * ou a votação não trouxe votos nominais (ex.: simbólica).
 */
export async function persistNominalVoting(
  query: QueryFn,
  voting: NormalizedVoting,
  matterFallback?: { type: string | null; number: string | null; year: string | null; summary: string | null } | null,
): Promise<number> {
  return (await persistNominalVotingDetailed(query, voting, matterFallback)).persisted;
}

export async function persistNominalVotingDetailed(
  query: QueryFn,
  voting: NormalizedVoting,
  matterFallback?: { type: string | null; number: string | null; year: string | null; summary: string | null } | null,
): Promise<PersistNominalResult> {
  const empty: PersistNominalResult = { persisted: 0, matchedPolitician: 0, unmatchedPolitician: 0 };
  if (!voting.matterExternalId || voting.votes.length === 0) return empty;
  const matter = voting.matter ?? matterFallback ?? null;
  const type = matter?.type ?? "Não informado";
  const number = matter?.number ?? "";
  const year = matter?.year ?? "";
  const matterSourceUrl =
    voting.house === "camara"
      ? `https://dadosabertos.camara.leg.br/api/v2/proposicoes/${voting.matterExternalId}`
      : `https://legis.senado.leg.br/dadosabertos/materia/${voting.matterExternalId}`;
  // Não sobrescreve matéria já enriquecida pelo importador legislativo;
  // só completa ementa quando ela ainda está vazia.
  await query(
    `INSERT INTO legislative_matters (slug, external_id, house, matter_type, matter_number, matter_year, summary, source_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (house, external_id) DO UPDATE SET
       summary = COALESCE(legislative_matters.summary, EXCLUDED.summary)`,
    [
      `${voting.house}-${voting.matterExternalId}`,
      voting.matterExternalId,
      voting.house,
      type,
      number,
      year,
      matter?.summary ?? null,
      matterSourceUrl,
    ],
  );
  const matterRows = (
    await query("SELECT id FROM legislative_matters WHERE house = $1 AND external_id = $2", [
      voting.house,
      voting.matterExternalId,
    ])
  ).rows;
  const matterId = matterRows[0]?.id;
  if (!matterId) return empty;

  let persisted = 0;
  let matchedPolitician = 0;
  for (const vote of voting.votes) {
    const inserted = await query(
      `INSERT INTO legislative_votes
         (matter_id, politician_id, voter_name, vote_choice, voted_at, external_vote_id, source_url,
          voter_external_id, party_acronym, state, vote_label_raw, presence, voting_description,
          voting_result, organ, collected_at)
       VALUES ($1,
         (SELECT id FROM politicians WHERE source_house = $2 AND external_id = $3 LIMIT 1),
         $4, $5, $6, $7, $8, $3, $9, $10, $11, $12, $13, $14, $15, now())
       ON CONFLICT (matter_id, external_vote_id, voter_name) DO UPDATE SET
         vote_choice = EXCLUDED.vote_choice,
         voted_at = EXCLUDED.voted_at,
         source_url = EXCLUDED.source_url,
         voter_external_id = COALESCE(EXCLUDED.voter_external_id, legislative_votes.voter_external_id),
         party_acronym = COALESCE(EXCLUDED.party_acronym, legislative_votes.party_acronym),
         state = COALESCE(EXCLUDED.state, legislative_votes.state),
         vote_label_raw = EXCLUDED.vote_label_raw,
         presence = EXCLUDED.presence,
         voting_description = COALESCE(EXCLUDED.voting_description, legislative_votes.voting_description),
         voting_result = COALESCE(EXCLUDED.voting_result, legislative_votes.voting_result),
         organ = COALESCE(EXCLUDED.organ, legislative_votes.organ),
         politician_id = COALESCE(EXCLUDED.politician_id, legislative_votes.politician_id),
         collected_at = now()
       RETURNING politician_id`,
      [
        matterId,
        voting.house,
        vote.voterExternalId,
        vote.voterName,
        vote.voteChoice,
        vote.votedAt,
        voting.externalVoteId,
        voting.sourceUrl,
        vote.party,
        vote.state,
        vote.voteLabelRaw,
        vote.presence,
        voting.description,
        voting.result,
        voting.organ,
      ],
    );
    persisted += 1;
    if (inserted.rows[0]?.politician_id) matchedPolitician += 1;
  }
  return { persisted, matchedPolitician, unmatchedPolitician: persisted - matchedPolitician };
}

/**
 * Arquivo anual em massa da Câmara (votacoes-<ano>.csv +
 * votacoesVotos-<ano>.csv): mesmo formato lógico da API, sem uma
 * requisição por votação. Colunas conferidas na documentação dos
 * arquivos: votacoes (id, data, dataHoraRegistro, siglaOrgao,
 * proposicaoObjeto, uriProposicaoObjeto, descricao, aprovacao) e
 * votacoesVotos (idVotacao, dataHoraVoto, voto, deputado_id,
 * deputado_nome, deputado_siglaPartido, deputado_siglaUf).
 * `aprovacao` no CSV vem como texto "1"/"0"/"" — vazio continua sendo
 * "fonte não declarou resultado", nunca rejeição.
 */
export function parseCamaraBulkVoting(
  votacaoRow: Record<string, string>,
  voteRows: Array<Record<string, string>>,
): NormalizedVoting | null {
  const aprovacaoRaw = clean(votacaoRow.aprovacao);
  const voting = parseCamaraVoting(
    {
      id: votacaoRow.id,
      data: votacaoRow.data,
      dataHoraRegistro: votacaoRow.dataHoraRegistro,
      siglaOrgao: votacaoRow.siglaOrgao,
      proposicaoObjeto: votacaoRow.proposicaoObjeto,
      uriProposicaoObjeto: votacaoRow.uriProposicaoObjeto,
      descricao: votacaoRow.descricao,
      aprovacao: aprovacaoRaw === "1" ? 1 : aprovacaoRaw === "0" ? 0 : null,
    },
    {
      dados: voteRows.map((row) => ({
        tipoVoto: row.voto ?? row.tipoVoto,
        dataRegistroVoto: row.dataHoraVoto,
        deputado_: {
          id: row.deputado_id,
          nome: row.deputado_nome,
          siglaPartido: row.deputado_siglaPartido,
          siglaUf: row.deputado_siglaUf,
        },
      })),
    },
  );
  if (voting) {
    voting.sourceUrl = `https://dadosabertos.camara.leg.br/arquivos/votacoesVotos/csv/votacoesVotos-${(voting.votedAt ?? "").slice(0, 4) || "ano"}.csv#${voting.externalVoteId}`;
  }
  return voting;
}

export interface PersistNominalResult {
  persisted: number;
  /** Votos ligados a político da base por ID oficial da casa. */
  matchedPolitician: number;
  /** Votos gravados sem vínculo (nome/partido/UF da fonte, sem perfil). */
  unmatchedPolitician: number;
}
