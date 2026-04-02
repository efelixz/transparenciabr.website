import AdmZip from "adm-zip";
import axios from "axios";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb } from "./db";

const ELECTED_OFFICES_REFRESH_MS = 60 * 60 * 1000;
const TSE_CACHE_DIR = path.join(os.tmpdir(), "transbrasil-tse-cache");
const TSE_2022_CANDIDATES_URL =
  "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2022.zip";
const BRAZIL_STATE_CODES = [
  "AC",
  "AL",
  "AM",
  "AP",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MG",
  "MS",
  "MT",
  "PA",
  "PB",
  "PE",
  "PI",
  "PR",
  "RJ",
  "RN",
  "RO",
  "RR",
  "RS",
  "SC",
  "SE",
  "SP",
  "TO",
] as const;
const REGIONS: Record<string, string> = {
  AC: "Norte",
  AL: "Nordeste",
  AM: "Norte",
  AP: "Norte",
  BA: "Nordeste",
  CE: "Nordeste",
  DF: "Centro-Oeste",
  ES: "Sudeste",
  GO: "Centro-Oeste",
  MA: "Nordeste",
  MG: "Sudeste",
  MS: "Centro-Oeste",
  MT: "Centro-Oeste",
  PA: "Norte",
  PB: "Nordeste",
  PE: "Nordeste",
  PI: "Nordeste",
  PR: "Sul",
  RJ: "Sudeste",
  RN: "Nordeste",
  RO: "Norte",
  RR: "Norte",
  RS: "Sul",
  SC: "Sul",
  SE: "Nordeste",
  SP: "Sudeste",
  TO: "Norte",
  BR: "Brasil",
};

type CoverageSeed = {
  officeCode: string;
  officeTitle: string;
  officeScope: "federal" | "estadual" | "distrital" | "municipal" | "nacional";
  officeLevel: "executivo" | "legislativo";
  targetTotal: number;
  sourceSummary: string;
  notes?: string;
};

const COVERAGE_TARGETS: CoverageSeed[] = [
  {
    officeCode: "presidente",
    officeTitle: "Presidente",
    officeScope: "nacional",
    officeLevel: "executivo",
    targetTotal: 1,
    sourceSummary: "Derivado do TSE 2022 nacional",
  },
  {
    officeCode: "vice_presidente",
    officeTitle: "Vice-presidente",
    officeScope: "nacional",
    officeLevel: "executivo",
    targetTotal: 1,
    sourceSummary: "Derivado do TSE 2022 nacional",
  },
  {
    officeCode: "governador",
    officeTitle: "Governador",
    officeScope: "estadual",
    officeLevel: "executivo",
    targetTotal: 27,
    sourceSummary: "Derivado do TSE 2022 estadual",
  },
  {
    officeCode: "vice_governador",
    officeTitle: "Vice-governador",
    officeScope: "estadual",
    officeLevel: "executivo",
    targetTotal: 27,
    sourceSummary: "Derivado do TSE 2022 estadual",
  },
  {
    officeCode: "senador",
    officeTitle: "Senador",
    officeScope: "federal",
    officeLevel: "legislativo",
    targetTotal: 81,
    sourceSummary: "Derivado do Senado Federal",
  },
  {
    officeCode: "deputado_federal",
    officeTitle: "Deputado Federal",
    officeScope: "federal",
    officeLevel: "legislativo",
    targetTotal: 513,
    sourceSummary: "Derivado da Câmara dos Deputados",
  },
  {
    officeCode: "deputado_estadual",
    officeTitle: "Deputado Estadual",
    officeScope: "estadual",
    officeLevel: "legislativo",
    targetTotal: 1035,
    sourceSummary: "Derivado do TSE 2022 estadual",
  },
  {
    officeCode: "deputado_distrital",
    officeTitle: "Deputado Distrital",
    officeScope: "distrital",
    officeLevel: "legislativo",
    targetTotal: 24,
    sourceSummary: "Derivado do TSE 2022 distrital",
  },
  {
    officeCode: "prefeito",
    officeTitle: "Prefeito",
    officeScope: "municipal",
    officeLevel: "executivo",
    targetTotal: 5569,
    sourceSummary: "Derivado do TSE 2024 municipal já indexado",
  },
  {
    officeCode: "vice_prefeito",
    officeTitle: "Vice-prefeito",
    officeScope: "municipal",
    officeLevel: "executivo",
    targetTotal: 5569,
    sourceSummary: "Derivado do TSE 2024 municipal já indexado",
  },
  {
    officeCode: "vereador",
    officeTitle: "Vereador",
    officeScope: "municipal",
    officeLevel: "legislativo",
    targetTotal: 58400,
    sourceSummary: "Derivado do TSE 2024 municipal já indexado",
  },
];

