import "dotenv/config";
import { pathToFileURL } from "node:url";
import { openRemoteZip } from "./remoteZip";
import {
  assertElectionYear,
  assertKnownFlags,
  flagNumber,
  flagString,
  parseBackfillCliArgs,
  tseYearSources,
  writeJsonReport,
} from "./backfillPlan";
import { closePgPool, getPgPool } from "./client";
import { buildAvatarPhotoUrl } from "./avatarPhoto";
import { fetchPhotoMapByCandidateList } from "./tseCandidatePhotos";
import { mapTseBioRow, tseBioDetailFragment } from "./tseBio";
import { bumpCacheNamespaceVersion, closeRedisClient } from "../cache/redis";

type ImportRow = {
  slug: string;
  source: string;
  externalId: string;
  electionCode: string;
  sgUe: string;
  cargoCode: string;
  sourceHouse: string;
  displayName: string;
  fullName: string;
  officeTitle: string;
  partyAcronym: string | null;
  partyName: string | null;
  state: string | null;
  region: string | null;
  currentStatus: string;
  sourceUrl: string;
  photoUrl: string;
  email: string | null;
  detailJson: Record<string, unknown>;
};

const electionYearArg = Number(process.argv[2] || "2024");
const electionYear = Number.isFinite(electionYearArg) ? electionYearArg : 2024;
const TSE_ZIP_URL = `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_${electionYear}.zip`;

const REGION_BY_STATE: Record<string, string> = {
  AC: "Norte",
  AL: "Nordeste",
  AP: "Norte",
  AM: "Norte",
  BA: "Nordeste",
  CE: "Nordeste",
  DF: "Centro-Oeste",
  ES: "Sudeste",
  GO: "Centro-Oeste",
  MA: "Nordeste",
  MT: "Centro-Oeste",
  MS: "Centro-Oeste",
  MG: "Sudeste",
  PA: "Norte",
  PB: "Nordeste",
  PR: "Sul",
  PE: "Nordeste",
  PI: "Nordeste",
  RJ: "Sudeste",
  RN: "Nordeste",
  RS: "Sul",
  RO: "Norte",
  RR: "Norte",
  SC: "Sul",
  SP: "Sudeste",
  SE: "Nordeste",
  TO: "Norte",
};

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function normalizeText(value: string | undefined | null) {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
}

function normalizeNullable(value: string | undefined | null) {
  const v = (value || "").trim();
  if (!v || v === "#NULO" || v === "-1" || v === "-4" || v === "NÃO DIVULGÁVEL") {
    return null;
  }
  return v;
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ";" && !inQuotes) {
      fields.push(current);
      current = "";
      continue;
    }

    current += ch;
  }

  fields.push(current);
  return fields;
}

function isElectedStatus(status: string) {
  const normalized = normalizeText(status);
  return normalized.startsWith("ELEITO");
}

export function mapCsvRowToImportRow(columns: string[], index: Record<string, number>, year: number = electionYear): ImportRow | null {
  const status = columns[index.DS_SIT_TOT_TURNO] || "";
  if (!isElectedStatus(status)) {
    return null;
  }

  const sqCandidato = normalizeNullable(columns[index.SQ_CANDIDATO]);
  const dsCargo = normalizeNullable(columns[index.DS_CARGO]);
  const nmCandidato = normalizeNullable(columns[index.NM_CANDIDATO]);
  const nmUrna = normalizeNullable(columns[index.NM_URNA_CANDIDATO]);
  const sgUf = normalizeNullable(columns[index.SG_UF]);
  const sgPartido = normalizeNullable(columns[index.SG_PARTIDO]);
  const nmPartido = normalizeNullable(columns[index.NM_PARTIDO]);
  const cdCargo = normalizeNullable(columns[index.CD_CARGO]);
  const cdEleicao = normalizeNullable(columns[index.CD_ELEICAO]);
  const sgUe = normalizeNullable(columns[index.SG_UE]);
  const nmUe = normalizeNullable(columns[index.NM_UE]);

  if (!sqCandidato || !dsCargo || !nmCandidato || !cdCargo || !cdEleicao || !sgUe) {
    return null;
  }

  const bio = mapTseBioRow(columns, index);
  const displayName = nmUrna || nmCandidato;
  const state = sgUf && sgUf.length === 2 ? sgUf : null;
  const region = state ? REGION_BY_STATE[state] || null : null;
  const officeSlug = slugify(dsCargo);
  const slug = `tse-${year}-${sqCandidato}-${officeSlug || "cargo"}`;
  const sourceUrl = `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_${year}.zip#${cdEleicao || "0"}-${sgUe || "00000"}-${sqCandidato}`;

  return {
    slug,
    source: `tse_consulta_cand_${year}`,
    externalId: sqCandidato,
    electionCode: cdEleicao,
    sgUe,
    cargoCode: cdCargo,
    sourceHouse: "tse",
    displayName,
    fullName: nmCandidato,
    officeTitle: dsCargo,
    partyAcronym: sgPartido,
    partyName: nmPartido,
    state,
    region,
    currentStatus: "eleito",
    sourceUrl,
    photoUrl: buildAvatarPhotoUrl(displayName),
    email: bio.email,
    detailJson: tseBioDetailFragment(bio, year, sourceUrl),
  };
}

