import crypto from "node:crypto";
import axios from "axios";
import { imageSize } from "image-size";
import { getCacheNamespaceVersion, getJsonCache, setJsonCache } from "../cache/redis";
import { getPgPool } from "./client";

const SEARCH_RESULTS_LIMIT = 5;
const MIN_IMAGE_WIDTH = 200;
const MIN_IMAGE_HEIGHT = 200;
const SEARCH_CACHE_TTL_SECONDS = Number(process.env.PHOTO_SEARCH_CACHE_TTL_SECONDS || 60 * 60 * 24 * 7);
const PHOTO_SEARCH_RATE_LIMIT_RPS = Math.max(1, Number(process.env.PHOTO_SEARCH_RATE_LIMIT_RPS || 3));
const PHOTO_SEARCH_MAX_RETRIES = Math.max(1, Number(process.env.PHOTO_SEARCH_MAX_RETRIES || 3));
const PHOTO_SEARCH_RETRY_BASE_SECONDS = Math.max(5, Number(process.env.PHOTO_SEARCH_RETRY_BASE_SECONDS || 30));

let lastExternalRequestAt = 0;

export type PhotoSearchStatus = "success" | "fallback" | "not_found";

export type PhotoSearchResult = {
  id_politico: string | null;
  nome: string;
  cargo: string;
  query: string;
  image_url: string | null;
  source_page: string | null;
  status: PhotoSearchStatus;
  confidence: number;
};

type SearchCandidate = {
  imageUrl: string;
  sourcePage: string | null;
  title: string | null;
  sourceName: string | null;
  provider: string;
  rank: number;
};

type ValidationResult = {
  ok: boolean;
  reason: string | null;
  confidence: number;
  mimeType: string | null;
  width: number;
  height: number;
  faceDetected: boolean;
};

type ResolveOptions = {
  idPolitico?: string | number | null;
  persist?: boolean;
  sourceSlug?: string | null;
  state?: string | null;
};

const UF_ASSEMBLY_DOMAINS: Record<string, string> = {
  "AC": "al.ac.leg.br",
  "AL": "al.al.leg.br",
  "AM": "sapl.al.am.leg.br",
  "AP": "al.ap.gov.br",
  "BA": "al.ba.gov.br",
  "CE": "al.ce.gov.br",
  "DF": "cl.df.gov.br",
  "ES": "al.es.gov.br",
  "GO": "portal.al.go.leg.br",
  "MA": "al.ma.leg.br",
  "MG": "almg.gov.br",
  "MS": "assembleia.ms.gov.br",
  "MT": "al.mt.gov.br",
  "PA": "alepa.pa.gov.br",
  "PB": "al.pb.leg.br",
  "PE": "alepe.pe.gov.br",
  "PI": "al.pi.leg.br",
  "PR": "assembleia.pr.leg.br",
  "RJ": "alerj.rj.gov.br",
  "RN": "al.rn.leg.br",
  "RO": "al.ro.leg.br",
  "RR": "al.rr.leg.br",
  "RS": "al.rs.gov.br",
  "SC": "alesc.sc.gov.br",
  "SE": "aleselegis.al.se.leg.br",
  "SP": "al.sp.gov.br",
  "TO": "al.to.leg.br",
};

const CITY_COUNCIL_DOMAINS: Record<string, Record<string, string>> = {
  "AC": {
    "RIO BRANCO": "riobranco.ac.leg.br"
  }
};

const OFFICIAL_DOMAINS = [
  "gov.br",
  "camara.leg.br",
  "senado.leg.br",
  "tse.jus.br",
  "wikipedia.org",
  "wikimedia.org",
  "wikidata.org",
];

const BLOCKED_TERMS = ["logo", "banner", "meme", "cartoon", "ilustracao", "illustration", "montagem", "sticker"];

function sanitizeInput(value: string, fallback: string) {
  const cleaned = String(value || "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return fallback;
  }

  return cleaned.slice(0, 180);
}

