import { RequestHandler } from "express";
import type { ExploreFilterState } from "@shared/api";
import { exploreSearchService } from "../explore/exploreSearchService";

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
    const payload = await exploreSearchService.search(parseFilters(req.query as Record<string, unknown>));
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar as fontes oficiais da experiência Explorar.",
      detail: error?.message ?? "Erro desconhecido",
    });
  }
};

export const getExploreSuggestions: RequestHandler = async (req, res) => {
  try {
    const payload = await exploreSearchService.suggest(parseFilters(req.query as Record<string, unknown>));
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar o autocomplete oficial da experiência Explorar.",
      detail: error?.message ?? "Erro desconhecido",
    });
  }
};
