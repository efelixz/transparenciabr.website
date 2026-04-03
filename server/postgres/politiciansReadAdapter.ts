import type {
  PoliticianDetailResponse,
  PoliticianEntityResolutionResponse,
  PoliticianListMeta,
  PoliticianListItem,
  PoliticianProfileDetail,
} from "@shared/api";
import { getPgPool } from "./client";
import { getCacheNamespaceVersion, getJsonCache, setJsonCache } from "../cache/redis";

type PoliticianListFilters = {
  search?: string;
  party?: string;
  state?: string;
  house?: string;
  activeOnly?: boolean;
  page?: number;
  pageSize?: number;
};

type PgPoliticianRow = {
  id: number;
  slug: string;
  display_name: string | null;
  full_name: string | null;
  office_title: string | null;
  party_acronym: string | null;
  party_name: string | null;
  state: string | null;
  region: string | null;
  source_house: string | null;
  photo_url: string | null;
  score_risco: string | number | null;
  nivel_risco: string | null;
  ideologia: string | null;
  resumo: string | null;
  email: string | null;
  website: string | null;
  updated_at: Date | string | null;
  detail_json: PoliticianProfileDetail | null;
  source_url?: string | null;
};

const LIST_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_LIST_TTL_SECONDS || 30);
const DETAIL_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_DETAIL_TTL_SECONDS || 120);
const FACETS_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_FACETS_TTL_SECONDS || 300);
const RESOLVER_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_RESOLVER_TTL_SECONDS || 120);
let adapterPgReadState: "unknown" | "available" | "unavailable" = "unknown";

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

function usePostgresOnlyMode() {
  return usePostgresReadPath() && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

function canTryPostgresRead() {
  return usePostgresReadPath() && adapterPgReadState !== "unavailable";
}

function stableStringify(value: unknown) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const objectValue = value as Record<string, unknown>;
  const keys = Object.keys(objectValue).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(objectValue[key])}`)
    .join(",")}}`;
}

function listCacheKey(version: string, filters: PoliticianListFilters) {
  return `api:politicians:v${version}:list:${stableStringify(filters)}`;
}

function detailCacheKey(version: string, slug: string) {
  return `api:politicians:v${version}:detail:${slug}`;
}

function facetsCacheKey(version: string) {
  return `api:politicians:v${version}:facets`;
}

function resolverCacheKey(version: string, query: string) {
  return `api:politicians:v${version}:resolver:${query.trim().toLowerCase()}`;
}

function toNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toIsoString(value: Date | string | null | undefined) {
  if (!value) {
    return new Date().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(value).toISOString();
}

function mapListItem(row: PgPoliticianRow): PoliticianListItem {
  return {
    id: row.id,
    slug: row.slug,
    nome: row.display_name || row.full_name || row.slug,
    cargo: row.office_title || "Nao informado",
    partido: row.party_acronym,
    partidoNome: row.party_name,
    estado: row.state,
    regiao: row.region,
    casa: row.source_house || "desconhecida",
    fotoUrl: row.photo_url,
    statusAtual: null,
    scoreRisco: toNumber(row.score_risco, 0),
    nivelRisco: row.nivel_risco || "indefinido",
    ideologiaEstimada: row.ideologia || "indefinida",
    resumo: row.resumo || "",
  };
}

async function listPoliticiansFromPostgres(filters: PoliticianListFilters) {
  const pool = getPgPool();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(12, filters.pageSize ?? 24));

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.search?.trim()) {
    params.push(`%${filters.search.trim()}%`);
    const index = params.length;
    conditions.push(
      `(display_name ILIKE $${index} OR full_name ILIKE $${index} OR slug ILIKE $${index} OR party_acronym ILIKE $${index})`,
    );
  }

  if (filters.party?.trim()) {
    params.push(filters.party.trim());
    conditions.push(`party_acronym = $${params.length}`);
  }

  if (filters.state?.trim()) {
    params.push(filters.state.trim().toUpperCase());
    conditions.push(`state = $${params.length}`);
  }

  if (filters.house?.trim()) {
    params.push(filters.house.trim().toLowerCase());
    conditions.push(`source_house = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const totalResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text as total FROM politicians ${whereClause}`,
    params,
  );

  const total = Number(totalResult.rows[0]?.total || 0);

  params.push(pageSize);
  const limitParam = params.length;
  params.push((page - 1) * pageSize);
  const offsetParam = params.length;

  const rowsResult = await pool.query<PgPoliticianRow>(
    `
      SELECT
        id,
        slug,
        display_name,
        full_name,
        office_title,
        party_acronym,
        party_name,
        state,
        region,
        source_house,
        photo_url,
        score_risco,
        nivel_risco,
        ideologia,
        resumo
      FROM politicians
      ${whereClause}
      ORDER BY display_name ASC NULLS LAST, slug ASC
      LIMIT $${limitParam}
      OFFSET $${offsetParam}
    `,
    params,
  );

  return {
    items: rowsResult.rows.map(mapListItem),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    } satisfies PoliticianListMeta,
  };
}