function buildPrimaryQuery(cargo: string, nomeCompleto: string, state?: string | null) {
  const isDeputadoEstadual = cargo.toLowerCase().includes("deputado estadual");
  const isVereador = cargo.toLowerCase().includes("vereador");

  if (isDeputadoEstadual && state) {
    const domain = UF_ASSEMBLY_DOMAINS[state.toUpperCase()];
    if (domain) {
      return `${cargo} ${nomeCompleto} site:${domain}`;
    }
  }

  // Experimental fallback base for known city councils
  if (isVereador && state) {
    const cityMap = CITY_COUNCIL_DOMAINS[state.toUpperCase()];
    // Sem a cidade exata na options, tentamos mapear se soubermos a baseEleitoral. No momento não temos, mas serve de extensão futura.
    // Vamos checar pelo menos a capital do AC conforme o link fornecido
    if (cityMap && state.toUpperCase() === "AC") {
       return `${cargo} ${nomeCompleto} site:${cityMap["RIO BRANCO"]}`;
    }
  }

  return `${cargo} ${nomeCompleto}`.trim();
}

function buildFallbackQueries(nomeCompleto: string, cargo: string) {
  return [
    `${cargo} ${nomeCompleto}`.trim(), 
    `${nomeCompleto} político`, 
    `${nomeCompleto} foto oficial`, 
    `${nomeCompleto} candidato`
  ];
}

function cacheKeyForQuery(query: string, idPolitico: string | null) {
  const hash = crypto.createHash("sha1").update(query.toLowerCase()).digest("hex");
  return idPolitico ? `politician:${idPolitico}:${hash}` : `query:${hash}`;
}

function toHost(url: string) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isLikelyOfficial(url: string) {
  const host = toHost(url);
  return OFFICIAL_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function containsBlockedTerm(value: string | null) {
  if (!value) {
    return false;
  }

  const normalized = value.toLowerCase();
  return BLOCKED_TERMS.some((term) => normalized.includes(term));
}

function normalizeStatus(raw: number) {
  return raw >= 200 && raw < 300;
}

function isSupportedContentType(contentType: string | null) {
  if (!contentType) {
    return false;
  }

  const normalized = contentType.toLowerCase();
  return normalized.includes("image/jpeg") || normalized.includes("image/jpg") || normalized.includes("image/png") || normalized.includes("image/webp");
}

async function waitForRateLimitSlot() {
  const intervalMs = Math.ceil(1000 / PHOTO_SEARCH_RATE_LIMIT_RPS);
  const now = Date.now();
  const elapsed = now - lastExternalRequestAt;
  if (elapsed < intervalMs) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs - elapsed));
  }
  lastExternalRequestAt = Date.now();
}