const MUNICIPAL_ELECTED_STATUSES = new Set(["ELEITO", "ELEITO POR QP", "ELEITO POR MÉDIA"]);
const CURRENT_2022_TSE_OFFICES = new Set([
  "PRESIDENTE",
  "VICE-PRESIDENTE",
  "GOVERNADOR",
  "VICE-GOVERNADOR",
  "DEPUTADO ESTADUAL",
  "DEPUTADO DISTRITAL",
]);
const CURRENT_2022_ELECTED_STATUSES = new Set(["ELEITO", "ELEITO POR QP", "ELEITO POR MÉDIA"]);

type ElectedOfficeCurrentRow = {
  politician_slug: string;
  politician_id: number;
  source_house: string;
  source: string;
  office_code: string;
  office_title: string;
  office_scope: string;
  office_level: string;
  jurisdiction_code: string | null;
  jurisdiction_name: string | null;
  state: string | null;
  election_year: number | null;
  election_status: string;
  is_active: number;
  updated_at: string;
};

function nowIso() {
  return new Date().toISOString();
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseCsvLine(line: string) {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ";" && !inQuotes) {
      values.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current);
  return values.map((value) => value.trim());
}

function parseCsvRecords(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return headers.reduce<Record<string, string>>((record, header, index) => {
      record[header] = values[index] ?? "";
      return record;
    }, {});
  });
}

async function ensureZipCached(url: string, filename: string) {
  fs.mkdirSync(TSE_CACHE_DIR, { recursive: true });
  const filePath = path.join(TSE_CACHE_DIR, filename);
  if (!fs.existsSync(filePath)) {
    const response = await axios.get<ArrayBuffer>(url, {
      responseType: "arraybuffer",
      timeout: 120000,
    });
    fs.writeFileSync(filePath, Buffer.from(response.data));
  }
  return filePath;
}

function officeCodeFromTse2022(title: string) {
  switch (title) {
    case "PRESIDENTE":
      return "presidente";
    case "VICE-PRESIDENTE":
      return "vice_presidente";
    case "GOVERNADOR":
      return "governador";
    case "VICE-GOVERNADOR":
      return "vice_governador";
    case "DEPUTADO ESTADUAL":
      return "deputado_estadual";
    case "DEPUTADO DISTRITAL":
      return "deputado_distrital";
    default:
      return null;
  }
}

function regionFromState(state: string | null | undefined) {
  return state ? REGIONS[state] ?? null : null;
}

