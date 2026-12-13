import {
  ElectedOfficeCoverageResponse,
  PoliticianDetailResponse,
  PoliticianProfileInitialResponse,
  PoliticianProfileSectionsResponse,
  PoliticianListItem,
  PoliticianListMeta,
} from "@shared/api";

export type PoliticianListResponse = {
  items: PoliticianListItem[];
  meta: PoliticianListMeta;
  facets: {
    parties: string[];
    states: string[];
  };
};

type CacheEntry<T> = {
  expiresAt: number;
  value?: T;
  promise?: Promise<T>;
};

const LIST_CACHE_MS = 60 * 1000;
const DETAIL_CACHE_MS = 5 * 60 * 1000;
const COVERAGE_CACHE_MS = 10 * 60 * 1000;
const listCache = new Map<string, CacheEntry<PoliticianListResponse>>();
const detailCache = new Map<string, CacheEntry<PoliticianDetailResponse>>();
const initialCache = new Map<string, CacheEntry<PoliticianProfileInitialResponse>>();
const sectionsCache = new Map<string, CacheEntry<PoliticianProfileSectionsResponse>>();
let coverageCache: CacheEntry<ElectedOfficeCoverageResponse> | undefined;

async function sleep(ms: number) {
  await new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Timeout explícito por tentativa: nenhuma tela fica em "carregando" eterno. */
export const POLITICIANS_FETCH_TIMEOUT_MS = 20_000;

async function fetchJson<T>(url: string, signal?: AbortSignal, retries = 1): Promise<T> {
  try {
    const timeoutSignal = AbortSignal.timeout(POLITICIANS_FETCH_TIMEOUT_MS);
    const response = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
    });
    if (!response.ok) {
      throw new Error(`Falha ao carregar ${url}`);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (signal?.aborted || retries <= 0) {
      throw error;
    }

    await sleep(250);
    return fetchJson<T>(url, signal, retries - 1);
  }
}

async function fetchJsonWithCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  url: string,
  ttlMs: number,
  signal?: AbortSignal,
  force = false,
) {
  const cached = cache.get(key);
  if (!force && cached?.value && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  if (!force && cached?.promise) {
    return cached.promise;
  }

  const promise = fetchJson<T>(url, signal).then((data) => {
    cache.set(key, {
      expiresAt: Date.now() + ttlMs,
      value: data,
    });
    return data;
  });

  cache.set(key, {
    expiresAt: Date.now() + ttlMs,
    promise,
  });

  try {
    return await promise;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

export function buildPoliticiansListUrl(params: URLSearchParams) {
  return `/api/politicos?${params.toString()}`;
}

export async function fetchPoliticiansList(params: URLSearchParams, signal?: AbortSignal) {
  const key = params.toString();
  return fetchJsonWithCache<PoliticianListResponse>(
    listCache,
    key,
    buildPoliticiansListUrl(params),
    LIST_CACHE_MS,
    signal,
  );
}

export function prefetchPoliticiansList(params: URLSearchParams) {
  void fetchPoliticiansList(params).catch(() => undefined);
}

export async function fetchPoliticianDetail(
  slug: string,
  options?: {
    signal?: AbortSignal;
    enrich?: "default" | "full";
    /** Ignora o cache local (ex.: "tentar de novo" das notícias do perfil). */
    force?: boolean;
  },
) {
  const enrich = options?.enrich ?? "default";
  const key = `${enrich}:${slug}`;
  const url =
    enrich === "full" ? `/api/politicos/${slug}?enrich=full` : `/api/politicos/${slug}`;

  return fetchJsonWithCache<PoliticianDetailResponse>(
    detailCache,
    key,
    url,
    DETAIL_CACHE_MS,
    options?.signal,
    options?.force ?? false,
  );
}

export async function fetchPoliticianInitial(slug: string, signal?: AbortSignal) {
  return fetchJsonWithCache<PoliticianProfileInitialResponse>(
    initialCache,
    slug,
    `/api/politicos/${slug}/initial`,
    DETAIL_CACHE_MS,
    signal,
  );
}

export async function fetchPoliticianSections(slug: string, signal?: AbortSignal) {
  return fetchJsonWithCache<PoliticianProfileSectionsResponse>(
    sectionsCache,
    slug,
    `/api/politicos/${slug}/sections`,
    DETAIL_CACHE_MS,
    signal,
  );
}

export function prefetchPoliticianDetail(slug: string) {
  void fetchPoliticianDetail(slug, { enrich: "default" }).catch(() => undefined);
}

export function prefetchPoliticianPhoto(slug: string, fotoUrl: string | null, updatedAt?: string) {
  const imageUrl = slug ? `/api/politicos/${slug}/foto${updatedAt ? `?v=${encodeURIComponent(updatedAt)}` : ""}` : null;
  if (!imageUrl) return;
  const image = new Image();
  image.decoding = "async";
  image.src = imageUrl;
}

export async function fetchCoverage(signal?: AbortSignal) {
  if (coverageCache?.value && coverageCache.expiresAt > Date.now()) {
    return coverageCache.value;
  }

  if (coverageCache?.promise) {
    return coverageCache.promise;
  }

  const promise = fetchJson<ElectedOfficeCoverageResponse>(
    "/api/politicos/cobertura-exercicio",
    signal,
  ).then((data) => {
    coverageCache = {
      expiresAt: Date.now() + COVERAGE_CACHE_MS,
      value: data,
    };
    return data;
  });

  coverageCache = {
    expiresAt: Date.now() + COVERAGE_CACHE_MS,
    promise,
  };

  try {
    return await promise;
  } catch (error) {
    coverageCache = undefined;
    throw error;
  }
}