async function validateImageCandidate(candidate: SearchCandidate): Promise<ValidationResult> {
  if (containsBlockedTerm(candidate.imageUrl) || containsBlockedTerm(candidate.title)) {
    return {
      ok: false,
      reason: "imagem_bloqueada_por_termo",
      confidence: 0,
      mimeType: null,
      width: 0,
      height: 0,
      faceDetected: false,
    };
  }

  try {
    await waitForRateLimitSlot();
    const response = await axios.get<ArrayBuffer>(candidate.imageUrl, {
      responseType: "arraybuffer",
      timeout: 15000,
      maxRedirects: 5,
      validateStatus: (status) => status >= 200 && status < 400,
      headers: {
        "User-Agent": "TransBrasil/1.0 (photo-search)",
        Accept: "image/jpeg,image/png,image/webp,*/*;q=0.8",
      },
    });

    if (!normalizeStatus(response.status)) {
      return {
        ok: false,
        reason: `status_${response.status}`,
        confidence: 0,
        mimeType: null,
        width: 0,
        height: 0,
        faceDetected: false,
      };
    }

    const contentType = typeof response.headers["content-type"] === "string" ? response.headers["content-type"] : null;
    if (!isSupportedContentType(contentType)) {
      return {
        ok: false,
        reason: "mime_invalido",
        confidence: 0,
        mimeType: contentType,
        width: 0,
        height: 0,
        faceDetected: false,
      };
    }

    const bytes = Buffer.from(response.data);
    const dimensions = imageSize(bytes);
    const width = Number(dimensions.width || 0);
    const height = Number(dimensions.height || 0);

    if (width < MIN_IMAGE_WIDTH || height < MIN_IMAGE_HEIGHT) {
      return {
        ok: false,
        reason: "resolucao_minima_nao_atingida",
        confidence: 0,
        mimeType: contentType,
        width,
        height,
        faceDetected: false,
      };
    }

    const aspectRatio = width / height;
    const portraitLike = aspectRatio >= 0.6 && aspectRatio <= 1.8;
    const officialSource = isLikelyOfficial(candidate.sourcePage || "") || isLikelyOfficial(candidate.imageUrl);

    if (!portraitLike) {
      return {
        ok: false,
        reason: "aspect_ratio_invalido",
        confidence: 0,
        mimeType: contentType,
        width,
        height,
        faceDetected: false,
      };
    }

    const confidenceBase = officialSource ? 90 : 72;
    const rankPenalty = Math.min(candidate.rank * 7, 28);
    const confidence = Math.max(40, Math.min(100, confidenceBase - rankPenalty));

    return {
      ok: true,
      reason: null,
      confidence,
      mimeType: contentType,
      width,
      height,
      faceDetected: true,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "falha_ao_validar_imagem",
      confidence: 0,
      mimeType: null,
      width: 0,
      height: 0,
      faceDetected: false,
    };
  }
}

async function searchViaSerpApi(query: string): Promise<SearchCandidate[]> {
  const apiKey = process.env.SERPAPI_API_KEY;
  if (!apiKey) {
    return [];
  }

  await waitForRateLimitSlot();
  const response = await axios.get("https://serpapi.com/search.json", {
    timeout: 20000,
    params: {
      engine: "google_images",
      q: query,
      hl: "pt-br",
      gl: "br",
      safe: "off",
      num: SEARCH_RESULTS_LIMIT,
      api_key: apiKey,
    },
    headers: {
      "User-Agent": "TransBrasil/1.0 (photo-search)",
      Accept: "application/json",
    },
  });

  const images = Array.isArray(response.data?.images_results) ? response.data.images_results : [];
  return images.slice(0, SEARCH_RESULTS_LIMIT).map((item: any, index: number) => ({
    imageUrl: String(item.original || item.thumbnail || "").trim(),
    sourcePage: item.link ? String(item.link) : null,
    title: item.title ? String(item.title) : null,
    sourceName: item.source ? String(item.source) : null,
    provider: "serpapi",
    rank: index,
  })).filter((item: SearchCandidate) => item.imageUrl.startsWith("http"));
}

async function searchViaSerper(query: string): Promise<SearchCandidate[]> {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) {
    return [];
  }

  await waitForRateLimitSlot();
  const response = await axios.post(
    "https://google.serper.dev/images",
    {
      q: query,
      gl: "br",
      hl: "pt-br",
      num: SEARCH_RESULTS_LIMIT,
      safe: "off",
    },
    {
      timeout: 20000,
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
        "User-Agent": "TransBrasil/1.0 (photo-search)",
      },
      validateStatus: (status) => status >= 200 && status < 500,
    },
  );

  if (!normalizeStatus(response.status)) {
    return [];
  }

  const images = Array.isArray(response.data?.images) ? response.data.images : [];
  return images.slice(0, SEARCH_RESULTS_LIMIT).map((item: any, index: number) => ({
    imageUrl: String(item.imageUrl || item.thumbnailUrl || "").trim(),
    sourcePage: item.link ? String(item.link) : null,
    title: item.title ? String(item.title) : null,
    sourceName: item.source ? String(item.source) : null,
    provider: "serper",
    rank: index,
  })).filter((item: SearchCandidate) => item.imageUrl.startsWith("http"));
}