function normalizeText(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

async function seedTse2022CurrentWinnersIfNeeded() {
  const state = getSyncState("elected-offices:tse-2022-seed");
  if (state?.value === "ok") {
    return;
  }

  const zipPath = await ensureZipCached(TSE_2022_CANDIDATES_URL, "consulta_cand_2022.zip");
  const zip = new AdmZip(zipPath);
  const winners = new Map<string, Record<string, string>>();

  const entryNames = [...BRAZIL_STATE_CODES.map((uf) => `consulta_cand_2022_${uf}.csv`), "consulta_cand_2022_BRASIL.csv"];
  for (const entryName of entryNames) {
    const entry = zip.getEntry(entryName);
    if (!entry) continue;
    const text = zip.readAsText(entry, "latin1");
    const records = parseCsvRecords(text);

    for (const record of records) {
      if (!CURRENT_2022_TSE_OFFICES.has(record.DS_CARGO)) continue;
      if (!CURRENT_2022_ELECTED_STATUSES.has(record.DS_SIT_TOT_TURNO)) continue;

      const officeCode = officeCodeFromTse2022(record.DS_CARGO);
      if (!officeCode) continue;

      const key = `${record.ANO_ELEICAO}:${record.SQ_CANDIDATO}`;
      if (!winners.has(key)) {
        winners.set(key, record);
      }
    }
  }

  const db = openDb();
  const insertPolitician = db.prepare(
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
        electoral_state,
        current_status,
        source_url,
        detail_status,
        detail_json,
        updated_at
      ) VALUES (
        @slug,
        @source,
        @external_id,
        @source_house,
        @display_name,
        @full_name,
        @office_title,
        @party_acronym,
        @party_name,
        @state,
        @region,
        @electoral_state,
        @current_status,
        @source_url,
        @detail_status,
        @detail_json,
        @updated_at
      )
      ON CONFLICT(source, external_id) DO UPDATE SET
        display_name = excluded.display_name,
        full_name = excluded.full_name,
        office_title = excluded.office_title,
        party_acronym = excluded.party_acronym,
        party_name = excluded.party_name,
        state = excluded.state,
        region = excluded.region,
        electoral_state = excluded.electoral_state,
        current_status = excluded.current_status,
        source_url = excluded.source_url,
        detail_status = excluded.detail_status,
        detail_json = excluded.detail_json,
        updated_at = excluded.updated_at
    `,
  );

  const tx = db.transaction(() => {
    for (const record of winners.values()) {
      const externalId = `2022:${record.SQ_CANDIDATO}`;
      const slug = slugify(`${record.NM_URNA_CANDIDATO || record.NM_CANDIDATO}-tse-2022-${record.SQ_CANDIDATO}`);
      insertPolitician.run({
        slug,
        source: "tse-current",
        external_id: externalId,
        source_house: "tse",
        display_name: record.NM_URNA_CANDIDATO || record.NM_CANDIDATO,
        full_name: record.NM_CANDIDATO || null,
        office_title: record.DS_CARGO,
        party_acronym: record.SG_PARTIDO || null,
        party_name: record.NM_PARTIDO || null,
        state: record.SG_UF === "BR" ? "BR" : record.SG_UF || null,
        region: regionFromState(record.SG_UF),
        electoral_state: record.SG_UF === "BR" ? "BR" : record.SG_UF || null,
        current_status: "Em exercício",
        source_url: TSE_2022_CANDIDATES_URL,
        detail_status: "seed",
        detail_json: JSON.stringify({
          year: 2022,
          candidate: record,
        }),
        updated_at: nowIso(),
      });
    }
  });

  tx();
  db.close();
  saveSyncState("elected-offices:tse-2022-seed", "ok");
}

async function seedTse2024CurrentMunicipalWinnersIfNeeded() {
  const state = getSyncState("elected-offices:tse-2024-municipal-seed");
  if (state?.value === "ok") {
    return;
  }

  const zipPath = await ensureZipCached(
    "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2024.zip",
    "consulta_cand_2024.zip",
  );
  const zip = new AdmZip(zipPath);
  const normalizedAllowedStatuses = new Set(
    ["ELEITO", "ELEITO POR QP", "ELEITO POR MÉDIA"].map((item) => normalizeText(item)),
  );
  const allowedOffices = new Set(["PREFEITO", "VICE-PREFEITO", "VEREADOR"]);
  const winners = new Map<string, Record<string, string>>();

  for (const uf of BRAZIL_STATE_CODES) {
    const entry = zip.getEntry(`consulta_cand_2024_${uf}.csv`);
    if (!entry) continue;
    const text = zip.readAsText(entry, "latin1");
    const records = parseCsvRecords(text);

    for (const record of records) {
      if (!allowedOffices.has(record.DS_CARGO)) continue;
      if (!normalizedAllowedStatuses.has(normalizeText(record.DS_SIT_TOT_TURNO))) continue;

      const key = `${record.ANO_ELEICAO}:${record.SQ_CANDIDATO}`;
      if (!winners.has(key)) {
        winners.set(key, record);
      }
    }
  }

  const db = openDb();
  const insertPolitician = db.prepare(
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
        electoral_state,
        current_status,
        source_url,
        detail_status,
        detail_json,
        updated_at
      ) VALUES (
        @slug,
        @source,
        @external_id,
        @source_house,
        @display_name,
        @full_name,
        @office_title,
        @party_acronym,
        @party_name,
        @state,
        @region,
        @electoral_state,
        @current_status,
        @source_url,
        @detail_status,
        @detail_json,
        @updated_at
      )
      ON CONFLICT(source, external_id) DO UPDATE SET
        display_name = excluded.display_name,
        full_name = excluded.full_name,
        office_title = excluded.office_title,
        party_acronym = excluded.party_acronym,
        party_name = excluded.party_name,
        state = excluded.state,
        region = excluded.region,
        electoral_state = excluded.electoral_state,
        current_status = excluded.current_status,
        source_url = excluded.source_url,
        detail_status = excluded.detail_status,
        detail_json = excluded.detail_json,
        updated_at = excluded.updated_at
    `,
  );

  const tx = db.transaction(() => {
    for (const record of winners.values()) {
      const externalId = `2024:${record.SQ_CANDIDATO}`;
      const slug = slugify(`${record.NM_URNA_CANDIDATO || record.NM_CANDIDATO}-tse-${externalId}`);
      insertPolitician.run({
        slug,
        source: "tse",
        external_id: externalId,
        source_house: "tse",
        display_name: record.NM_URNA_CANDIDATO || record.NM_CANDIDATO,
        full_name: record.NM_CANDIDATO || null,
        office_title: record.DS_CARGO,
        party_acronym: record.SG_PARTIDO || null,
        party_name: record.NM_PARTIDO || null,
        state: record.SG_UF || null,
        region: regionFromState(record.SG_UF),
        electoral_state: record.SG_UF || null,
        current_status: "Em exercício",
        source_url:
          "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2024.zip",
        detail_status: "seed",
        detail_json: JSON.stringify({
          year: 2024,
          candidate: record,
        }),
        updated_at: nowIso(),
      });
    }
  });

  tx();
  db.close();
  saveSyncState("elected-offices:tse-2024-municipal-seed", "ok");
}

