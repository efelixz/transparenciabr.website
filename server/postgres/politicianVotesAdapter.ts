import { getPgPool } from "./client";

export async function getPoliticianVotesBySlug(slug: string) {
  const pool = getPgPool();
  
  // 1. Get politician ID
  const pidRes = await pool.query<{id: number}>(`SELECT id FROM politicians WHERE slug = $1 LIMIT 1`, [slug]);
  if (pidRes.rows.length === 0) return [];
  const pid = pidRes.rows[0].id;
  
  // 2. Query votes and matters
  const votesRes = await pool.query<{
    vote_choice: string;
    voted_at: Date;
    matter_title: string;
    matter_type: string;
    matter_year: number;
    matter_summary: string;
    house: string;
    external_id: string;
  }>(`
    SELECT 
      v.vote_choice, 
      v.voted_at, 
      m.title as matter_title, 
      m.type as matter_type, 
      m.year as matter_year, 
      m.summary as matter_summary,
      m.house,
      m.external_id
    FROM legislative_votes v
    JOIN legislative_matters m ON m.id = v.matter_id
    WHERE v.politician_id = $1
    ORDER BY v.voted_at DESC, m.year DESC
    LIMIT 100
  `, [pid]);
  
  return votesRes.rows.map(r => ({
    escolha: r.vote_choice,
    data: r.voted_at,
    materia: r.matter_title,
    tipo: r.matter_type,
    ano: r.matter_year,
    ementa: r.matter_summary,
    casa: r.house,
    link: r.house === 'camara' ? `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${r.external_id}` : `https://www25.senado.leg.br/web/atividade/materias/-/materia/${r.external_id}`
  }));
}