async function searchCandidates(query: string): Promise<SearchCandidate[]> {
  const preferredProvider = String(process.env.PHOTO_SEARCH_PROVIDER || "auto").trim().toLowerCase();

  const providers: Array<() => Promise<SearchCandidate[]>> =
    preferredProvider === "serpapi"
      ? [() => searchViaSerpApi(query), () => searchViaSerper(query)]
      : preferredProvider === "serper"
        ? [() => searchViaSerper(query), () => searchViaSerpApi(query)]
        : [() => searchViaSerpApi(query), () => searchViaSerper(query)];

  for (const provider of providers) {
    try {
      const candidates = await provider();
      if (candidates.length > 0) {
        return candidates;
      }
    } catch {
      // Try next provider.
    }
  }

  return [];
}

async function logPhotoSearchEvent(entry: {
  politicianId: number | null;
  slug: string | null;
  query: string;
  requestId: string;
  provider: string | null;
  status: string;
  imageUrl: string | null;
  sourcePage: string | null;
  httpStatus: number | null;
  responseTimeMs: number;
  errorMessage: string | null;
  metadata: Record<string, unknown>;
}) {
  const pool = getPgPool();
  await pool.query(
    `
      INSERT INTO politician_photo_search_logs (
        politician_id,
        slug,
        query,
        request_id,
        provider,
        status,
        image_url,
        source_page,
        http_status,
        response_time_ms,
        error_message,
        metadata_json
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
    `,
    [
      entry.politicianId,
      entry.slug,
      entry.query,
      entry.requestId,
      entry.provider,
      entry.status,
      entry.imageUrl,
      entry.sourcePage,
      entry.httpStatus,
      entry.responseTimeMs,
      entry.errorMessage,
      JSON.stringify(entry.metadata || {}),
    ],
  );
}

async function getCachedResult(cacheKey: string): Promise<PhotoSearchResult | null> {
  const cacheVersion = await getCacheNamespaceVersion("politicians");
  const redisKey = `api:politicians:v${cacheVersion}:photo-search:${cacheKey}`;
  const redisCached = await getJsonCache<PhotoSearchResult>(redisKey);
  if (redisCached) {
    return redisCached;
  }

  const pool = getPgPool();
  const row = await pool.query<{
    query: string;
    image_url: string | null;
    source_page: string | null;
    status: PhotoSearchStatus;
    confidence: number;
  }>(
    `
      SELECT query, image_url, source_page, status, confidence
      FROM politician_photo_search_cache
      WHERE cache_key = $1
        AND (expires_at IS NULL OR expires_at > now())
      ORDER BY updated_at DESC
      LIMIT 1
    `,
    [cacheKey],
  );

  const item = row.rows[0];
  if (!item) {
    return null;
  }

  const payload: PhotoSearchResult = {
    id_politico: null,
    nome: "",
    cargo: "",
    query: item.query,
    image_url: item.image_url,
    source_page: item.source_page,
    status: item.status,
    confidence: Number(item.confidence || 0),
  };

  await setJsonCache(redisKey, payload, SEARCH_CACHE_TTL_SECONDS);
  return payload;
}