function saveSyncState(key: string, value: string) {
  const db = openDb();
  db.prepare(
    `
      INSERT INTO sync_state (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `,
  ).run(key, value, nowIso());
  db.close();
}

function getSyncState(key: string) {
  const db = openDb();
  const row = db.prepare("SELECT value, updated_at FROM sync_state WHERE key = ?").get(key) as
    | { value: string; updated_at: string }
    | undefined;
  db.close();
  return row;
}

function electedOfficesNeedRefresh() {
  const state = getSyncState("elected-offices:current");
  if (!state?.updated_at) return true;
  const updatedAt = Date.parse(state.updated_at);
  if (!Number.isFinite(updatedAt)) return true;
  return Date.now() - updatedAt > ELECTED_OFFICES_REFRESH_MS;
}

function officeCodeFromTitle(title: string) {
  switch (title) {
    case "Deputado Federal":
      return "deputado_federal";
    case "Senador":
      return "senador";
    case "PRESIDENTE":
      return "presidente";
    case "VICE-PRESIDENTE":
      return "vice_presidente";
    case "GOVERNADOR":
      return "governador";
    case "VICE-GOVERNADOR":
      return "vice_governador";
    case "DEPUTADO ESTADUAL":
      return "deputado_estadual";
    case "DEPUTADO DISTRITAL":
      return "deputado_distrital";
    case "PREFEITO":
      return "prefeito";
    case "VICE-PREFEITO":
      return "vice_prefeito";
    case "VEREADOR":
      return "vereador";
    default:
      return null;
  }
}

