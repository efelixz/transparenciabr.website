import { getPgPool } from "./client";
import { labelVoteChoice } from "./nominalVotes";

export interface PoliticianVoteFilters {
  /** SIM, NAO, ABSTENCAO, OBSTRUCAO, AUSENTE, ... */
  choice?: string;
  house?: string;
  year?: number;
  limit?: number;
}

const KNOWN_CHOICES = new Set([
  "SIM", "NAO", "ABSTENCAO", "OBSTRUCAO", "AUSENTE", "PRESENTE_SEM_VOTO", "PRESIDENTE", "OUTRO",
]);

/**
 * Votos nominais de um político, ligados por ID oficial da casa
 * (politician_id só é preenchido no import quando source_house/external_id
 * batem; nunca por semelhança de nome).
 */
export async function getPoliticianVotesBySlug(slug: string, filters: PoliticianVoteFilters = {}) {
  const pool = getPgPool();
  const pidRes = await pool.query<{ id: number }>(
    "SELECT id FROM politicians WHERE slug = $1 LIMIT 1",
    [slug],
  );
  if (pidRes.rows.length === 0) return [];
  const pid = pidRes.rows[0].id;

  const params: unknown[] = [pid];
  const where = ["v.politician_id = $1"];
  if (filters.choice && KNOWN_CHOICES.has(filters.choice.toUpperCase())) {
    params.push(filters.choice.toUpperCase());
    where.push(`v.vote_choice = $${params.length}`);
  }
  if (filters.house === "camara" || filters.house === "senado") {
    params.push(filters.house);
    where.push(`m.house = $${params.length}`);
  }
  if (filters.year && Number.isInteger(filters.year)) {
    params.push(filters.year);
    where.push(`EXTRACT(YEAR FROM v.voted_at) = $${params.length}`);
  }
  const limit = Math.max(1, Math.min(500, Math.floor(filters.limit ?? 100)));
  params.push(limit);

  const votesRes = await pool.query(
    `SELECT
       v.vote_choice, v.vote_label_raw, v.voted_at, v.party_acronym, v.state,
       v.presence, v.voting_description, v.voting_result, v.organ,
       v.external_vote_id, v.source_url, v.collected_at,
       m.house, m.external_id, m.matter_type, m.matter_number, m.matter_year,
       m.summary AS matter_summary, m.source_url AS matter_source_url
     FROM legislative_votes v
     JOIN legislative_matters m ON m.id = v.matter_id
     WHERE ${where.join(" AND ")}
     ORDER BY v.voted_at DESC NULLS LAST, v.id DESC
     LIMIT $${params.length}`,
    params,
  );

  return votesRes.rows.map((r: any) => {
    const codigo = [r.matter_type, r.matter_number].filter(Boolean).join(" ") +
      (r.matter_year ? `/${r.matter_year}` : "");
    return {
      // Campos históricos consumidos pelo perfil:
      escolha: labelVoteChoice(r.vote_choice),
      data: r.voted_at ? new Date(r.voted_at).toISOString() : null,
      materia: codigo.trim() || "Matéria sem código informado",
      tipo: r.matter_type,
      ano: r.matter_year,
      ementa: r.matter_summary,
      casa: r.house,
      link:
        r.house === "camara"
          ? `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${r.external_id}`
          : `https://www25.senado.leg.br/web/atividade/materias/-/materia/${r.external_id}`,
      // Detalhe da votação nominal:
      escolhaCodigo: r.vote_choice,
      rotuloFonte: r.vote_label_raw,
      partido: r.party_acronym,
      uf: r.state,
      presenca: r.presence, // null = fonte não declarou; não inferir
      descricaoVotacao: r.voting_description,
      resultado: r.voting_result,
      orgao: r.organ,
      votacaoId: r.external_vote_id,
      fonteUrl: r.source_url,
      coletadoEm: r.collected_at ? new Date(r.collected_at).toISOString() : null,
      materiaId: `${r.house}-${r.external_id}`,
    };
  });
}
