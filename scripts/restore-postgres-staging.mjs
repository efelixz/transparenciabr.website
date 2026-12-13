#!/usr/bin/env node
/**
 * Lista 5, item 18 — restauração TESTADA em staging (nunca produção).
 *
 * Uso:
 *   RESTORE_TARGET=staging RESTORE_CONFIRM=restaurar-staging \
 *   STAGING_DATABASE_URL=postgres://.../transbrasil_staging \
 *     node scripts/restore-postgres-staging.mjs backups/transparenciabr-AAAAMMDD-HHMMSS.dump
 *
 * Passos: 1) trava de staging; 2) verificação de integridade do manifesto
 * (sha256/tamanho/PGDMP) — dump corrompido nem tenta restaurar;
 * 3) pg_restore --clean --if-exists no banco de staging;
 * 4) checagem pós-restore: tabelas centrais existem e têm linhas
 * (contagens impressas; zero em politicians = restore suspeito).
 * Este ambiente não tem Postgres/Docker: o script está pronto e a lógica
 * de verificação/trava é testada em scripts/lib/backup-manifest.check.mjs;
 * a execução real é o passo de staging em docs/LISTA5_RODADA4.md.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { restoreGuard, sha256Hex, verifyBackup } from "./lib/backup-manifest.mjs";

const dumpPath = process.argv[2];
if (!dumpPath) {
  console.error("[restore] informe o arquivo .dump: node scripts/restore-postgres-staging.mjs <arquivo.dump>");
  process.exit(1);
}
const stagingUrl = process.env.STAGING_DATABASE_URL;
if (!stagingUrl) {
  console.error("[restore] STAGING_DATABASE_URL não definida; nada feito.");
  process.exit(1);
}
let databaseName = "";
let hostname = "";
let stagingIdentity = "";
try {
  const parsed = new URL(stagingUrl);
  databaseName = parsed.pathname.replace(/^\//, "");
  hostname = parsed.hostname;
  stagingIdentity = `${parsed.hostname}:${parsed.port || 5432}/${databaseName}`;
} catch { /* trava abaixo recusa */ }

// Se o destino for o mesmo host/banco configurado como produção neste
// ambiente, recusa mesmo com nome "staging" no banco.
let sameAsProduction = false;
for (const productionUrl of [process.env.DATABASE_URL, process.env.POSTGRES_URL]) {
  if (!productionUrl || !stagingIdentity) continue;
  try {
    const parsed = new URL(productionUrl);
    const identity = `${parsed.hostname}:${parsed.port || 5432}/${parsed.pathname.replace(/^\//, "")}`;
    if (identity === stagingIdentity) sameAsProduction = true;
  } catch { /* URL de produção inválida não libera o restore */ }
}

const guardProblems = restoreGuard({
  target: process.env.RESTORE_TARGET,
  confirm: process.env.RESTORE_CONFIRM,
  databaseName,
  hostname,
  sameAsProduction,
});
if (guardProblems.length > 0) {
  for (const problem of guardProblems) console.error(`[restore] recusado: ${problem}`);
  process.exit(1);
}

const manifestPath = `${dumpPath}.manifest.json`;
let manifest = null;
try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch { /* verificação acusa */ }
let actual = null;
if (fs.existsSync(dumpPath)) {
  const content = fs.readFileSync(dumpPath);
  actual = { sizeBytes: content.length, sha256: sha256Hex(content), head: content.subarray(0, 16) };
}
const check = verifyBackup(manifest, actual);
if (!check.ok) {
  for (const problem of check.problems) console.error(`[restore] integridade: ${problem}`);
  console.error("[restore] backup não verificado; restore NÃO executado.");
  process.exit(1);
}
console.log(`[restore] integridade OK: ${path.basename(dumpPath)} (${actual.sizeBytes} bytes)`);

const restore = spawnSync(
  "pg_restore",
  ["--clean", "--if-exists", "--no-owner", "--no-privileges", dumpPath],
  {
    env: { ...process.env, PGDATABASE: stagingUrl },
    stdio: ["ignore", "inherit", "pipe"],
  },
);
if (restore.error?.code === "ENOENT") {
  console.error("[restore] pg_restore não encontrado neste ambiente (instale postgresql-client). Nada restaurado.");
  process.exit(1);
}
if (restore.status !== 0) {
  console.error(`[restore] pg_restore falhou (exit ${restore.status}); staging pode estar parcial — não promova este banco.`);
  process.exit(1);
}

const probe = spawnSync(
  "psql",
  ["-t", "-A", "-c",
   "SELECT (SELECT count(*) FROM politicians), (SELECT count(*) FROM legislative_matters), (SELECT count(*) FROM sync_state)"],
  { encoding: "utf8", env: { ...process.env, PGDATABASE: stagingUrl } },
);
if (probe.status !== 0) {
  console.error("[restore] restore rodou, mas a checagem pós-restore falhou (tabelas centrais ausentes?). Não promova este banco.");
  process.exit(1);
}
const [politicians, matters, syncState] = probe.stdout.trim().split("|").map(Number);
console.log(`[restore] pós-restore: politicians=${politicians} legislative_matters=${matters} sync_state=${syncState}`);
if (!politicians) {
  console.error("[restore] politicians vazio após restore: backup suspeito, investigue antes de confiar nele.");
  process.exit(1);
}
console.log("[restore] OK: staging restaurado e verificado.");
