import "dotenv/config";
/**
 * Importa gastos públicos oficiais dos downloads abertos do Portal da Transparência.
 *
 * Uso:
 *   pnpm db:pg:import:gastos-publicos --dry-run [--cpgf=202501] [--viagens=2025] [--only=cpgf|viagens]
 *   pnpm db:pg:import:gastos-publicos [--cpgf=202501] [--viagens=2025] [--only=cpgf|viagens]
 *
 * --dry-run baixa (ou reusa cache em /tmp/gastos) e relata Lula/Janja/Presidência
 * SEM gravar nada e sem abrir conexão com o banco.
 * Sem --dry-run grava em politician_public_spending / politician_public_spending_gaps
 * (rode a migração antes: pnpm db:pg:migrate). Registros de pessoa só são gravados
 * quando o nome da fonte casa exatamente (normalizado) com um político da base;
 * agregados de órgão e lacunas de sigilo são gravados como estrutura/lacuna.
 * O zip de viagens é lido em streaming (entrada inflada linha a linha), sem extrair tudo.
 */
import fs from "node:fs";
import path from "node:path";
import { createInflateRaw } from "node:zlib";
import AdmZip from "adm-zip";
import { assertPublicHttpsUrl } from "../security/safeUrl";
import { closePgPool, getPgPool } from "./client";
import {
  aggregateCpgf,
  aggregateViagens,
  cpgfDownloadUrl,
  decodeLatin1,
  matchesPersonAliases,
  normalizePersonName,
  parseCpgfCsv,
  viagemNetCents,
  viagemRowFromRecord,
  viagensDownloadUrl,
  type SpendingSubjectEntry,
  type ViagemRow,
} from "./publicSpending";
import type { PublicSpendingGap } from "@shared/public-spending";

const CACHE_DIR = "/tmp/gastos";
const LULA_ALIASES = ["LUIZ INACIO LULA DA SILVA"];
// Identidade confirmada pelo nome completo. O SCDP registra viagens de uma
// "ROSANGELA DA SILVA" (ver candidata abaixo): nome comum, com homônima no
// mesmo arquivo (professora, MEC/UNIFAL), então NÃO atribuímos sem vínculo
// de identidade verificado — só relatamos como candidata.
const JANJA_ALIASES = ["ROSANGELA LULA DA SILVA", "JANJA LULA DA SILVA"];
const JANJA_CANDIDATE_NAME = "ROSANGELA DA SILVA";
const PRESIDENCIA_ORGAO_SUPERIOR = "20000";

interface Args {
  dryRun: boolean;
  cpgf: string;
  viagens: string;
  only: "cpgf" | "viagens" | null;
  forceDownload: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false, cpgf: "202501", viagens: "2025", only: null, forceDownload: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--force-download") args.forceDownload = true;
    else if (arg.startsWith("--cpgf=")) args.cpgf = arg.slice("--cpgf=".length);
    else if (arg.startsWith("--viagens=")) args.viagens = arg.slice("--viagens=".length);
    else if (arg === "--only=cpgf" || arg === "--only=viagens") args.only = arg.slice("--only=".length) as Args["only"];
    else throw new Error(`Argumento desconhecido: ${arg}`);
  }
  return args;
}