async function rebuildCurrentElectedOffices() {
  await seedTse2022CurrentWinnersIfNeeded();
  await seedTse2024CurrentMunicipalWinnersIfNeeded();
  const db = openDb();
  const timestamp = nowIso();

  const activeRows = db.prepare(
    `
      SELECT
        slug as politician_slug,
        id as politician_id,
        source_house,
        source,
        office_title,
        state,
        detail_json
      FROM politicians
      WHERE (
        source_house IN ('camara', 'senado')
        OR source = 'tse-current'
      )
        AND current_status = 'Em exercício'
    `,
  ).all() as Array<{
    politician_slug: string;
    politician_id: number;
    source_house: string;
    source: string;
    office_title: string;
    state: string | null;
    detail_json: string | null;
  }>;

  const municipalRows = db.prepare(
    `
      SELECT
        slug as politician_slug,
        id as politician_id,
        source_house,
        source,
        office_title,
        state,
        json_extract(detail_json, '$.year') as election_year,
        json_extract(detail_json, '$.candidate.SG_UE') as jurisdiction_code,
        json_extract(detail_json, '$.candidate.NM_UE') as jurisdiction_name,
        json_extract(detail_json, '$.candidate.DS_SIT_TOT_TURNO') as final_status
      FROM politicians
      WHERE source_house = 'tse'
        AND json_extract(detail_json, '$.year') = 2024
        AND office_title IN ('PREFEITO', 'VICE-PREFEITO', 'VEREADOR')
    `,
  ).all() as Array<{
    politician_slug: string;
    politician_id: number;
    source_house: string;
    source: string;
    office_title: string;
    state: string | null;
    election_year: number | null;
    jurisdiction_code: string | null;
    jurisdiction_name: string | null;
    final_status: string | null;
  }>;

  const insertOffice = db.prepare(
    `
      INSERT INTO elected_offices_current (
        politician_slug,
        politician_id,
        source_house,
        source,
        office_code,
        office_title,
        office_scope,
        office_level,
        jurisdiction_code,
        jurisdiction_name,
        state,
        election_year,
        election_status,
        is_active,
        updated_at
      ) VALUES (
        @politician_slug,
        @politician_id,
        @source_house,
        @source,
        @office_code,
        @office_title,
        @office_scope,
        @office_level,
        @jurisdiction_code,
        @jurisdiction_name,
        @state,
        @election_year,
        @election_status,
        @is_active,
        @updated_at
      )
    `,
  );

  const insertCoverage = db.prepare(
    `
      INSERT INTO elected_office_coverage (
        office_code,
        office_title,
        office_scope,
        office_level,
        target_total,
        covered_total,
        missing_total,
        status,
        source_summary,
        notes,
        updated_at
      ) VALUES (
        @office_code,
        @office_title,
        @office_scope,
        @office_level,
        @target_total,
        @covered_total,
        @missing_total,
        @status,
        @source_summary,
        @notes,
        @updated_at
      )
      ON CONFLICT(office_code) DO UPDATE SET
        office_title = excluded.office_title,
        office_scope = excluded.office_scope,
        office_level = excluded.office_level,
        target_total = excluded.target_total,
        covered_total = excluded.covered_total,
        missing_total = excluded.missing_total,
        status = excluded.status,
        source_summary = excluded.source_summary,
        notes = excluded.notes,
        updated_at = excluded.updated_at
    `,
  );

  const tx = db.transaction(() => {
    db.prepare("DELETE FROM elected_offices_current").run();

    for (const row of activeRows) {
      const officeCode = officeCodeFromTitle(row.office_title);
      if (!officeCode) continue;
      const detail = row.detail_json ? JSON.parse(row.detail_json) : null;
      const candidate = detail?.candidate ?? null;
      const officeScope =
        officeCode === "presidente" || officeCode === "vice_presidente"
          ? "nacional"
          : officeCode === "governador" || officeCode === "vice_governador" || officeCode === "deputado_estadual"
            ? "estadual"
            : officeCode === "deputado_distrital"
              ? "distrital"
              : "federal";
      const officeLevel =
        officeCode === "presidente" ||
        officeCode === "vice_presidente" ||
        officeCode === "governador" ||
        officeCode === "vice_governador"
          ? "executivo"
          : "legislativo";

      insertOffice.run({
        politician_slug: row.politician_slug,
        politician_id: row.politician_id,
        source_house: row.source_house,
        source: row.source,
        office_code: officeCode,
        office_title: row.office_title,
        office_scope: officeScope,
        office_level: officeLevel,
        jurisdiction_code: candidate?.SG_UE ?? row.state,
        jurisdiction_name: candidate?.NM_UE ?? row.state,
        state: row.state,
        election_year: detail?.year ?? null,
        election_status: "Em exercício",
        is_active: 1,
        updated_at: timestamp,
      });
    }

    for (const row of municipalRows) {
      const finalStatus = row.final_status ?? "";
      if (!MUNICIPAL_ELECTED_STATUSES.has(finalStatus)) continue;

      const officeCode = officeCodeFromTitle(row.office_title);
      if (!officeCode) continue;

      insertOffice.run({
        politician_slug: row.politician_slug,
        politician_id: row.politician_id,
        source_house: row.source_house,
        source: row.source,
        office_code: officeCode,
        office_title: row.office_title,
        office_scope: "municipal",
        office_level: row.office_title === "VEREADOR" ? "legislativo" : "executivo",
        jurisdiction_code: row.jurisdiction_code,
        jurisdiction_name: row.jurisdiction_name,
        state: row.state,
        election_year: row.election_year,
        election_status: finalStatus,
        is_active: 1,
        updated_at: timestamp,
      });
    }

    for (const target of COVERAGE_TARGETS) {
      const coveredTotal = (
        db.prepare(
          "SELECT COUNT(*) as total FROM elected_offices_current WHERE office_code = ? AND is_active = 1",
        ).get(target.officeCode) as { total: number }
      ).total;

      const missingTotal = Math.max(target.targetTotal - coveredTotal, 0);
      const status =
        coveredTotal === 0
          ? "missing"
          : coveredTotal >= target.targetTotal
            ? "complete"
            : "partial";

      insertCoverage.run({
        office_code: target.officeCode,
        office_title: target.officeTitle,
        office_scope: target.officeScope,
        office_level: target.officeLevel,
        target_total: target.targetTotal,
        covered_total: coveredTotal,
        missing_total: missingTotal,
        status,
        source_summary: target.sourceSummary,
        notes: target.notes ?? null,
        updated_at: timestamp,
      });
    }
  });

  tx();
  db.close();
}

