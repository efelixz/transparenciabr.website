import "dotenv/config";

async function run() {
  console.error(
    "[bootstrap] bootstrapFromSqlite desativado: projeto em modo PostgreSQL-only.",
  );
  process.exitCode = 1;
}

void run();
