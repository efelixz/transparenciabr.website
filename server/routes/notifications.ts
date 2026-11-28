import type { RequestHandler } from "express";
import { getPgPool } from "../postgres/client";

export const listNotifications: RequestHandler = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const result = await getPgPool().query("SELECT id, slug, updated_at, payload_json FROM scandal_editorial_queue WHERE item_type='news_candidate' ORDER BY updated_at DESC LIMIT $1", [limit]);
    res.json({ notifications: result.rows.map((row) => ({ id: row.id, kind: row.payload_json?.reviewHistory?.length ? "review_update" : "new_candidate", title: row.payload_json?.title || row.slug, status: row.payload_json?.status || "pending", updatedAt: row.updated_at, href: `/escandalos?monitoramento=${row.slug}` })) });
  } catch (error) { next(error); }
};