async function downloadToCache(url: string, fileName: string, force: boolean): Promise<string> {
  const target = path.join(CACHE_DIR, fileName);
  if (!force && fs.existsSync(target) && fs.statSync(target).size > 0) {
    console.log(`[gastos] reusando cache ${target} (${fs.statSync(target).size} bytes)`);
    return target;
  }
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  console.log(`[gastos] baixando ${url} -> ${target}`);
  // URL inicial e cada redirect validados como https público; timeout e
  // teto de disco durante o streaming (antes: fetch sem prazo nem limite).
  const MAX_DOWNLOAD_BYTES = 2 * 1024 ** 3;
  const signal = AbortSignal.timeout(10 * 60 * 1000);
  let currentUrl = url;
  let response: Response | null = null;
  for (let hop = 0; ; hop++) {
    const parsed = await assertPublicHttpsUrl(currentUrl);
    response = await fetch(parsed.toString(), { redirect: "manual", signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => undefined);
    if (!location || hop >= 3) throw new Error("Redirecionamento inválido ou excessivo no download de gastos.");
    currentUrl = new URL(location, parsed).toString();
  }
  if (!response.ok || !response.body) throw new Error(`Download falhou (${response.status}): ${url}`);
  const tmp = `${target}.part`;
  const out = fs.createWriteStream(tmp);
  try {
    let received = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      received += chunk.byteLength;
      if (received > MAX_DOWNLOAD_BYTES) throw new Error("Download de gastos acima do limite de 2 GB.");
      if (!out.write(chunk)) await new Promise<void>((resolve) => out.once("drain", resolve));
    }
    await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())));
  } catch (error) {
    out.destroy();
    fs.rmSync(tmp, { force: true });
    throw error;
  }
  fs.renameSync(tmp, target);
  return target;
}

/* ------- leitura em streaming de uma entrada do zip (sem extrair tudo) ------- */

