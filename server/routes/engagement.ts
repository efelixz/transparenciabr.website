import { Request, Response, Router } from "express";
import { getPgPool } from "../postgres/client";

declare global {
  namespace Express {
    interface Request {
      user?: any;
    }
  }
}

const router = Router();

// Middleware de mockup de auth (espera header Authorization: Bearer <user_id>)
const requireMockUser = (req: Request, res: Response, next: Function) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer mock-jwt-token-for-")) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const userId = parseInt(authHeader.replace("Bearer mock-jwt-token-for-", ""), 10);
  if (isNaN(userId)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.user = { id: userId };
  next();
};

// --- Reações (Like / Dislike) ---
router.post("/reaction", requireMockUser, async (req: Request, res: Response) => {
  const { targetType, targetId, type } = req.body;
  if (!targetType || !targetId || !type) {
    return res.status(400).json({ error: "targetType, targetId, and type are required" });
  }
  if (type !== "like" && type !== "dislike") {
    return res.status(400).json({ error: "type must be like or dislike" });
  }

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
    console.error("[engagement] error setting reaction", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/reaction", requireMockUser, async (req: Request, res: Response) => {
  const { targetType, targetId } = req.body;
  const userId = req.user.id;
  const pool = getPgPool();

  try {
    await pool.query(
      `DELETE FROM reactions WHERE user_id = $1 AND target_type = $2 AND target_id = $3`,
      [userId, targetType, targetId]
    );
    return res.json({ success: true });
  } catch (err: any) {
    console.error("[engagement] error deleting reaction", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/reactions/:targetType/:targetId", async (req: Request, res: Response) => {
  const { targetType, targetId } = req.params;
  const pool = getPgPool();

  // Verifica quem o usuario eh (opcionalmente) pra retornar o type que ele votou
  let userVote = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer mock-jwt-token-for-")) {
    const userId = parseInt(authHeader.replace("Bearer mock-jwt-token-for-", ""), 10);
    if (!isNaN(userId)) {
      const userRes = await pool.query(
        `SELECT type FROM reactions WHERE user_id = $1 AND target_type = $2 AND target_id = $3`,
        [userId, targetType, targetId]
      );
      if (userRes.rows.length > 0) userVote = userRes.rows[0].type;
    }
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
    console.error("[engagement] error getting reactions", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

// --- Comentários ---
router.post("/comment", requireMockUser, async (req: Request, res: Response) => {
  const { targetType, targetId, content } = req.body;
  if (!targetType || !targetId || !content) {
    return res.status(400).json({ error: "Missing parameters" });
  }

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
    console.error("[engagement] error creating comment", err);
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
      ORDER BY c.created_at DESC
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
    console.error("[engagement] error getting comments", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

export const engagementRoutes = router;