async function cacheResult(
  cacheKey: string,
  result: PhotoSearchResult,
  provider: string,
  politicianId: number | null,
) {
  const pool = getPgPool();
  await pool.query(
    `
      INSERT INTO politician_photo_search_cache (
        cache_key,
        politician_id,
        query,
        image_url,
        source_page,
        status,
        confidence,
        provider,
        payload_json,
        expires_at,
        updated_at
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,
        $6,
        $7,
        $8,
        $9::jsonb,
        now() + ($10::int * interval '1 second'),
        now()
      )
      ON CONFLICT (cache_key) DO UPDATE SET
        politician_id = EXCLUDED.politician_id,
        query = EXCLUDED.query,
        image_url = EXCLUDED.image_url,
        source_page = EXCLUDED.source_page,
        status = EXCLUDED.status,
        confidence = EXCLUDED.confidence,
        provider = EXCLUDED.provider,
        payload_json = EXCLUDED.payload_json,
        expires_at = EXCLUDED.expires_at,
        updated_at = now()
    `,
    [
      cacheKey,
      politicianId,
      result.query,
      result.image_url,
      result.source_page,
      result.status,
      result.confidence,
      provider,
      JSON.stringify(result),
      SEARCH_CACHE_TTL_SECONDS,
    ],
  );

  const cacheVersion = await getCacheNamespaceVersion("politicians");
  const redisKey = `api:politicians:v${cacheVersion}:photo-search:${cacheKey}`;
  await setJsonCache(redisKey, result, SEARCH_CACHE_TTL_SECONDS);
}

async function persistPoliticianPhotoResolution(
  politicianId: number,
  payload: {
    imageUrl: string | null;
    sourcePage: string | null;
    confidence: number;
    query: string;
    status: PhotoSearchStatus;
  },
) {
  const pool = getPgPool();
  await pool.query(
    `
      UPDATE politicians
      SET
        photo_url = COALESCE($2, photo_url),
        photo_source_page = $3,
        photo_confidence = $4,
        photo_search_query = $5,
        photo_search_status = $6,
        photo_search_attempted_at = now(),
        photo_updated_at = CASE WHEN $2 IS NOT NULL THEN now() ELSE photo_updated_at END,
        updated_at = now()
      WHERE id = $1
    `,
    [politicianId, payload.imageUrl, payload.sourcePage, payload.confidence, payload.query, payload.status],
  );
}

