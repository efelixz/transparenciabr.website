async function seed() {
  console.error("[seed] script legado SQLite desativado em modo PostgreSQL-only.");
  process.exitCode = 1;
}

seed();
