import { RequestHandler } from "express";
import {
  getPoliticianBySlug,
  getPoliticianEntityResolution,
  getPoliticianFacets,
  getPoliticianPhotoUrlBySlug,
  listPoliticians,
} from "../postgres/politiciansReadAdapter";

export const getPoliticians: RequestHandler = async (req, res) => {
  try {
    const filters = {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      party: typeof req.query.party === "string" ? req.query.party : undefined,
      state: typeof req.query.state === "string" ? req.query.state : undefined,
      house: typeof req.query.house === "string" ? req.query.house : undefined,
      activeOnly: req.query.activeOnly === "true",
      page:
        typeof req.query.page === "string" && Number.isFinite(Number(req.query.page))
          ? Number(req.query.page)
          : undefined,
      pageSize:
        typeof req.query.pageSize === "string" && Number.isFinite(Number(req.query.pageSize))
          ? Number(req.query.pageSize)
          : undefined,
    };
    const [data, facets] = await Promise.all([listPoliticians(filters), getPoliticianFacets()]);

    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({ items: data.items, meta: data.meta, facets });
  } catch (error) {
    console.error("Erro ao listar políticos:", error);
    res.status(500).json({ error: "Erro ao listar políticos." });
  }
};

export const getPoliticianDetail: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const enrich =
      req.query.enrich === "full" || req.query.enrich === "true" || req.query.enrich === "1"
        ? "full"
        : "default";
    const data = await getPoliticianBySlug(slug, { enrich });

    if (!data) {
      res.status(404).json({ error: "Político não encontrado." });
      return;
    }

    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(data);
  } catch (error) {
    console.error("Erro ao carregar dossiê do político:", error);
    res.status(500).json({ error: "Erro ao carregar dossiê do político." });
  }
};

export const getPoliticianResolver: RequestHandler = async (req, res) => {
  try {
    const query = typeof req.query.query === "string" ? req.query.query : "";
    const data = await getPoliticianEntityResolution(query);
    res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=300");
    res.json(data);
  } catch (error) {
    console.error("Erro ao resolver entidade politica:", error);
    res.status(500).json({ error: "Erro ao resolver entidade politica." });
  }
};

export const getPoliticianPhoto: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const photoUrl = await getPoliticianPhotoUrlBySlug(slug);

    if (!photoUrl) {
      res.status(404).end();
      return;
    }

    res.setHeader("Cache-Control", "public, max-age=21600");
    res.redirect(photoUrl);
  } catch (error) {
    console.error("Erro ao resolver foto do político:", error);
    res.status(500).end();
  }
};