async function getPoliticianFacetsFromPostgres() {
  const pool = getPgPool();
  const [partiesResult, statesResult] = await Promise.all([
    pool.query<{ value: string }>(
      `
        SELECT DISTINCT party_acronym as value
        FROM politicians
        WHERE party_acronym IS NOT NULL AND party_acronym <> ''
        ORDER BY party_acronym ASC
      `,
    ),
    pool.query<{ value: string }>(
      `
        SELECT DISTINCT state as value
        FROM politicians
        WHERE state IS NOT NULL AND state <> ''
        ORDER BY state ASC
      `,
    ),
  ]);

  return {
    parties: partiesResult.rows.map((row) => row.value),
    states: statesResult.rows.map((row) => row.value),
  };
}

async function getPoliticianBySlugFromPostgres(
  slug: string,
): Promise<PoliticianDetailResponse | null> {
  const pool = getPgPool();
  const result = await pool.query<PgPoliticianRow>(
    `
      SELECT
        id,
        slug,
        display_name,
        full_name,
        office_title,
        party_acronym,
        party_name,
        state,
        region,
        source_house,
        photo_url,
        score_risco,
        nivel_risco,
        ideologia,
        resumo,
        email,
        website,
        source_url,
        updated_at,
        detail_json
      FROM politicians
      WHERE slug = $1
      LIMIT 1
    `,
    [slug],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const detail = (row.detail_json || {}) as PoliticianProfileDetail;

  return {
    id: row.id,
    slug: row.slug,
    nome: row.display_name || row.full_name || row.slug,
    nomeCompleto: row.full_name,
    cargo: row.office_title || "Nao informado",
    partido: row.party_acronym,
    partidoNome: row.party_name,
    estado: row.state,
    regiao: row.region,
    casa: row.source_house || "desconhecida",
    fotoUrl: row.photo_url,
    email: row.email,
    site: row.website,
    fonteUrl: row.source_url || null,
    statusAtual: null,
    scoreRisco: toNumber(row.score_risco, 0),
    nivelRisco: row.nivel_risco || "indefinido",
    ideologiaEstimada: row.ideologia || "indefinida",
    resumo: row.resumo || "",
    atualizadoEm: toIsoString(row.updated_at),
    detalhe: detail,
  };
}

export async function listPoliticians(filters: PoliticianListFilters) {
  if (!canTryPostgresRead() || filters.activeOnly) {
    throw new Error("PostgreSQL-only mode ativo: listPoliticians indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = listCacheKey(version, filters);
    const cached = await getJsonCache<Awaited<ReturnType<typeof listPoliticiansFromPostgres>>>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await listPoliticiansFromPostgres(filters);
    adapterPgReadState = "available";
    await setJsonCache(cacheKey, result, LIST_CACHE_TTL_SECONDS);
    return result;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback listPoliticians -> sqlite", error);
    adapterPgReadState = "unavailable";
    throw error;
  }
}

export async function getPoliticianFacets() {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianFacets indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = facetsCacheKey(version);
    const cached = await getJsonCache<Awaited<ReturnType<typeof getPoliticianFacetsFromPostgres>>>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await getPoliticianFacetsFromPostgres();
    adapterPgReadState = "available";
    await setJsonCache(cacheKey, result, FACETS_CACHE_TTL_SECONDS);
    return result;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianFacets -> sqlite", error);
    adapterPgReadState = "unavailable";
    throw error;
  }
}

export async function getPoliticianBySlug(
  slug: string,
  options?: { enrich?: "default" | "full" },
): Promise<PoliticianDetailResponse | null> {
  if (!canTryPostgresRead() || options?.enrich === "full") {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianBySlug indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = detailCacheKey(version, slug);
    const cached = await getJsonCache<PoliticianDetailResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const fromPg = await getPoliticianBySlugFromPostgres(slug);
    adapterPgReadState = "available";
    if (fromPg) {
      await setJsonCache(cacheKey, fromPg, DETAIL_CACHE_TTL_SECONDS);
      return fromPg;
    }

    return null;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianBySlug -> sqlite", error);
    adapterPgReadState = "unavailable";
    throw error;
  }
}

export async function getPoliticianEntityResolution(
  query: string,
): Promise<PoliticianEntityResolutionResponse> {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianEntityResolution indisponivel sem leitura no PostgreSQL");
  }

  const normalized = query.trim();
  if (!normalized) {
    return {
      query_original: query,
      nome_encontrado: null,
      aliases: [],
      cargo: null,
      fonte_principal: null,
      fontes_secundarias: [],
      confidence: 0,
      metodo: "google",
      slug: null,
    };
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = resolverCacheKey(version, normalized);
    const cached = await getJsonCache<PoliticianEntityResolutionResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const pool = getPgPool();
    const result = await pool.query<
      Pick<PgPoliticianRow, "slug" | "display_name" | "full_name" | "office_title" | "source_url">
    >(
      `
        SELECT slug, display_name, full_name, office_title, source_url
        FROM politicians
        WHERE
          display_name ILIKE $1
          OR full_name ILIKE $1
          OR slug ILIKE $1
        ORDER BY
          CASE
            WHEN lower(display_name) = lower($2) THEN 0
            WHEN lower(full_name) = lower($2) THEN 1
            WHEN lower(display_name) LIKE lower($2 || '%') THEN 2
            WHEN lower(full_name) LIKE lower($2 || '%') THEN 3
            ELSE 4
          END,
          display_name ASC NULLS LAST
        LIMIT 1
      `,
      [`%${normalized}%`, normalized],
    );

    const row = result.rows[0];
    adapterPgReadState = "available";
    if (!row) {
      return {
        query_original: query,
        nome_encontrado: null,
        aliases: [],
        cargo: null,
        fonte_principal: null,
        fontes_secundarias: [],
        confidence: 0,
        metodo: "google",
        slug: null,
      };
    }

    const payload: PoliticianEntityResolutionResponse = {
      query_original: query,
      nome_encontrado: row.display_name || row.full_name || null,
      aliases: row.full_name && row.display_name && row.full_name !== row.display_name ? [row.full_name] : [],
      cargo: row.office_title || null,
      fonte_principal: row.source_url || null,
      fontes_secundarias: row.source_url ? [row.source_url] : [],
      confidence: 0.9,
      metodo: "exata",
      slug: row.slug,
    };

    await setJsonCache(cacheKey, payload, RESOLVER_CACHE_TTL_SECONDS);
    return payload;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianEntityResolution -> sqlite", error);
    adapterPgReadState = "unavailable";
    throw error;
  }
}

export async function getPoliticianPhotoUrlBySlug(slug: string): Promise<string | null> {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianPhotoUrlBySlug indisponivel sem leitura no PostgreSQL");
  }

  try {
    const pool = getPgPool();
    const result = await pool.query<{ photo_url: string | null }>(
      `SELECT photo_url FROM politicians WHERE slug = $1 LIMIT 1`,
      [slug],
    );

    const photoUrl = result.rows[0]?.photo_url || null;
    adapterPgReadState = "available";
    if (photoUrl) {
      return photoUrl;
    }

    return null;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianPhotoUrlBySlug -> sqlite", error);
    adapterPgReadState = "unavailable";
    throw error;
  }
}
