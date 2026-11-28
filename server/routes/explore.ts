import { RequestHandler } from "express";
import type { ExploreFilterState } from "@shared/api";
import { exploreSearchService } from "../explore/exploreSearchService";
import { getCacheNamespaceVersion, getJsonCache, setJsonCache } from "../cache/redis";

const EXPLORE_RESULTS_TTL_SECONDS = Number(process.env.REDIS_EXPLORE_RESULTS_TTL_SECONDS || 30);
const EXPLORE_SUGGESTIONS_TTL_SECONDS = Number(
  process.env.REDIS_EXPLORE_SUGGESTIONS_TTL_SECONDS || 45,
);

function cacheKey(prefix: string, namespaceVersion: string, rawQuery: Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(rawQuery)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, String(item));
      }
    } else {
      params.set(key, String(value));
    }
  }
  return `${prefix}:v${namespaceVersion}:${params.toString()}`;
}

function parseNumber(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseFilters(query: Record<string, unknown>): ExploreFilterState {
  return {
    query: typeof query.q === "string" ? query.q : "",
    entity:
      typeof query.entity === "string" &&
      ["politician", "matter", "voting", "region", "party", "committee"].includes(query.entity)
        ? (query.entity as ExploreFilterState["entity"])
        : "all",
    house:
      typeof query.house === "string" && ["camara", "senado"].includes(query.house)
        ? (query.house as ExploreFilterState["house"])
        : "",
    party: typeof query.party === "string" ? query.party : "",
    state: typeof query.state === "string" ? query.state : "",
    region: typeof query.region === "string" ? query.region : "",
    status: typeof query.status === "string" ? query.status : "",
    topic: typeof query.topic === "string" ? query.topic : "",
    organ: typeof query.organ === "string" ? query.organ : "",
    matterType: typeof query.matterType === "string" ? query.matterType : "",
    sort:
      typeof query.sort === "string" && ["relevance", "updated", "activity"].includes(query.sort)
        ? (query.sort as ExploreFilterState["sort"])
        : "relevance",
    page: parseNumber(query.page, 1),
    pageSize: parseNumber(query.pageSize, 18),
  };
}

export const getExploreResults: RequestHandler = async (req, res) => {
  try {
    const namespaceVersion = await getCacheNamespaceVersion("explore");
    const key = cacheKey("api:explore:results", namespaceVersion, req.query as Record<string, unknown>);
    const cached = await getJsonCache<any>(key);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=60");
      res.json(cached);
      return;
    }

    const payload = await exploreSearchService.search(parseFilters(req.query as Record<string, unknown>));
    await setJsonCache(key, payload, EXPLORE_RESULTS_TTL_SECONDS);
    res.setHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=60");
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar as fontes oficiais da experiência Explorar.",
      ...(process.env.NODE_ENV !== "production" ? { detail: error?.message ?? "Erro desconhecido" } : {}),
    });
  }
};

export const getExploreSuggestions: RequestHandler = async (req, res) => {
  try {
    const namespaceVersion = await getCacheNamespaceVersion("explore");
    const key = cacheKey("api:explore:suggestions", namespaceVersion, req.query as Record<string, unknown>);
    const cached = await getJsonCache<any>(key);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=90");
      res.json(cached);
      return;
    }

    const payload = await exploreSearchService.suggest(parseFilters(req.query as Record<string, unknown>));
    await setJsonCache(key, payload, EXPLORE_SUGGESTIONS_TTL_SECONDS);
    res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=90");
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar o autocomplete oficial da experiência Explorar.",
      ...(process.env.NODE_ENV !== "production" ? { detail: error?.message ?? "Erro desconhecido" } : {}),
    });
  }
};
