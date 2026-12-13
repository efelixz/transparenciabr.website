/**
 * Teste da lógica de verificação de backup (item 18) — node puro, sem
 * Postgres/Docker:  node scripts/lib/backup-manifest.check.mjs
 * Simula um dump custom válido e as corrupções que a verificação precisa
 * pegar. NÃO prova pg_dump/pg_restore reais: isso é o passo de staging
 * documentado em docs/LISTA5_RODADA4.md.
 */
import assert from "node:assert/strict";
import {
  backupFileName,
  backupsToPrune,
  buildManifest,
  restoreGuard,
  sha256Hex,
  verifyBackup,
} from "./backup-manifest.mjs";

const fakeDump = Buffer.concat([
  Buffer.from("PGDMP", "latin1"),
  Buffer.from([1, 15, 0]),
  Buffer.alloc(1024, 7),
]);
const fileName = backupFileName(new Date("2026-12-13T12:34:56Z"));
assert.equal(fileName, "transparenciabr-20261213-123456.dump");

const manifest = buildManifest({
  fileName,
  sizeBytes: fakeDump.length,
  sha256: sha256Hex(fakeDump),
  createdAt: new Date("2026-12-13T12:34:56Z"),
  pgDumpVersion: "16.4",
  database: "transbrasil",
});
const actual = { sizeBytes: fakeDump.length, sha256: sha256Hex(fakeDump), head: fakeDump.subarray(0, 16) };

assert.deepEqual(verifyBackup(manifest, actual), { ok: true, problems: [] });

// Arquivo truncado: tamanho e hash divergem.
const truncated = fakeDump.subarray(0, 512);
const truncCheck = verifyBackup(manifest, {
  sizeBytes: truncated.length,
  sha256: sha256Hex(truncated),
  head: truncated.subarray(0, 16),
});
assert.equal(truncCheck.ok, false);
assert.ok(truncCheck.problems.some((p) => p.includes("tamanho diverge")));
assert.ok(truncCheck.problems.some((p) => p.includes("sha256 diverge")));

// Mesmo tamanho, conteúdo trocado: só o hash pega.
const swapped = Buffer.from(fakeDump);
swapped[100] = 99;
const swapCheck = verifyBackup(manifest, {
  sizeBytes: swapped.length,
  sha256: sha256Hex(swapped),
  head: swapped.subarray(0, 16),
});
assert.equal(swapCheck.ok, false);
assert.deepEqual(swapCheck.problems.length, 1);

// Dump em SQL texto (formato errado) não passa no cabeçalho.
const sqlDump = Buffer.from("-- PostgreSQL database dump\nCREATE TABLE x();\n");
const sqlManifest = buildManifest({
  fileName, sizeBytes: sqlDump.length, sha256: sha256Hex(sqlDump),
});
const sqlCheck = verifyBackup(sqlManifest, {
  sizeBytes: sqlDump.length, sha256: sha256Hex(sqlDump), head: sqlDump.subarray(0, 16),
});
assert.equal(sqlCheck.ok, false);
assert.ok(sqlCheck.problems.some((p) => p.includes("PGDMP")));

// Manifesto/arquivo ausentes.
assert.equal(verifyBackup(null, actual).ok, false);
assert.equal(verifyBackup(manifest, null).ok, false);
assert.equal(verifyBackup({ ...manifest, sha256: "xyz" }, actual).ok, false);

// Manifesto nunca carrega credencial: só nome do banco.
assert.ok(!JSON.stringify(manifest).includes("postgres://"));

// Trava de restore.
assert.deepEqual(
  restoreGuard({ target: "staging", confirm: "restaurar-staging", databaseName: "transbrasil_staging" }),
  [],
);
assert.ok(restoreGuard({ target: "production", confirm: "restaurar-staging", databaseName: "transbrasil" }).length > 0);
assert.ok(restoreGuard({ target: "staging", confirm: "", databaseName: "transbrasil_staging" }).length > 0);
assert.ok(restoreGuard({ target: "staging", confirm: "restaurar-staging", databaseName: "transbrasil_prod" }).length > 0);
assert.ok(restoreGuard({ target: "staging", confirm: "restaurar-staging", databaseName: "" }).length > 0);
// Banco de produção chama-se "transbrasil": remoto sem marca de staging recusa.
assert.ok(restoreGuard({ target: "staging", confirm: "restaurar-staging", databaseName: "transbrasil", hostname: "db.exemplo.com" }).length > 0);
// Loopback (restore local de teste) e host de staging são aceitos.
assert.deepEqual(
  restoreGuard({ target: "staging", confirm: "restaurar-staging", databaseName: "transbrasil", hostname: "127.0.0.1" }),
  [],
);
assert.deepEqual(
  restoreGuard({ target: "staging", confirm: "restaurar-staging", databaseName: "transbrasil", hostname: "staging.exemplo.com" }),
  [],
);
// Mesmo host/banco da produção configurada recusa mesmo com nome staging.
assert.ok(restoreGuard({ target: "staging", confirm: "restaurar-staging", databaseName: "transbrasil_staging", hostname: "db.exemplo.com", sameAsProduction: true }).length > 0);

// Retenção: mantém os mais recentes, ignora arquivo estranho.
const names = [
  "transparenciabr-20261201-030000.dump",
  "transparenciabr-20261202-030000.dump",
  "transparenciabr-20261203-030000.dump",
  "leiame.txt",
];
assert.deepEqual(backupsToPrune(names, 2), ["transparenciabr-20261201-030000.dump"]);
assert.deepEqual(backupsToPrune(names, 7), []);

console.log("[backup-check] OK: verificação de integridade, trava de restore e retenção aprovados (lógica; sem Postgres neste ambiente).");
