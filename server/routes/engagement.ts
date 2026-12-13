import { Request, Response, Router } from "express";
import { requireUser, sessionUser } from "../security/auth";
import { getPgPool } from "../postgres/client";
import { z } from "zod";

declare global {
  namespace Express {
    interface Request {
      user?: any;
    }
  }
}

const router = Router();
const reactionSchema = z.object({
  targetType: z.enum(["politician", "vote", "scandal", "comment"]),
  targetId: z.string().trim().min(1).max(200),
  type: z.enum(["like", "dislike"]),
}).strict();
const targetSchema = reactionSchema.pick({ targetType: true, targetId: true });
const commentSchema = z.object({
  targetType: z.enum(["politician", "vote", "scandal"]),
  targetId: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(5000),
}).strict();

// --- Reações (Like / Dislike) ---
router.post("/reaction", requireUser, async (req: Request, res: Response) => {
  const parsed = reactionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Reação inválida." });
  const { targetType, targetId, type } = parsed.data;

  const userId = req.user.id;
  const pool = getPgPool();

  try {
    // Insere ou atualiza o voto do usuario
    const query = `
      INSERT INTO reactions (user_id, target_type, target_id, type)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, target_type, target_id)
      DO UPDATE SET type = EXCLUDED.type, created_at = now()
      RETURNING id, type
    `;
    const { rows } = await pool.query(query, [userId, targetType, targetId, type]);
    return res.json({ reaction: rows[0] });
  } catch (err: any) {
    console.error("[engagement] error setting reaction", { name: err?.name, code: err?.code });
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/reaction", requireUser, async (req: Request, res: Response) => {
  const parsed = targetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Alvo inválido." });
  const { targetType, targetId } = parsed.data;
  const userId = req.user.id;
  const pool = getPgPool();

  try {
    await pool.query(
      `DELETE FROM reactions WHERE user_id = $1 AND target_type = $2 AND target_id = $3`,
      [userId, targetType, targetId]
    );
    return res.json({ success: true });
  } catch (err: any) {
    console.error("[engagement] error deleting reaction", { name: err?.name, code: err?.code });
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/reactions/:targetType/:targetId", async (req: Request, res: Response) => {
  const { targetType, targetId } = req.params;
  const pool = getPgPool();

  // Verifica quem o usuario eh (opcionalmente) pra retornar o type que ele votou
  let userVote = null;
  const authenticatedUser = await sessionUser(req);
  if (authenticatedUser) {
    const userRes = await pool.query(
      `SELECT type FROM reactions WHERE user_id = $1 AND target_type = $2 AND target_id = $3`,
      [authenticatedUser.id, targetType, targetId]);
    userVote = userRes.rows[0]?.type ?? null;
  }

  try {
    const query = `
      SELECT type, COUNT(*) as count 
      FROM reactions 
      WHERE target_type = $1 AND target_id = $2
      GROUP BY type
    `;
    const { rows } = await pool.query(query, [targetType, targetId]);
    
    let likes = 0;
    let dislikes = 0;
    for (const r of rows) {
      if (r.type === 'like') likes = parseInt(r.count, 10);
      if (r.type === 'dislike') dislikes = parseInt(r.count, 10);
    }

    return res.json({ likes, dislikes, userVote });
  } catch (err: any) {
    console.error("[engagement] error getting reactions", { name: err?.name, code: err?.code });
    return res.status(500).json({ error: "Internal server error" });
  }
});

// --- Comentários ---
router.post("/comment", requireUser, async (req: Request, res: Response) => {
  const parsed = commentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Comentário inválido." });
  const { targetType, targetId, content } = parsed.data;

  const userId = req.user.id;
  const pool = getPgPool();
  try {
    const query = `
      INSERT INTO comments (user_id, target_type, target_id, content)
      VALUES ($1, $2, $3, $4)
      RETURNING id, content, created_at, updated_at
    `;
    const { rows } = await pool.query(query, [userId, targetType, targetId, content]);
    
    // Buscar infos do profile
    const userRes = await pool.query(`SELECT full_name, avatar_url FROM users WHERE id = $1`, [userId]);
    const user = userRes.rows[0];

    return res.status(201).json({
      comment: {
        ...rows[0],
        user: { name: user.full_name, avatar: user.avatar_url }
      }
    });
  } catch (err: any) {
    console.error("[engagement] error creating comment", { name: err?.name, code: err?.code });
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/comments/:targetType/:targetId", async (req: Request, res: Response) => {
  const { targetType, targetId } = req.params;
  const pool = getPgPool();

  try {
    const query = `
      SELECT 
        c.id, c.content, c.created_at, c.updated_at,
        u.id as user_id, u.full_name, u.avatar_url,
        (SELECT COUNT(*) FROM reactions r WHERE r.target_type = 'comment' AND r.target_id = c.id::text AND r.type = 'like') as likes,
        (SELECT COUNT(*) FROM reactions r WHERE r.target_type = 'comment' AND r.target_id = c.id::text AND r.type = 'dislike') as dislikes
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.target_type = $1 AND c.target_id = $2
      ORDER BY c.created_at DESC LIMIT 100
    `;
    const { rows } = await pool.query(query, [targetType, targetId]);
    
    const comments = rows.map(r => ({
      id: r.id,
      content: r.content,
      created_at: r.created_at,
      likes: parseInt(r.likes, 10),
      dislikes: parseInt(r.dislikes, 10),
      user: {
        id: r.user_id,
        name: r.full_name,
        avatar: r.avatar_url
      }
    }));

    return res.json({ comments });
  } catch (err: any) {
    console.error("[engagement] error getting comments", { name: err?.name, code: err?.code });
    return res.status(500).json({ error: "Internal server error" });
  }
});

export const engagementRoutes = router;
