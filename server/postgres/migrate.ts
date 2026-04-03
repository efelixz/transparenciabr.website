import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { getPgPool, closePgPool } from "./client";

async function run() {
  const filePath = path.join(process.cwd(), "server", "postgres", "schema.sql");
  const sql = fs.readFileSync(filePath, "utf8");

  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    console.log("[postgres] schema aplicado com sucesso");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("[postgres] falha ao aplicar schema:", error);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePgPool();
  }
}

void run();
