import "dotenv/config";
import axios from "axios";
import AdmZip from "adm-zip";
import { closePgPool, getPgPool } from "./client";
import { buildAvatarPhotoUrl } from "./avatarPhoto";
import { fetchPhotoMapByCandidateList } from "./tseCandidatePhotos";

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

async function downloadZipBuffer() {
  const response = await axios.get<ArrayBuffer>(TSE_ZIP_URL, {
    responseType: "arraybuffer",
    timeout: 300000,
    headers: {
      "User-Agent": "TransBrasil/1.0",
      Accept: "application/zip, application/octet-stream",
    },
    maxContentLength: 250 * 1024 * 1024,
  });

  return Buffer.from(response.data);
}

function mapCsvRowToImportRow(columns: string[], index: Record<string, number>): ImportRow | null {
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

  const displayName = nmUrna || nmCandidato;
  const state = sgUf && sgUf.length === 2 ? sgUf : null;
  const region = state ? REGION_BY_STATE[state] || null : null;
  const officeSlug = slugify(dsCargo);
  const slug = `tse-${electionYear}-${sqCandidato}-${officeSlug || "cargo"}`;
  const sourceUrl = `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_${electionYear}.zip#${cdEleicao || "0"}-${sgUe || "00000"}-${sqCandidato}`;

  return {
    slug,
    source: `tse_consulta_cand_${electionYear}`,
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
  };
}

async function enrichWithOfficialPhotos(rows: ImportRow[]) {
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
        year: electionYear,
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
        );

        tuples.push(
          `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13},$${base + 14},now())`,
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
            photo_url = EXCLUDED.photo_url,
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

async function run() {
  try {
    const zipBuffer = await downloadZipBuffer();
    const zip = new AdmZip(zipBuffer);
    const statePattern = new RegExp(`^consulta_cand_${electionYear}_[A-Z]{2}\\.csv$`, "i");
    const entries = zip
      .getEntries()
      .filter((entry) => statePattern.test(entry.entryName));

    const uniqueRows = new Map<string, ImportRow>();

    for (const entry of entries) {
      const content = entry.getData().toString("latin1");
      const lines = content.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) continue;

      const header = splitCsvLine(lines[0]);
      const index: Record<string, number> = Object.fromEntries(
        header.map((field, i) => [field.replace(/^"|"$/g, ""), i]),
      );

      const required = [
        "DS_SIT_TOT_TURNO",
        "SQ_CANDIDATO",
        "DS_CARGO",
        "CD_CARGO",
        "NM_CANDIDATO",
        "NM_URNA_CANDIDATO",
        "SG_UF",
        "SG_PARTIDO",
        "NM_PARTIDO",
        "CD_ELEICAO",
        "SG_UE",
        "NM_UE",
      ];

      if (!required.every((field) => Number.isInteger(index[field]))) {
        continue;
      }

      for (let i = 1; i < lines.length; i += 1) {
        const row = splitCsvLine(lines[i]);
        const mapped = mapCsvRowToImportRow(row, index);
        if (!mapped) continue;
        uniqueRows.set(mapped.slug, mapped);
      }
    }

    const rows = [...uniqueRows.values()];
  if (process.env.TSE_FETCH_PHOTOS !== "false") await enrichWithOfficialPhotos(rows);
    await upsertBatch(rows);

    console.log(`[postgres] importacao TSE eleitos (${electionYear}) concluida`, {
      arquivos: entries.length,
      upserted: rows.length,
    });
  } catch (error) {
    console.error(`[postgres] falha na importacao TSE eleitos (${electionYear}):`, error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

void run();