interface ZipEntryLocation {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function locateZipEntries(zipPath: string): ZipEntryLocation[] {
  const fd = fs.openSync(zipPath, "r");
  try {
    const size = fs.fstatSync(fd).size;
    const tailSize = Math.min(size, 65_557);
    const tail = Buffer.alloc(tailSize);
    fs.readSync(fd, tail, 0, tailSize, size - tailSize);
    let eocd = -1;
    for (let i = tailSize - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error(`EOCD não encontrado em ${zipPath} (zip64 não suportado neste leitor).`);
    const total = tail.readUInt16LE(eocd + 10);
    const centralSize = tail.readUInt32LE(eocd + 12);
    const centralOffset = tail.readUInt32LE(eocd + 16);
    const central = Buffer.alloc(centralSize);
    fs.readSync(fd, central, 0, centralSize, centralOffset);
    const entries: ZipEntryLocation[] = [];
    let offset = 0;
    for (let n = 0; n < total; n++) {
      if (central.readUInt32LE(offset) !== 0x02014b50) throw new Error("Diretório central do zip inválido.");
      const method = central.readUInt16LE(offset + 10);
      const compressedSize = central.readUInt32LE(offset + 20);
      const nameLength = central.readUInt16LE(offset + 28);
      const extraLength = central.readUInt16LE(offset + 30);
      const commentLength = central.readUInt16LE(offset + 32);
      const localHeaderOffset = central.readUInt32LE(offset + 42);
      const name = central.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
      entries.push({ name, method, compressedSize, localHeaderOffset });
      offset += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  } finally {
    fs.closeSync(fd);
  }
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ";") {
      fields.push(field);
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  fields.push(field);
  return fields.map((f) => f.trim());
}

const quotesBalanced = (line: string) => (line.match(/"/g)?.length ?? 0) % 2 === 0;

/** Itera registros de um CSV latin-1 ";" dentro do zip, linha a linha. */
async function* streamZipCsvRecords(
  zipPath: string,
  entryNamePattern: RegExp,
): AsyncGenerator<Record<string, string>> {
  const entry = locateZipEntries(zipPath).find((e) => entryNamePattern.test(e.name));
  if (!entry) throw new Error(`Entrada ${entryNamePattern} não encontrada em ${zipPath}.`);
  const fd = fs.openSync(zipPath, "r");
  const localHeader = Buffer.alloc(30);
  fs.readSync(fd, localHeader, 0, 30, entry.localHeaderOffset);
  const nameLength = localHeader.readUInt16LE(26);
  const extraLength = localHeader.readUInt16LE(28);
  const dataStart = entry.localHeaderOffset + 30 + nameLength + extraLength;
  fs.closeSync(fd);

  const raw = fs.createReadStream(zipPath, { start: dataStart, end: dataStart + entry.compressedSize - 1 });
  const stream = entry.method === 8 ? raw.pipe(createInflateRaw()) : raw;
  const decoder = new TextDecoder("iso-8859-1");
  let buffer = "";
  let headers: string[] | null = null;
  let pendingLine = "";

  const toRecord = (line: string): Record<string, string> | null => {
    if (!line.trim()) return null;
    const values = splitCsvLine(line);
    if (!headers) {
      headers = values.map((h) => h.replace(/^﻿/, ""));
      return null;
    }
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = values[index] ?? "";
    });
    return record;
  };

  for await (const chunk of stream as AsyncIterable<Buffer>) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      pendingLine = pendingLine ? `${pendingLine}\n${line}` : line;
      if (quotesBalanced(pendingLine)) {
        const record = toRecord(pendingLine);
        pendingLine = "";
        if (record) yield record;
      }
      newline = buffer.indexOf("\n");
    }
  }
  buffer += decoder.decode();
  const last = pendingLine ? `${pendingLine}\n${buffer}` : buffer;
  const record = toRecord(last);
  if (record) yield record;
}

/* ------------------------------- CPGF ------------------------------- */

async function runCpgf(args: Args, collectedAt: string) {
  const period = `${args.cpgf.slice(0, 4)}-${args.cpgf.slice(4, 6)}`;
  const sourceUrl = cpgfDownloadUrl(args.cpgf);
  const zipPath = await downloadToCache(sourceUrl, `cpgf-${args.cpgf}.zip`, args.forceDownload);
  const zip = new AdmZip(zipPath);
  const entry = zip.getEntries().find((e) => e.entryName.toLowerCase().endsWith(".csv"));
  if (!entry || entry.header.size > 500 * 1024 * 1024) throw new Error(`CSV ausente ou acima do limite no zip CPGF ${args.cpgf}.`);
  const rows = parseCpgfCsv(decodeLatin1(entry.getData()));
  const aggregation = aggregateCpgf(rows, { period, sourceUrl, collectedAt });

  const presidenciaRows = rows.filter((r) => r.orgaoSuperiorCodigo === PRESIDENCIA_ORGAO_SUPERIOR);
  const presidenciaTotal = presidenciaRows.reduce((sum, r) => sum + (r.valorCents ?? 0), 0);
  const presidenciaGap = aggregation.gaps.find((g) => g.subjectName.includes("Presidência"))?.gap;
  const holderRows = (aliases: string[]) =>
    rows.filter((r) => !r.sealed && matchesPersonAliases(r.portadorNome, aliases));
  const report = {
    fonte: sourceUrl,
    periodo: period,
    linhasTotais: aggregation.totalRows,
    linhasSigilosas: aggregation.sealedRows,
    presidencia: {
      linhas: presidenciaRows.length,
      totalCents: presidenciaTotal,
      sigiloLinhas: presidenciaGap?.sealedRecordCount ?? 0,
      sigiloCents: presidenciaGap?.sealedAmountCents ?? 0,
    },
    lulaPortadorLinhas: holderRows(LULA_ALIASES).length,
    janjaPortadorLinhas: holderRows(JANJA_ALIASES).length,
  };
  console.log("[gastos][cpgf]", JSON.stringify(report, null, 2));
  return { entries: [...aggregation.byHolder, ...aggregation.byOrganization], gaps: aggregation.gaps, report };
}

/* ------------------------------ Viagens ------------------------------ */

async function runViagens(args: Args, collectedAt: string, politicianNames: Set<string> | null) {
  const sourceUrl = viagensDownloadUrl(args.viagens);
  const zipPath = await downloadToCache(sourceUrl, `viagens-${args.viagens}.zip`, args.forceDownload);

  // Streaming: só retemos linhas de interesse (Lula/Janja/Presidência no dry-run;
  // políticos da base + agregados por órgão na importação, em lotes).
  const interesting: ViagemRow[] = [];
  const candidateRows: ViagemRow[] = [];
  const orgEntries = new Map<string, SpendingSubjectEntry>();
  let batch: ViagemRow[] = [];
  let totalRows = 0;
  let presidenciaRows = 0;
  let presidenciaCents = 0;

  const flushBatch = () => {
    if (batch.length === 0) return;
    const { byOrganization } = aggregateViagens(batch, { period: args.viagens, sourceUrl, collectedAt });
    for (const entry of byOrganization) {
      const existing = orgEntries.get(entry.subjectName);
      if (!existing) orgEntries.set(entry.subjectName, entry);
      else {
        existing.record.amountCents += entry.record.amountCents;
        existing.record.recordCount += entry.record.recordCount;
      }
    }
    batch = [];
  };

  for await (const record of streamZipCsvRecords(zipPath, /_Viagem\.csv$/i)) {
    const row = viagemRowFromRecord(record);
    totalRows++;
    const isLula = matchesPersonAliases(row.viajanteNome, LULA_ALIASES);
    const isJanja = matchesPersonAliases(row.viajanteNome, JANJA_ALIASES);
    if (row.orgaoSuperiorCodigo === PRESIDENCIA_ORGAO_SUPERIOR) {
      presidenciaRows++;
      presidenciaCents += viagemNetCents(row);
    }
    if (isLula || isJanja) interesting.push(row);
    if (normalizePersonName(row.viajanteNome) === JANJA_CANDIDATE_NAME) candidateRows.push(row);
    else if (politicianNames?.has(normalizePersonName(row.viajanteNome))) interesting.push(row);
    batch.push(row);
    if (batch.length >= 20_000) flushBatch();
  }
  flushBatch();

  const summarize = (aliases: string[]) => {
    const rows = interesting.filter((r) => matchesPersonAliases(r.viajanteNome, aliases));
    return {
      registros: rows.length,
      diariasCents: rows.reduce((s, r) => s + r.diariasCents, 0),
      passagensCents: rows.reduce((s, r) => s + r.passagensCents, 0),
      outrosGastosCents: rows.reduce((s, r) => s + r.outrosGastosCents, 0),
      devolucaoCents: rows.reduce((s, r) => s + r.devolucaoCents, 0),
      liquidoCents: rows.reduce((s, r) => s + viagemNetCents(r), 0),
    };
  };
  const report = {
    fonte: sourceUrl,
    ano: args.viagens,
    linhasTotais: totalRows,
    presidenciaOrgaoSuperior: { linhas: presidenciaRows, liquidoCents: presidenciaCents },
    lula: summarize(LULA_ALIASES),
    janja: summarize(JANJA_ALIASES),
    janjaCandidataRosangelaDaSilva: {
      nota: "Nome sem o sobrenome Lula no SCDP; há homônima no arquivo. Não atribuído sem vínculo de identidade verificado.",
      registros: candidateRows.length,
      porOrgaoSuperior: Object.fromEntries(
        [...new Set(candidateRows.map((r) => r.orgaoSuperiorNome))].map((orgao) => [
          orgao,
          candidateRows.filter((r) => r.orgaoSuperiorNome === orgao).length,
        ]),
      ),
      liquidoCents: candidateRows.reduce((sum, r) => sum + viagemNetCents(r), 0),
    },
  };
  console.log("[gastos][viagens]", JSON.stringify(report, null, 2));

  const { byTraveler } = aggregateViagens(interesting, { period: args.viagens, sourceUrl, collectedAt });
  return { entries: [...byTraveler, ...orgEntries.values()], gaps: [] as { subjectName: string; gap: PublicSpendingGap }[], report };
}

/* ------------------------------ gravação ------------------------------ */

async function persist(entries: SpendingSubjectEntry[], gaps: { subjectName: string; gap: PublicSpendingGap }[]) {
  const pool = getPgPool();
  const politicians = await pool.query<{ id: string; display_name: string | null; full_name: string | null }>(
    "SELECT id, display_name, full_name FROM politicians",
  );
  const byName = new Map<string, string>();
  for (const p of politicians.rows) {
    for (const name of [p.full_name, p.display_name]) {
      if (name) byName.set(normalizePersonName(name), p.id);
    }
  }

  let inserted = 0;
  let skippedUnmatched = 0;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const entry of entries) {
      const politicianId =
        entry.subjectType === "person" ? byName.get(normalizePersonName(entry.subjectName)) : null;
      if (entry.subjectType === "person" && !politicianId) {
        skippedUnmatched++;
        continue;
      }
      const r = entry.record;
      await client.query(
        `INSERT INTO politician_public_spending
           (politician_id, subject_type, subject_name, category, is_structure, amount_cents, period,
            payer_organization, description, source_name, source_url, limitation, record_count, collected_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (subject_type, subject_name, category, period, payer_organization, source_url)
         DO UPDATE SET politician_id = EXCLUDED.politician_id, is_structure = EXCLUDED.is_structure,
           amount_cents = EXCLUDED.amount_cents, description = EXCLUDED.description,
           source_name = EXCLUDED.source_name, limitation = EXCLUDED.limitation,
           record_count = EXCLUDED.record_count, collected_at = EXCLUDED.collected_at`,
        [
          politicianId, entry.subjectType, entry.subjectName, r.category, r.isStructure, r.amountCents,
          r.period, r.payerOrganization, r.description, r.sourceName, r.sourceUrl, r.limitation,
          r.recordCount, r.collectedAt,
        ],
      );
      inserted++;
    }
    for (const { subjectName, gap } of gaps) {
      await client.query(
        `INSERT INTO politician_public_spending_gaps
           (politician_id, subject_name, category, reason, description, source_name, source_url,
            sealed_amount_cents, sealed_record_count, period, collected_at)
         VALUES (NULL,$1,$2,$3,$4,$5,$6,$7,$8,$9,now())
         ON CONFLICT (subject_name, category, reason, period, source_url)
         DO UPDATE SET description = EXCLUDED.description,
           sealed_amount_cents = EXCLUDED.sealed_amount_cents,
           sealed_record_count = EXCLUDED.sealed_record_count, collected_at = now()`,
        [
          subjectName,
          gap.category, gap.reason, gap.description, gap.sourceName, gap.sourceUrl,
          gap.sealedAmountCents, gap.sealedRecordCount, gap.period,
        ],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  console.log(
    `[gastos] gravados/atualizados: ${inserted} registros, ${gaps.length} lacunas; ` +
      `pessoas sem correspondência exata na base (não gravadas): ${skippedUnmatched}`,
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const collectedAt = new Date().toISOString();
  const entries: SpendingSubjectEntry[] = [];
  const gaps: { subjectName: string; gap: PublicSpendingGap }[] = [];

  let politicianNames: Set<string> | null = null;
  if (!args.dryRun) {
    const pool = getPgPool();
    const result = await pool.query<{ display_name: string | null; full_name: string | null }>(
      "SELECT display_name, full_name FROM politicians",
    );
    politicianNames = new Set(
      result.rows.flatMap((r) => [r.full_name, r.display_name]).filter(Boolean).map((n) => normalizePersonName(n!)),
    );
  }

  if (args.only !== "viagens") {
    const cpgf = await runCpgf(args, collectedAt);
    entries.push(...cpgf.entries);
    gaps.push(...cpgf.gaps);
  }
  if (args.only !== "cpgf") {
    const viagens = await runViagens(args, collectedAt, politicianNames);
    entries.push(...viagens.entries);
    gaps.push(...viagens.gaps);
  }

  if (args.dryRun) {
    console.log("[gastos] dry-run: nada foi gravado e nenhuma conexão com o banco foi aberta.");
    return;
  }
  await persist(entries, gaps);
}

main()
  .catch((error) => {
    console.error("[gastos] erro:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePgPool().catch(() => undefined);
  });
