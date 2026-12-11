import type { RequestHandler } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";

const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Apenas URLs HTTP(S) são permitidas.");

const idParamSchema = z.coerce.number().int().positive();

const updateSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "needs_evidence"]),
  investigationLinks: z.array(httpUrlSchema).max(20).optional(),
  politicianLinks: z.array(z.object({ id: z.number().int().positive(), slug: z.string().min(1), name: z.string().min(1), office: z.string().nullable().optional() })).max(20).optional(),
}).strict();

export const listScandalReviewQueue: RequestHandler = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const result = await getPgPool().query("SELECT id, slug, item_type, severity, payload_json, updated_at FROM scandal_editorial_queue WHERE item_type='news_candidate' ORDER BY updated_at DESC LIMIT $1", [limit]);
    res.json({ items: result.rows });
  } catch (error) { next(error); }
};

export const updateScandalReview: RequestHandler = async (req, res, next) => {
  const idParsed = idParamSchema.safeParse(req.params.id);
  const parsed = updateSchema.safeParse(req.body);
  if (!idParsed.success || !parsed.success) { res.status(400).json({ error: "Revisão inválida." }); return; }
  const itemId = idParsed.data;
  try {
    const result = await getPgPool().query("SELECT payload_json FROM scandal_editorial_queue WHERE id=$1 AND item_type='news_candidate'", [itemId]);
    if (!result.rows[0]) { res.status(404).json({ error: "Candidato não encontrado." }); return; }
    const previousPayload = result.rows[0].payload_json || {};
    const reviewedAt = new Date().toISOString();
    const payload = {
      ...previousPayload,
      ...parsed.data,
      reviewedAt,
      reviewHistory: [
        ...(Array.isArray(previousPayload.reviewHistory) ? previousPayload.reviewHistory : []),
        { from: previousPayload.status || "pending", to: parsed.data.status, at: reviewedAt },
      ].slice(-50),
    };
    const pool = getPgPool();
    await pool.query("UPDATE scandal_editorial_queue SET payload_json=$1::jsonb, updated_at=now() WHERE id=$2", [JSON.stringify(payload), itemId]);
    if (parsed.data.status === "approved") {
      await pool.query(
        `INSERT INTO scandals (slug, title, subtitle, status, summary_30s, explanation_simple, explanation_detailed, explanation_technical, involved_entities_json, documents_json, confirmed_facts, under_investigation)
         VALUES ($1,$2,$3,'investigacao',$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11)
         ON CONFLICT (slug) DO UPDATE SET title=excluded.title, subtitle=excluded.subtitle, explanation_detailed=excluded.explanation_detailed, involved_entities_json=excluded.involved_entities_json, documents_json=excluded.documents_json, updated_at=now()`,
        [
          payload.candidateId || result.rows[0].payload_json.candidateId,
          payload.title,
          `Pré-dossiê aprovado · ${payload.source || "fonte jornalística"}`,
          payload.title,
          "Caso aprovado editorialmente para investigação inicial; não representa condenação.",
          payload.confirmation || "Fonte jornalística aguardando confirmação documental complementar.",
          "Registro criado a partir de matéria revisada; vínculos e fatos devem ser ampliados com documentos oficiais.",
          JSON.stringify((payload.politicianLinks || []).map((politician: any) => ({
            id: String(politician.id),
            nome: politician.name,
            tipo: "pessoa",
            papel: politician.office || "Pessoa relacionada na matéria",
            statusJuridico: "citado",
            fontes: [payload.link],
          }))),
          JSON.stringify([
            { title: payload.title, linkOrigem: payload.link, source: payload.source, tipo: "matéria jornalística" },
            ...(payload.investigationLinks || []).map((link: string) => ({ title: "Documento ou investigação relacionado", linkOrigem: link, source: "revisão editorial", tipo: "fonte oficial" })),
          ]),
          ["Matéria aprovada na fila editorial."],
          ["Confirmar investigação, processo e documentos oficiais relacionados.", ...(payload.investigationLinks || []).map((link: string) => `Revisar documento indicado: ${link}`)],
        ],
      );
    }
    res.json({ item: payload });
  } catch (error) { next(error); }
};