async function enrichWithOfficialPhotos(rows: ImportRow[], year: number) {
  if (rows.length === 0) return;

  const grouped = new Map<string, ImportRow[]>();

  for (const row of rows) {
    const key = `${row.sgUe}|${row.electionCode}|${row.cargoCode}`;
    const bucket = grouped.get(key) || [];
    bucket.push(row);
    grouped.set(key, bucket);
  }

  for (const [key, groupRows] of grouped.entries()) {
    const [sgUe, electionCode, cargoCode] = key.split("|");

    try {
      const photoMap = await fetchPhotoMapByCandidateList({
        year,
        sgUe,
        electionCode,
        cargoCode,
      });

      for (const row of groupRows) {
        const officialPhoto = photoMap.get(row.externalId);
        if (officialPhoto) {
          row.photoUrl = officialPhoto;
        }
      }
    } catch {
      // Keep avatar fallback when candidatura API is unavailable for this group.
    }
  }
}

async function upsertBatch(rows: ImportRow[]) {
  if (rows.length === 0) return;

  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const chunkSize = 500;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const values: unknown[] = [];
      const tuples: string[] = [];

      for (const row of chunk) {
        const base = values.length;
        values.push(
          row.slug,
          row.source,
          row.externalId,
          row.sourceHouse,
          row.displayName,
          row.fullName,
          row.officeTitle,
          row.partyAcronym,
          row.partyName,
          row.state,
          row.region,
          row.currentStatus,
          row.sourceUrl,
          row.photoUrl,
          row.email,
          JSON.stringify(row.detailJson),
        );

        tuples.push(
          `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13},$${base + 14},$${base + 15},$${base + 16}::jsonb,now())`,
        );
      }

      await client.query(
        `
          INSERT INTO politicians (
            slug,
            source,
            external_id,
            source_house,
            display_name,
            full_name,
            office_title,
            party_acronym,
            party_name,
            state,
            region,
            current_status,
            source_url,
            photo_url,
            email,
            detail_json,
            updated_at
          )
          VALUES ${tuples.join(",")}
          ON CONFLICT (slug)
          DO UPDATE SET
            source = EXCLUDED.source,
            external_id = EXCLUDED.external_id,
            source_house = EXCLUDED.source_house,
            display_name = EXCLUDED.display_name,
            full_name = EXCLUDED.full_name,
            office_title = EXCLUDED.office_title,
            party_acronym = EXCLUDED.party_acronym,
            party_name = EXCLUDED.party_name,
            state = EXCLUDED.state,
            region = EXCLUDED.region,
            current_status = EXCLUDED.current_status,
            source_url = EXCLUDED.source_url,
            -- Foto oficial já resolvida não volta para avatar em reimportação.
            photo_url = CASE WHEN politicians.photo_url LIKE '%ui-avatars%' OR politicians.photo_url IS NULL
                             THEN EXCLUDED.photo_url ELSE politicians.photo_url END,
            email = COALESCE(NULLIF(politicians.email, ''), EXCLUDED.email),
            -- Fragmento TSE entra sem apagar enriquecimento de outras fontes.
            detail_json = COALESCE(politicians.detail_json, '{}'::jsonb) || EXCLUDED.detail_json,
            updated_at = now()
        `,
        values,
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export interface TseElectedOptions {
  dryRun?: boolean;
  maxRows?: number;
  reportPath?: string;
  /** Só estas UFs (amostra/retomada parcial; sync_state não marca ok). */
  ufs?: string[];
  fetchPhotos?: boolean;
}

export async function importTseElected(year: number, options: TseElectedOptions = {}) {
  assertElectionYear(year);
  const started = Date.now();
  const sourceUrl = tseYearSources(year).consultaUrl;
  const zip = await openRemoteZip(sourceUrl);
  const statePattern = new RegExp(`^consulta_cand_${year}_([A-Z]{2})\\.csv$`, "i");
  let entries = zip.files.filter((entry) => statePattern.test(entry.path));
  if (options.ufs?.length) {
    const wanted = new Set(options.ufs.map((uf) => uf.toUpperCase()));
    entries = entries.filter((entry) => wanted.has(entry.path.match(statePattern)![1].toUpperCase()));
    if (!entries.length) throw new Error(`Nenhuma partição consulta_cand_${year} para UF(s): ${[...wanted].join(",")}`);
  }
  const uniqueRows = new Map<string, ImportRow>();
  let rowsRead = 0;
  let truncated = false;
  const filesReport: Array<{ path: string; rowsRead: number; elected: number }> = [];

  for (const entry of entries) {
    if (truncated) break;
    const chunks: Buffer[] = [];
    for await (const chunk of entry.stream()) chunks.push(chunk as Buffer);
    const lines = Buffer.concat(chunks).toString("latin1").split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw new Error(`${entry.path} sem linhas; base anterior preservada`);
    const header = splitCsvLine(lines[0]);
    const index: Record<string, number> = Object.fromEntries(
      header.map((field, i) => [field.replace(/^"|"$/g, ""), i]),
    );
    const required = [
      "DS_SIT_TOT_TURNO", "SQ_CANDIDATO", "DS_CARGO", "CD_CARGO", "NM_CANDIDATO",
      "NM_URNA_CANDIDATO", "SG_UF", "SG_PARTIDO", "NM_PARTIDO", "CD_ELEICAO", "SG_UE", "NM_UE",
    ];
    const missing = required.filter((field) => !Number.isInteger(index[field]));
    if (missing.length) {
      throw new Error(`${entry.path} sem coluna(s) obrigatória(s): ${missing.join(", ")}; base anterior preservada`);
    }
    let fileRows = 0;
    let fileElected = 0;
    for (let i = 1; i < lines.length; i += 1) {
      if (options.maxRows && rowsRead >= options.maxRows) { truncated = true; break; }
      rowsRead += 1;
      fileRows += 1;
      const mapped = mapCsvRowToImportRow(splitCsvLine(lines[i]), index, year);
      if (!mapped) continue;
      if (!uniqueRows.has(mapped.slug)) fileElected += 1;
      uniqueRows.set(mapped.slug, mapped);
    }
    filesReport.push({ path: entry.path, rowsRead: fileRows, elected: fileElected });
  }

  const rows = [...uniqueRows.values()];
  if (!entries.length || !rows.length) {
    throw new Error(`consulta_cand_${year} sem eleitos reconhecidos (${entries.length} arquivos); base anterior preservada`);
  }
  const byOffice: Record<string, number> = {};
  for (const row of rows) byOffice[row.officeTitle] = (byOffice[row.officeTitle] ?? 0) + 1;
  const partial = Boolean(options.ufs?.length) || truncated;
  const report = {
    kind: "tse-eleitos",
    year,
    dryRun: Boolean(options.dryRun),
    truncated,
    partial,
    collectedAt: new Date().toISOString(),
    sourceUrl,
    files: filesReport,
    rowsRead,
    elected: rows.length,
    byOffice,
    durationMs: Date.now() - started,
  };
  if (options.dryRun) {
    if (options.reportPath) await writeJsonReport(options.reportPath, report);
    console.log(JSON.stringify(report, null, 2));
    return report;
  }
  if (truncated) throw new Error("Amostra truncada (--max-rows) não pode ser gravada como snapshot");
  // Foto oficial só faz sentido em eleição recente; histórico não chama a
  // API de candidaturas por grupo (milhares de grupos) salvo pedido explícito.
  const fetchPhotos = options.fetchPhotos ?? (year >= 2024 && process.env.TSE_FETCH_PHOTOS !== "false");
  if (fetchPhotos) await enrichWithOfficialPhotos(rows, year);
  await upsertBatch(rows);
  if (!partial) {
    await getPgPool().query(
      "INSERT INTO sync_state (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
      [`tse:eleitos:${year}`, JSON.stringify({ status: "ok", collectedAt: report.collectedAt, sourceUrl, files: entries.length, rowsRead, upserted: rows.length, byOffice })],
    );
  }
  await bumpCacheNamespaceVersion("politicians");
  if (options.reportPath) await writeJsonReport(options.reportPath, report);
  console.log(JSON.stringify(report, null, 2));
  return report;
}

async function run() {
  const cli = parseBackfillCliArgs(process.argv.slice(2));
  assertKnownFlags(cli, ["ano", "uf", "fotos"], "importTseMunicipalElected2024.ts [ano|--ano=AAAA] [--dry-run] [--uf=AC,SP] [--max-rows=N] [--report=path]");
  const year = flagNumber(cli, "ano") ?? Number(cli.positional[0] || "2024");
  try {
    await importTseElected(year, {
      dryRun: cli.dryRun,
      maxRows: cli.maxRows,
      reportPath: cli.reportPath,
      ufs: flagString(cli, "uf")?.split(",").map((uf) => uf.trim()).filter(Boolean),
      fetchPhotos: cli.flags.fotos === "true" ? true : cli.flags.fotos === "false" ? false : undefined,
    });
  } catch (error) {
    console.error(`[postgres] falha na importacao TSE eleitos (${year}):`, error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

if (process.argv[1]?.endsWith("importTseMunicipalElected2024.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void run();
}
