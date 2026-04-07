import { Request, Response, Router } from "express";
import { getPgPool } from "../postgres/client";

const router = Router();

// Mock: Registro de Usuário Simples
router.post("/register", async (req: Request, res: Response) => {
  const { email, password, full_name, cpf, birth_date, city, state } = req.body;
  if (!email || !password || !full_name) {
    return res.status(400).json({ error: "Email, password and full_name are required" });
  }

  const pool = getPgPool();
  try {
    const query = `
      INSERT INTO users (email, password_hash, full_name, cpf, birth_date, city, state)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, email, full_name
    `;
    // Em produção: hash bcrypt na senha
    const { rows } = await pool.query(query, [email, password, full_name, cpf, birth_date, city, state]);
    const user = rows[0];
    
    return res.status(201).json({ 
      user,
      token: "mock-jwt-token-for-" + user.id
    });
  } catch (err: any) {
    if (err.code === "23505") { // unique constraint violation
      return res.status(409).json({ error: "Email or CPF already registered" });
    }
    console.error("[auth] registration error", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

// Mock: Login de Usuário Simples
router.post("/login", async (req: Request, res: Response) => {
  const { email, password } = req.body;
  
  const pool = getPgPool();
  try {
    const query = `
      SELECT id, email, full_name, avatar_url, role FROM users 
      WHERE email = $1 AND password_hash = $2
    `;
    const { rows } = await pool.query(query, [email, password]);
    
    // Fallback de Admin para testes em desenvolvimento
    if (rows.length === 0 && email === "admin@transbrasil.org" && password === "admin123") {
       return res.json({
         user: { id: "admin-id", email: "admin@transbrasil.org", full_name: "Admin Master", role: "admin" },
         token: "mock-admin-token"
       });
    }

    if (rows.length === 0) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    
    return res.json({
      user: rows[0],
      token: "mock-jwt-token-for-" + rows[0].id
    });
  } catch (err: any) {
    console.error("[auth] login error", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

export const authRoutes = router;
