import type { CurrentElectedOfficeItem, ElectedOfficeCoverageResponse } from "@shared/api";
import { getPgPool } from "./client";
import { getCacheNamespaceVersion, getJsonCache, setJsonCache } from "../cache/redis";
import { ensurePostgresElectedOfficesSynced } from "./electedOfficesSync";

const COVERAGE_TTL_SECONDS = Number(process.env.REDIS_ELECTED_OFFICES_COVERAGE_TTL_SECONDS || 120);
const LIST_TTL_SECONDS = Number(process.env.REDIS_ELECTED_OFFICES_LIST_TTL_SECONDS || 120);
let electedOfficesPgReadState: "unknown" | "available" | "unavailable" = "unknown";

function isExpectedPgOfflineError(error: unknown) {
  if (process.env.FALLBACK_SMOKE_EXPECT_PG_OFFLINE !== "true") {
    return false;
  }

  if (!error || typeof error !== "object") {
    return false;
  }

  return (error as { code?: string }).code === "ECONNREFUSED";
}

function logPgFallback(message: string, error: unknown) {
  if (isExpectedPgOfflineError(error)) {
    console.warn(`${message} (ECONNREFUSED esperado no smoke de fallback)`);
    return;
  }
  console.error(message, error);
}

function usePostgresReadPath() {
  return (process.env.DB_PROVIDER || "postgres") === "postgres";
}

function coverageCacheKey(version: string) {
  return `api:elected-offices:v${version}:coverage`;
}

function listCacheKey(version: string, officeCode?: string) {
  return `api:elected-offices:v${version}:list:${officeCode || "all"}`;
}

export async function getCurrentElectedOfficeCoverage(): Promise<ElectedOfficeCoverageResponse> {
  if (!usePostgresReadPath()) {
    throw new Error("PostgreSQL-only mode ativo: getCurrentElectedOfficeCoverage indisponivel sem leitura no PostgreSQL");
  }

  if (electedOfficesPgReadState === "unavailable") {
    throw new Error("PostgreSQL-only mode ativo: getCurrentElectedOfficeCoverage indisponivel sem leitura no PostgreSQL");
  }

  try {
    await ensurePostgresElectedOfficesSynced();
    electedOfficesPgReadState = "available";

    const version = await getCacheNamespaceVersion("elected-offices");
    const key = coverageCacheKey(version);
    const cached = await getJsonCache<ElectedOfficeCoverageResponse>(key);
    if (cached) {
      return cached;
    }

    const pool = getPgPool();
    const [officesResult, totalsResult] = await Promise.all([
      pool.query<
        ElectedOfficeCoverageResponse["offices"][number]
      >(
        `
          SELECT
            office_code as "officeCode",
            office_title as "officeTitle",
            office_scope as "officeScope",
            office_level as "officeLevel",
            target_total as "targetTotal",
            covered_total as "coveredTotal",
            missing_total as "missingTotal",
            status,
            source_summary as "sourceSummary",
            notes,
            updated_at::text as "updatedAt"
          FROM elected_office_coverage
          ORDER BY
            CASE office_scope
              WHEN 'nacional' THEN 0
              WHEN 'federal' THEN 1
              WHEN 'estadual' THEN 2
              WHEN 'distrital' THEN 3
              ELSE 4
            END,
            office_title ASC
        `,
      ),
      pool.query<{
        covered_positions: string;
        covered_office_types: string;
        target_positions: string;
        total_office_types: string;
      }>(
        `
          SELECT
            (SELECT COUNT(*)::text FROM elected_offices_current WHERE is_active = 1) as covered_positions,
            (SELECT COUNT(DISTINCT office_code)::text FROM elected_offices_current WHERE is_active = 1) as covered_office_types,
            (SELECT COALESCE(SUM(target_total), 0)::text FROM elected_office_coverage) as target_positions,
            (SELECT COUNT(*)::text FROM elected_office_coverage) as total_office_types
        `,
      ),
    ]);

    const totals = totalsResult.rows[0];
    const targetPositions = Number(totals?.target_positions || 0);
    const coveredPositions = Number(totals?.covered_positions || 0);

    const response: ElectedOfficeCoverageResponse = {
      overview: {
        targetPositions,
        coveredPositions,
        missingPositions: Math.max(targetPositions - coveredPositions, 0),
        coveredOfficeTypes: Number(totals?.covered_office_types || 0),
        totalOfficeTypes: Number(totals?.total_office_types || 0),
      },
      offices: officesResult.rows,
    };

    await setJsonCache(key, response, COVERAGE_TTL_SECONDS);
    return response;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getCurrentElectedOfficeCoverage -> sqlite", error);
    electedOfficesPgReadState = "unavailable";
    throw error;
  }
}

export async function listCurrentElectedOffices(officeCode?: string): Promise<CurrentElectedOfficeItem[]> {
  if (!usePostgresReadPath()) {
    throw new Error("PostgreSQL-only mode ativo: listCurrentElectedOffices indisponivel sem leitura no PostgreSQL");
  }

  if (electedOfficesPgReadState === "unavailable") {
    throw new Error("PostgreSQL-only mode ativo: listCurrentElectedOffices indisponivel sem leitura no PostgreSQL");
  }

  try {
    await ensurePostgresElectedOfficesSynced();
    electedOfficesPgReadState = "available";

    const version = await getCacheNamespaceVersion("elected-offices");
    const key = listCacheKey(version, officeCode);
    const cached = await getJsonCache<CurrentElectedOfficeItem[]>(key);
    if (cached) {
      return cached;
    }

    const pool = getPgPool();
    const result = await pool.query<CurrentElectedOfficeItem>(
      `
        SELECT
          e.office_code as "officeCode",
          e.office_title as "officeTitle",
          e.office_scope as "officeScope",
          e.office_level as "officeLevel",
          e.jurisdiction_code as "jurisdictionCode",
          e.jurisdiction_name as "jurisdictionName",
          e.state,
          e.election_year as "electionYear",
          e.election_status as "electionStatus",
          p.slug,
          p.display_name as nome,
          p.full_name as "nomeCompleto",
          p.party_acronym as partido,
          p.party_name as "partidoNome",
          p.source_house as "casaOrigem",
          p.photo_url as "fotoUrl",
          NULL::text as "statusAtual"
        FROM elected_offices_current e
        JOIN politicians p ON p.slug = e.politician_slug
        WHERE e.is_active = 1
          AND ($1::text IS NULL OR e.office_code = $1)
        ORDER BY e.office_title ASC, p.display_name ASC
      `,
      [officeCode ?? null],
    );

    await setJsonCache(key, result.rows, LIST_TTL_SECONDS);
    return result.rows;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback listCurrentElectedOffices -> sqlite", error);
    electedOfficesPgReadState = "unavailable";
    throw error;
  }
}
