import { getPgPool } from "./client";
import { labelVoteChoice, summarizeVotes } from "./nominalVotes";
import type {
  LegislativeNominalVoting,
  LegislativeNominalVotesCoverage,
} from "@shared/api";

const EMPTY_OBSERVATION =
  "Nenhum voto nominal importado para esta matéria ainda. Pode ser votação simbólica " +
  "(sem registro por nome na fonte) ou coleta pendente — não significa que ninguém votou.";

/**
 * Votações nominais importadas de uma matéria, agrupadas por votação.
 * Falha de banco vira estado "indisponivel" (não derruba o detalhe da matéria
 * nem finge que a cobertura é zero).
 */
export async function getMatterNominalVotes(
  house: string,
  externalId: string,
): Promise<{ votacoes: LegislativeNominalVoting[]; cobertura: LegislativeNominalVotesCoverage }> {
  try {
    const pool = getPgPool();
    const result = await pool.query(
      `SELECT v.external_vote_id, v.voter_name, v.vote_choice, v.vote_label_raw,
              v.party_acronym, v.state, v.presence, v.voted_at,
              v.voting_description, v.voting_result, v.organ, v.source_url, v.collected_at,
              p.slug AS politician_slug
       FROM legislative_votes v
       JOIN legislative_matters m ON m.id = v.matter_id
       LEFT JOIN politicians p ON p.id = v.politician_id
       WHERE m.house = $1 AND m.external_id = $2
       ORDER BY v.voted_at DESC NULLS LAST, v.external_vote_id DESC, v.voter_name ASC
       LIMIT 5000`,
      [house, externalId],
    );

    const byVoting = new Map<string, LegislativeNominalVoting>();
    for (const row of result.rows as any[]) {
      let voting = byVoting.get(row.external_vote_id);
      if (!voting) {
        voting = {
          votacaoId: row.external_vote_id,
          descricao: row.voting_description,
          resultado: row.voting_result,
          orgao: row.organ,
          dataHora: row.voted_at ? new Date(row.voted_at).toISOString() : null,
          fonteUrl: row.source_url,
          coletadoEm: row.collected_at ? new Date(row.collected_at).toISOString() : null,
          placar: {},
          votos: [],
        };
        byVoting.set(row.external_vote_id, voting);
      }
      voting.votos.push({
        nome: row.voter_name,
        partido: row.party_acronym,
        uf: row.state,
        escolhaCodigo: row.vote_choice,
        escolha: labelVoteChoice(row.vote_choice),
        rotuloFonte: row.vote_label_raw,
        presenca: row.presence,
        politicoSlug: row.politician_slug,
      });
    }
    const votacoes = [...byVoting.values()];
    for (const voting of votacoes) {
      voting.placar = summarizeVotes(voting.votos.map((v) => ({ voteChoice: v.escolhaCodigo })));
    }
    const dates = votacoes.map((v) => v.dataHora).filter(Boolean).sort() as string[];
    const coletas = votacoes.map((v) => v.coletadoEm).filter(Boolean).sort() as string[];
    return {
      votacoes,
      cobertura: {
        estado: votacoes.length ? "ok" : "vazio",
        totalVotacoes: votacoes.length,
        totalVotos: votacoes.reduce((sum, v) => sum + v.votos.length, 0),
        periodoInicio: dates[0] ?? null,
        periodoFim: dates[dates.length - 1] ?? null,
        ultimaColeta: coletas[coletas.length - 1] ?? null,
        observacao: votacoes.length
          ? "Votos nominais importados da API oficial da casa. Ausência e abstenção só aparecem quando a fonte as registra; nome fora da lista não é ausência comprovada."
          : EMPTY_OBSERVATION,
      },
    };
  } catch {
    return {
      votacoes: [],
      cobertura: {
        estado: "indisponivel",
        totalVotacoes: 0,
        totalVotos: 0,
        periodoInicio: null,
        periodoFim: null,
        ultimaColeta: null,
        observacao: "A consulta aos votos nominais importados falhou agora; tente novamente em instantes.",
      },
    };
  }
}