export async function syncCurrentElectedOfficesIfNeeded(force = false) {
  const tse2022SeedState = getSyncState("elected-offices:tse-2022-seed");
  const tse2024MunicipalSeedState = getSyncState("elected-offices:tse-2024-municipal-seed");
  if (
    !force &&
    !electedOfficesNeedRefresh() &&
    tse2022SeedState?.value === "ok" &&
    tse2024MunicipalSeedState?.value === "ok"
  ) {
    return;
  }

  await rebuildCurrentElectedOffices();
  saveSyncState("elected-offices:current", "ok");
}

export async function getCurrentElectedOfficeCoverage() {
  await syncCurrentElectedOfficesIfNeeded();
  const db = openDb();
  const summaryRows = db.prepare(
    `
      SELECT
        office_code as officeCode,
        office_title as officeTitle,
        office_scope as officeScope,
        office_level as officeLevel,
        target_total as targetTotal,
        covered_total as coveredTotal,
        missing_total as missingTotal,
        status,
        source_summary as sourceSummary,
        notes,
        updated_at as updatedAt
      FROM elected_office_coverage
      ORDER BY
        CASE office_scope
          WHEN 'nacional' THEN 0
          WHEN 'federal' THEN 1
          WHEN 'estadual' THEN 2
          WHEN 'distrital' THEN 3
          ELSE 4
        END,
        officeTitle ASC
    `,
  ).all();

  const totals = db.prepare(
    `
      SELECT
        COUNT(*) as coveredPositions,
        COUNT(DISTINCT office_code) as coveredOfficeTypes
      FROM elected_offices_current
      WHERE is_active = 1
    `,
  ).get() as { coveredPositions: number; coveredOfficeTypes: number };

  db.close();

  const targetPositions = COVERAGE_TARGETS.reduce((sum, item) => sum + item.targetTotal, 0);
  return {
    overview: {
      targetPositions,
      coveredPositions: totals.coveredPositions,
      missingPositions: Math.max(targetPositions - totals.coveredPositions, 0),
      coveredOfficeTypes: totals.coveredOfficeTypes,
      totalOfficeTypes: COVERAGE_TARGETS.length,
    },
    offices: summaryRows,
  };
}

export async function listCurrentElectedOffices(officeCode?: string) {
  await syncCurrentElectedOfficesIfNeeded();
  const db = openDb();
  const rows = db.prepare(
    `
      SELECT
        e.office_code as officeCode,
        e.office_title as officeTitle,
        e.office_scope as officeScope,
        e.office_level as officeLevel,
        e.jurisdiction_code as jurisdictionCode,
        e.jurisdiction_name as jurisdictionName,
        e.state,
        e.election_year as electionYear,
        e.election_status as electionStatus,
        p.slug,
        p.display_name as nome,
        p.full_name as nomeCompleto,
        p.party_acronym as partido,
        p.party_name as partidoNome,
        p.source_house as casaOrigem,
        p.photo_url as fotoUrl,
        p.current_status as statusAtual
      FROM elected_offices_current e
      JOIN politicians p ON p.slug = e.politician_slug
      WHERE e.is_active = 1
        AND (@officeCode IS NULL OR e.office_code = @officeCode)
      ORDER BY e.office_title ASC, p.display_name ASC
    `,
  ).all({ officeCode: officeCode ?? null }) as ElectedOfficeCurrentRow[];
  db.close();
  return rows;
}