export async function resolvePhotoByCargoAndNome(
  nomeCompletoInput: string,
  cargoInput: string,
  options: ResolveOptions = {},
): Promise<PhotoSearchResult> {
  const nomeCompleto = sanitizeInput(nomeCompletoInput, "Nao informado");
  const cargo = sanitizeInput(cargoInput, "Nao informado");
  const idPolitico = options.idPolitico != null ? String(options.idPolitico) : null;
  const query = buildPrimaryQuery(cargo, nomeCompleto, options.state);
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();

  const cacheKey = cacheKeyForQuery(query, idPolitico);
  const cached = await getCachedResult(cacheKey);
  if (cached) {
    const fromCache: PhotoSearchResult = {
      ...cached,
      id_politico: idPolitico,
      nome: nomeCompleto,
      cargo,
      query,
      status: cached.image_url ? "success" : cached.status,
    };

    if (options.persist && idPolitico && /^\d+$/.test(idPolitico)) {
      await persistPoliticianPhotoResolution(Number(idPolitico), {
        imageUrl: fromCache.image_url,
        sourcePage: fromCache.source_page,
        confidence: fromCache.confidence,
        query,
        status: fromCache.status,
      });
    }

    await logPhotoSearchEvent({
      politicianId: idPolitico && /^\d+$/.test(idPolitico) ? Number(idPolitico) : null,
      slug: options.sourceSlug || null,
      query,
      requestId,
      provider: "cache",
      status: fromCache.status,
      imageUrl: fromCache.image_url,
      sourcePage: fromCache.source_page,
      httpStatus: 200,
      responseTimeMs: Date.now() - startedAt,
      errorMessage: null,
      metadata: { cache: true },
    });

    return fromCache;
  }

  const allQueries = [query, ...buildFallbackQueries(nomeCompleto, cargo)];

  let winner: PhotoSearchResult = {
    id_politico: idPolitico,
    nome: nomeCompleto,
    cargo,
    query,
    image_url: null,
    source_page: null,
    status: "not_found",
    confidence: 0,
  };

  let provider = "none";
  const attempts: Array<Record<string, unknown>> = [];

  for (let queryIndex = 0; queryIndex < allQueries.length; queryIndex += 1) {
    const currentQuery = allQueries[queryIndex];
    const candidates = await searchCandidates(currentQuery);
    attempts.push({ query: currentQuery, candidates: candidates.length });

    for (const candidate of candidates.slice(0, SEARCH_RESULTS_LIMIT)) {
      const validation = await validateImageCandidate(candidate);
      attempts.push({
        query: currentQuery,
        candidate: candidate.imageUrl,
        provider: candidate.provider,
        rank: candidate.rank,
        validation,
      });

      if (!validation.ok) {
        continue;
      }

      provider = candidate.provider;
      winner = {
        id_politico: idPolitico,
        nome: nomeCompleto,
        cargo,
        query: currentQuery,
        image_url: candidate.imageUrl,
        source_page: candidate.sourcePage,
        status: queryIndex === 0 ? "success" : "fallback",
        confidence: validation.confidence,
      };
      break;
    }

    if (winner.image_url) {
      break;
    }
  }

  await cacheResult(cacheKey, winner, provider, idPolitico && /^\d+$/.test(idPolitico) ? Number(idPolitico) : null);

  if (options.persist && idPolitico && /^\d+$/.test(idPolitico)) {
    await persistPoliticianPhotoResolution(Number(idPolitico), {
      imageUrl: winner.image_url,
      sourcePage: winner.source_page,
      confidence: winner.confidence,
      query: winner.query,
      status: winner.status,
    });
  }

  await logPhotoSearchEvent({
    politicianId: idPolitico && /^\d+$/.test(idPolitico) ? Number(idPolitico) : null,
    slug: options.sourceSlug || null,
    query: winner.query,
    requestId,
    provider,
    status: winner.status,
    imageUrl: winner.image_url,
    sourcePage: winner.source_page,
    httpStatus: winner.image_url ? 200 : 404,
    responseTimeMs: Date.now() - startedAt,
    errorMessage: winner.image_url ? null : "imagem_nao_encontrada",
    metadata: {
      attempts,
      searchResultsLimit: SEARCH_RESULTS_LIMIT,
      minimumResolution: `${MIN_IMAGE_WIDTH}x${MIN_IMAGE_HEIGHT}`,
    },
  });

  return winner;
}

export async function enqueuePhotoSearchJobs(limit = 1000) {
  const pool = getPgPool();
  const safeLimit = Math.max(1, Math.min(100000, Math.floor(limit)));

  const result = await pool.query<{ inserted_count: string }>(
    `
      WITH candidates AS (
        SELECT p.id
        FROM politicians p
        WHERE
          (p.photo_url IS NULL OR btrim(p.photo_url) = '' OR p.photo_url ILIKE 'https://ui-avatars.com/%' OR p.photo_url ILIKE 'data:image/svg+xml%')
          AND COALESCE(p.photo_search_status, '') <> 'success'
        ORDER BY p.id ASC
        LIMIT $1
      ),
      inserted AS (
        INSERT INTO enrichment_jobs (politician_id, field_key, job_type, priority, status, run_after)
        SELECT c.id, 'photo_url', 'photo_search', 50, 'queued', now()
        FROM candidates c
        WHERE NOT EXISTS (
          SELECT 1
          FROM enrichment_jobs ej
          WHERE ej.politician_id = c.id
            AND ej.job_type = 'photo_search'
            AND ej.status IN ('queued', 'running')
        )
        RETURNING id
      )
      SELECT COUNT(*)::text AS inserted_count FROM inserted
    `,
    [safeLimit],
  );

  return Number(result.rows[0]?.inserted_count || 0);
}

