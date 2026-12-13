import { escapeLikePattern } from "../security/sqlLike";
import type { RequestHandler } from "express";
import { getPgPool } from "../postgres/client";

export const globalSearch: RequestHandler = async (req, res, next) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 2 || query.length > 120) { res.status(400).json({ error: "Informe uma busca entre 2 e 120 caracteres." }); return; }
  try {
    const pattern = `%${escapeLikePattern(query)}%`;
    const [politicians, scandals, candidates] = await Promise.all([
      getPgPool().query("SELECT slug, COALESCE(display_name, full_name) AS title, office_title AS subtitle FROM politicians WHERE COALESCE(display_name, full_name) ILIKE $1 ESCAPE '\\' ORDER BY updated_at DESC LIMIT 8", [pattern]),
      getPgPool().query("SELECT slug, title, subtitle FROM scandals WHERE title ILIKE $1 ESCAPE '\\' OR COALESCE(summary_30s,'') ILIKE $1 ESCAPE '\\' ORDER BY updated_at DESC LIMIT 8", [pattern]),
      getPgPool().query("SELECT slug, payload_json FROM scandal_editorial_queue WHERE item_type='news_candidate' AND payload_json->>'title' ILIKE $1 ESCAPE '\\' ORDER BY updated_at DESC LIMIT 8", [pattern]),
    ]);
    res.json({ results: [
      ...politicians.rows.map((item) => ({ type: "politico", title: item.title, subtitle: item.subtitle, href: `/politicos/${item.slug}` })),
      ...scandals.rows.map((item) => ({ type: "dossie", title: item.title, subtitle: item.subtitle, href: `/escandalos/${item.slug}` })),
      ...candidates.rows.map((item) => ({ type: "monitoramento", title: item.payload_json?.title, subtitle: item.payload_json?.source, href: `/escandalos?monitoramento=${item.slug}` })),
    ] });
  } catch (error) { next(error); }
};
