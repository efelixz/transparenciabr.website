import { getPgPool } from "./client";

export async function getPoliticianLegalEventsBySlug(slug: string) {
  const pool = getPgPool();
  
  // 1. Get politician ID
  const pidRes = await pool.query<{id: number}>(`SELECT id FROM politicians WHERE slug = $1 LIMIT 1`, [slug]);
  if (pidRes.rows.length === 0) return [];
  const pid = pidRes.rows[0].id;
  
  const eventsRes = await pool.query<{
    id: number;
    event_type: string;
    status: string;
    summary: string;
    severity_score: number;
    source_url: string;
    created_at: Date;
  }>(`
    SELECT 
      id, event_type, status, summary, severity_score, source_url, COALESCE(occurred_at,created_at) AS created_at
    FROM politician_legal_events
    WHERE politician_id = $1
      AND event_type <> 'CONTRATO'
      AND metadata_json->>'relationshipVerified' = 'true'
    ORDER BY created_at DESC
  `, [pid]);
  
  return eventsRes.rows.map(r => ({
    id: r.id,
    tipo: r.event_type,
    status: r.status,
    resumo: r.summary,
    severidade: r.severity_score,
    url: r.source_url,
    data: r.created_at
  }));
}
