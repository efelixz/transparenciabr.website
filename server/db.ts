import fs from "node:fs";
import Database from "better-sqlite3";

const DB_PATH = process.env.SQLITE_DB || "./transbrasil.sqlite";
const SCHEMA_SQL = fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

let initialized = false;

export function openDb() {
  const db = new Database(DB_PATH, { timeout: 8000 });

  if (!initialized) {
    db.exec(SCHEMA_SQL);
    initialized = true;
  }

  return db;
}
