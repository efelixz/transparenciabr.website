#!/usr/bin/env node
/**
 * Lista 5, item 18 — backup do Postgres com manifesto de integridade.
 *
 * Uso (no host/staging onde há pg_dump; nunca imprime a URL de conexão):
 *   DATABASE_URL=postgres://... BACKUP_DIR=/var/backups/transparenciabr \
 *     node scripts/backup-postgres.mjs
 *
 * Gera <BACKUP_DIR>/transparenciabr-AAAAMMDD-HHMMSS.dump (pg_dump -Fc)
 * + .manifest.json (sha256/tamanho) e poda os antigos além de
 * BACKUP_KEEP (padrão 7). Verificação: scripts/lib/backup-manifest.mjs.
 * Restore testado: scripts/restore-postgres-staging.mjs.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { backupFileName, backupsToPrune, buildManifest, sha256Hex, verifyBackup } from "./lib/backup-manifest.mjs";

const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!databaseUrl) {
  console.error("[backup] DATABASE_URL/POSTGRES_URL não definida; nada feito.");
  process.exit(1);
}
const backupDir = process.env.BACKUP_DIR || path.join(process.cwd(), "backups");
const keep = Number(process.env.BACKUP_KEEP || 7);
if (!Number.isInteger(keep) || keep < 1) {
  console.error("[backup] BACKUP_KEEP deve ser um inteiro >= 1; nada feito.");
  process.exit(1);
}
fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
// Diretório já existente pode estar com permissão frouxa: aperta sempre.
fs.chmodSync(backupDir, 0o700);

const fileName = backupFileName();
const dumpPath = path.join(backupDir, fileName);
const manifestPath = `${dumpPath}.manifest.json`;
// Pré-cria o dump 0600 para ele nunca existir com a permissão do umask
// entre o pg_dump e o chmod posterior.
fs.closeSync(fs.openSync(dumpPath, "wx", 0o600));

// pg_dump recebe a URL por ambiente (PGDATABASE aceita connstring) para
// ela não aparecer em `ps`/log de processo.
const dump = spawnSync("pg_dump", ["-Fc", "--no-owner", "--no-privileges", "-f", dumpPath], {
  env: { ...process.env, PGDATABASE: databaseUrl },
  stdio: ["ignore", "inherit", "pipe"],
});
if (dump.error?.code === "ENOENT") {
  console.error("[backup] pg_dump não encontrado neste ambiente (instale postgresql-client). Nada foi gerado.");
  fs.rmSync(dumpPath, { force: true });
  process.exit(1);
}
if (dump.status !== 0) {
  // stderr do pg_dump pode conter host; registramos só o código de saída.
  console.error(`[backup] pg_dump falhou (exit ${dump.status}); backup NÃO gerado.`);
  fs.rmSync(dumpPath, { force: true });
  process.exit(1);
}
fs.chmodSync(dumpPath, 0o600);

const content = fs.readFileSync(dumpPath);
let database = null;
try { database = new URL(databaseUrl).pathname.replace(/^\//, "") || null; } catch { /* nome é opcional */ }
const version = spawnSync("pg_dump", ["--version"], { encoding: "utf8" });
const manifest = buildManifest({
  fileName,
  sizeBytes: content.length,
  sha256: sha256Hex(content),
  pgDumpVersion: version.stdout?.trim().replace(/^pg_dump \(PostgreSQL\) /, "") || null,
  database,
});
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
fs.chmodSync(manifestPath, 0o600);

// Auto-verificação imediata: backup que não verifica não conta como backup.
const check = verifyBackup(manifest, {
  sizeBytes: content.length,
  sha256: sha256Hex(content),
  head: content.subarray(0, 16),
});
if (!check.ok) {
  console.error(`[backup] verificação pós-dump falhou: ${check.problems.join("; ")}`);
  process.exit(1);
}
console.log(`[backup] OK: ${fileName} (${content.length} bytes, sha256 ${manifest.sha256.slice(0, 12)}…)`);

for (const old of backupsToPrune(fs.readdirSync(backupDir), keep)) {
  fs.rmSync(path.join(backupDir, old), { force: true });
  fs.rmSync(path.join(backupDir, `${old}.manifest.json`), { force: true });
  console.log(`[backup] podado por retenção (manter ${keep}): ${old}`);
}
