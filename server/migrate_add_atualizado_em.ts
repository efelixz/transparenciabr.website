function migrate() {
  console.error("[migrate_add_atualizado_em] script legado SQLite desativado em modo PostgreSQL-only.");
  process.exitCode = 1;
}

migrate();