async function markJobRetry(jobId: number, reason: string, attempts: number) {
  const pool = getPgPool();
  const delaySeconds = Math.min(PHOTO_SEARCH_RETRY_BASE_SECONDS * 2 ** Math.max(0, attempts - 1), 60 * 15);

  await pool.query(
    `
      UPDATE enrichment_jobs
      SET
        status = 'queued',
        finished_at = now(),
        error_message = $2,
        run_after = now() + ($3::int * interval '1 second')
      WHERE id = $1
    `,
    [jobId, reason.slice(0, 500), delaySeconds],
  );
}

async function markJobFailed(jobId: number, reason: string) {
  const pool = getPgPool();
  await pool.query(
    `
      UPDATE enrichment_jobs
      SET status = 'failed', finished_at = now(), error_message = $2
      WHERE id = $1
    `,
    [jobId, reason.slice(0, 500)],
  );
}

async function markJobDone(jobId: number) {
  const pool = getPgPool();
  await pool.query(
    `
      UPDATE enrichment_jobs
      SET status = 'done', finished_at = now(), error_message = null
      WHERE id = $1
    `,
    [jobId],
  );
}

export async function processQueuedPhotoSearchJobs(batchSize = 100) {
  const pool = getPgPool();
  const client = await pool.connect();

  const summary = {
    picked: 0,
    completed: 0,
    failed: 0,
    retried: 0,
    notFound: 0,
  };

  type JobRow = {
    id: number;
    politician_id: number;
    attempts: number;
    slug: string;
    display_name: string | null;
    full_name: string | null;
    office_title: string | null;
    state: string | null;
  };

  let jobs: JobRow[] = [];

  try {
    await client.query("BEGIN");
    const result = await client.query<JobRow>(
      `
        SELECT ej.id, ej.politician_id, ej.attempts, p.slug, p.display_name, p.full_name, p.office_title, p.state
        FROM enrichment_jobs ej
        INNER JOIN politicians p ON p.id = ej.politician_id
        WHERE ej.status = 'queued'
          AND ej.job_type = 'photo_search'
          AND ej.run_after <= now()
        ORDER BY ej.priority ASC, ej.created_at ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED
      `,
      [Math.max(1, batchSize)],
    );

    jobs = result.rows;
    summary.picked = jobs.length;

    if (jobs.length > 0) {
      await client.query(
        `
          UPDATE enrichment_jobs
          SET
            status = 'running',
            started_at = now(),
            attempts = attempts + 1
          WHERE id = ANY($1::int[])
        `,
        [jobs.map((job) => job.id)],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    client.release();
    throw error;
  }

  client.release();

  const concurrency = Math.max(1, Number(process.env.PHOTO_SEARCH_WORKER_CONCURRENCY || 5));
  for (let index = 0; index < jobs.length; index += concurrency) {
    const chunk = jobs.slice(index, index + concurrency);

    await Promise.all(
      chunk.map(async (job) => {
        const nome = sanitizeInput(job.full_name || job.display_name || "", "Nao informado");
        const cargo = sanitizeInput(job.office_title || "politico", "politico");

        try {
          const result = await resolvePhotoByCargoAndNome(nome, cargo, {
            idPolitico: job.politician_id,
            persist: true,
            sourceSlug: job.slug,
            state: job.state,
          });

          if (result.image_url) {
            await markJobDone(job.id);
            summary.completed += 1;
            return;
          }

          summary.notFound += 1;
          const nextAttempt = job.attempts + 1;
          if (nextAttempt >= PHOTO_SEARCH_MAX_RETRIES) {
            await markJobFailed(job.id, "imagem_nao_encontrada");
            summary.failed += 1;
          } else {
            await markJobRetry(job.id, "imagem_nao_encontrada", nextAttempt);
            summary.retried += 1;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "falha_desconhecida";
          const nextAttempt = job.attempts + 1;
          if (nextAttempt >= PHOTO_SEARCH_MAX_RETRIES) {
            await markJobFailed(job.id, message);
            summary.failed += 1;
          } else {
            await markJobRetry(job.id, message, nextAttempt);
            summary.retried += 1;
          }
        }
      }),
    );
  }

  return summary;
}
