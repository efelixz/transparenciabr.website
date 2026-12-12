import { RequestHandler } from "express";
import { legislativeRepository } from "../legislative/legislativeRepository";
import { getCacheNamespaceVersion, getJsonCache, setJsonCache } from "../cache/redis";

const LEGISLATIVE_LIST_TTL_SECONDS = Number(process.env.REDIS_LEGISLATIVE_LIST_TTL_SECONDS || 45);
const LEGISLATIVE_MATTER_TTL_SECONDS = Number(process.env.REDIS_LEGISLATIVE_MATTER_TTL_SECONDS || 120);
const LEGISLATIVE_AGENDA_TTL_SECONDS = Number(process.env.REDIS_LEGISLATIVE_AGENDA_TTL_SECONDS || 60);

function makeQueryCacheKey(prefix: string, namespaceVersion: string, rawQuery: Record<string, unknown>) {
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

function parseBoolean(value: unknown) {
  return value === "true" || value === true;
}

export const getLegislativeItems: RequestHandler = async (req, res) => {
  try {
    const namespaceVersion = await getCacheNamespaceVersion("legislative");
    const key = makeQueryCacheKey("api:legislative:list", namespaceVersion, req.query as Record<string, unknown>);
    const cached = await getJsonCache<any>(key);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=90");
      res.json(cached);
      return;
    }

    const payload = await legislativeRepository.list({
      search: String(req.query.search || ""),
      house: req.query.house ? String(req.query.house) : undefined,
      type: req.query.type ? String(req.query.type) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      organ: req.query.organ ? String(req.query.organ) : undefined,
      votedRecently: parseBoolean(req.query.votedRecently),
      updatedRecently: parseBoolean(req.query.updatedRecently),
      approved: parseBoolean(req.query.approved),
      rejected: parseBoolean(req.query.rejected),
      author: req.query.author ? String(req.query.author) : undefined,
      comVotacao: parseBoolean(req.query.comVotacao),
      sort: req.query.sort ? String(req.query.sort) : undefined,
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 18),
    });
    await setJsonCache(key, payload, LEGISLATIVE_LIST_TTL_SECONDS);
    res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=90");
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar dados legislativos oficiais.",
      code: /ECONNREFUSED|connect/i.test(String(error?.message || "")) ? "DATABASE_UNAVAILABLE" : "OFFICIAL_SOURCE_UNAVAILABLE",
      ...(process.env.NODE_ENV !== "production" ? { detail: error?.message ?? "Erro desconhecido" } : {}),
    });
  }
};

export const getLegislativeMatter: RequestHandler = async (req, res) => {
  try {
    const namespaceVersion = await getCacheNamespaceVersion("legislative");
    const id = String(req.params.id);
    const key = `api:legislative:matter:v${namespaceVersion}:${id}`;
    const cached = await getJsonCache<any>(key);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      res.json(cached);
      return;
    }

    const payload = await legislativeRepository.getMatter(id);
    if (!payload) {
      return res.status(404).json({
        message: "Matéria não encontrada nas fontes oficiais integradas.",
      });
    }

    await setJsonCache(key, payload, LEGISLATIVE_MATTER_TTL_SECONDS);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar o detalhe da matéria nas fontes oficiais.",
      ...(process.env.NODE_ENV !== "production" ? { detail: error?.message ?? "Erro desconhecido" } : {}),
    });
  }
};

export const getLegislativeAgenda: RequestHandler = async (req, res) => {
  try {
    const namespaceVersion = await getCacheNamespaceVersion("legislative");
    const key = makeQueryCacheKey(
      "api:legislative:agenda",
      namespaceVersion,
      req.query as Record<string, unknown>,
    );
    const cached = await getJsonCache<any>(key);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
      res.json(cached);
      return;
    }

    const payload = await legislativeRepository.getAgenda({
      house: req.query.house ? String(req.query.house) : undefined,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
    });
    await setJsonCache(key, payload, LEGISLATIVE_AGENDA_TTL_SECONDS);
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar a agenda legislativa oficial.",
      ...(process.env.NODE_ENV !== "production" ? { detail: error?.message ?? "Erro desconhecido" } : {}),
    });
  }
};
