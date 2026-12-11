import { spawnSync } from "node:child_process";
import path from "node:path";

if (process.env.RUN_MIGRATIONS_ON_START === "true") {
  console.log("[entrypoint] executando migrações PostgreSQL antes de subir o servidor...");
  const migrateScript = path.join(process.cwd(), "dist", "server", "migrate.mjs");
  const result = spawnSync(process.execPath, [migrateScript], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    console.error(`[entrypoint] migração falhou com código ${result.status ?? 1}. Abortando inicialização.`);
    process.exit(result.status ?? 1);
  }
}

await import("../dist/server/node-build.mjs");
