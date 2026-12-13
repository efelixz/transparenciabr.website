/**
 * Lista 5, item 18 — lógica pura de backup/restauração (sem Postgres).
 *
 * O backup é um pg_dump em formato custom (-Fc) + um manifesto JSON ao
 * lado com sha256, tamanho e metadados. A verificação de integridade é
 * esta: manifesto íntegro e coerente, arquivo presente, tamanho e sha256
 * batendo, e cabeçalho mágico "PGDMP" do formato custom — um dump
 * truncado/corrompido não passa. Restaurar sem passar por aqui é proibido
 * pelo script de restore.
 *
 * Testado por scripts/lib/backup-manifest.check.mjs (node puro, sem banco).
 * O teste real pg_dump -> pg_restore em staging é passo manual documentado
 * em docs/LISTA5_RODADA4.md: este ambiente não tem Postgres/Docker.
 */
import crypto from "node:crypto";

export const MANIFEST_VERSION = 1;
export const PGDMP_MAGIC = "PGDMP";

/** Nome de arquivo de backup com timestamp UTC ordenável. */
export function backupFileName(date = new Date()) {
  const stamp = date.toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
  return `transparenciabr-${stamp}.dump`;
}

export function sha256Hex(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function buildManifest({ fileName, sizeBytes, sha256, createdAt = new Date(), pgDumpVersion = null, database = null }) {
  return {
    version: MANIFEST_VERSION,
    fileName,
    format: "pg_dump-custom",
    sizeBytes,
    sha256,
    createdAt: createdAt.toISOString(),
    pgDumpVersion,
    // Só o nome do banco, nunca host/usuário/senha/URL de conexão.
    database,
  };
}

/**
 * Verifica manifesto + arquivo. `actual` = { sizeBytes, sha256, head }
 * onde head são os primeiros bytes do arquivo (Buffer ou string).
 * Retorna { ok, problems[] } — nunca lança por dado ruim.
 */
export function verifyBackup(manifest, actual) {
  const problems = [];
  if (!manifest || typeof manifest !== "object") {
    return { ok: false, problems: ["manifesto ausente ou inválido"] };
  }
  if (manifest.version !== MANIFEST_VERSION) problems.push(`versão de manifesto não suportada: ${manifest.version}`);
  if (manifest.format !== "pg_dump-custom") problems.push(`formato inesperado: ${manifest.format}`);
  if (!/^transparenciabr-\d{8}-\d{6}\.dump$/.test(manifest.fileName ?? "")) {
    problems.push(`nome de arquivo fora do padrão: ${manifest.fileName}`);
  }
  if (!Number.isInteger(manifest.sizeBytes) || manifest.sizeBytes <= 0) {
    problems.push("manifesto com tamanho inválido");
  }
  if (!/^[0-9a-f]{64}$/.test(manifest.sha256 ?? "")) problems.push("manifesto com sha256 inválido");
  if (Number.isNaN(Date.parse(manifest.createdAt ?? ""))) problems.push("manifesto sem createdAt válido");

  if (!actual) {
    problems.push("arquivo de backup não encontrado");
    return { ok: false, problems };
  }
  if (actual.sizeBytes !== manifest.sizeBytes) {
    problems.push(`tamanho diverge: manifesto ${manifest.sizeBytes} bytes, arquivo ${actual.sizeBytes} bytes`);
  }
  if (actual.sha256 !== manifest.sha256) {
    problems.push("sha256 diverge: arquivo corrompido ou trocado desde o backup");
  }
  const head = Buffer.isBuffer(actual.head) ? actual.head.toString("latin1") : String(actual.head ?? "");
  if (!head.startsWith(PGDMP_MAGIC)) {
    problems.push("cabeçalho PGDMP ausente: não é um pg_dump em formato custom (ou está truncado)");
  }
  return { ok: problems.length === 0, problems };
}

/**
 * Trava do restore: só restaura em staging, com confirmação explícita, e
 * nunca sobre um banco cujo nome pareça produção. Retorna problemas[];
 * vazio = pode prosseguir. A decisão é do operador, a trava é do script.
 */
export function restoreGuard({ target, confirm, databaseName, hostname = "", sameAsProduction = false }) {
  const problems = [];
  if (target !== "staging") {
    problems.push('RESTORE_TARGET deve ser exatamente "staging" (restore direto em produção é proibido por este script)');
  }
  if (confirm !== "restaurar-staging") {
    problems.push('confirme com RESTORE_CONFIRM="restaurar-staging"');
  }
  if (sameAsProduction) {
    problems.push("destino é o mesmo host/banco de DATABASE_URL/POSTGRES_URL — recusando");
  }
  if (!databaseName) {
    problems.push("banco de destino não identificado na URL de staging");
  } else if (/prod/i.test(databaseName) || /prod/i.test(hostname)) {
    problems.push(`destino "${databaseName}" parece produção — recusando`);
  } else if (
    !/stag|homolog|test|dev/i.test(databaseName)
    && !/stag|homolog|test|dev/i.test(hostname)
    && !["127.0.0.1", "localhost", "::1"].includes(hostname)
  ) {
    // O banco de produção chama-se "transbrasil" (sem "prod" no nome):
    // sem esta regra, apontar STAGING_DATABASE_URL para produção passava.
    // Destino remoto precisa se declarar staging/test/dev no nome ou host;
    // loopback é aceito para restore local de teste.
    problems.push(
      `destino remoto "${databaseName}" não se declara staging/test/dev no nome do banco nem no host — recusando`,
    );
  }
  return problems;
}

/** Quais backups antigos podar, mantendo os `keep` mais recentes. */
export function backupsToPrune(fileNames, keep = 7) {
  const backups = fileNames
    .filter((name) => /^transparenciabr-\d{8}-\d{6}\.dump$/.test(name))
    .sort();
  return backups.slice(0, Math.max(0, backups.length - Math.max(1, keep)));
}
