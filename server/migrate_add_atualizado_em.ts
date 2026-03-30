import { openDb } from "./db";

function migrate() {
  const db = openDb();
  db.exec(`ALTER TABLE indicadores_economicos ADD COLUMN atualizado_em TEXT`);
  db.close();
  console.log("Coluna atualizado_em adicionada com sucesso.");
}

migrate();
