import fs from "node:fs";
import Database from "better-sqlite3";
import { applyScoringSchemaMigrations } from "./scoring/scoring-schema";
import { ensureRequiredFieldsColumns } from "./scoring/required-fields-materializer";

const DB_PATH = process.env.SQLITE_DB || "./transbrasil.sqlite";
const SCHEMA_SQL = fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

let initialized = false;

function ensurePoliticiansSearchIndex(db: Database) {
  const politiciansCount = (db.prepare("SELECT COUNT(*) as total FROM politicians").get() as {
    total: number;
  }).total;
  const ftsCount = (db.prepare("SELECT COUNT(*) as total FROM politicians_fts").get() as {
    total: number;
  }).total;

  if (politiciansCount === ftsCount) {
    return;
  }

  db.prepare("DELETE FROM politicians_fts").run();
  db.prepare(
    `
      INSERT INTO politicians_fts (rowid, slug, display_name, full_name, office_title, party_acronym, state)
      SELECT
        id,
        slug,
        display_name,
        COALESCE(full_name, display_name),
        office_title,
        COALESCE(party_acronym, ''),
        COALESCE(state, '')
      FROM politicians
    `,
  ).run();
}

export function openDb() {
  const db = new Database(DB_PATH, { timeout: 8000 });
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("busy_timeout = 12000");

  if (!initialized) {
    db.exec(SCHEMA_SQL);
    applyScoringSchemaMigrations(db);
    ensureRequiredFieldsColumns(db);
    ensurePoliticiansSearchIndex(db);
    initialized = true;
  }

  return db;
}
