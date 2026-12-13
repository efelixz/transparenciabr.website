import { RequestHandler } from "express";
import { ingestAllScandals, platformHealthSnapshot, reindexScandalFromSlug, smartScandalSearch } from "../pipeline/scandal-ingestion";
import { getScandalFeatureMetricsSnapshot } from "../observability/scandalFeatureTelemetry";

export const getPlatformHealth: RequestHandler = async (_req, res) => {
  try {
    const snapshot = await platformHealthSnapshot();
    res.json({ success: true, snapshot });
  } catch (error) {
    console.error("[platform] falha no health snapshot:", { name: error instanceof Error ? error.name : "Error", code: (error as { code?: unknown })?.code ?? null });
    res.status(500).json({ success: false, error: "Falha ao consultar saúde da plataforma." });
  }
};

export const postReindexScandals: RequestHandler = async (req, res) => {
  try {
    const slug = typeof req.body?.slug === "string" ? req.body.slug : null;
    const result = slug ? await reindexScandalFromSlug(slug) : await ingestAllScandals();
    res.json({ success: true, result });
  } catch (error) {
    console.error("[platform] falha ao reindexar escândalo:", { name: error instanceof Error ? error.name : "Error", code: (error as { code?: unknown })?.code ?? null });
    res.status(500).json({ success: false, error: "Falha ao reindexar escândalo." });
  }
};

export const getScandalSearch: RequestHandler = async (req, res) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q : "";
    const limit = Number(req.query.limit || 25);
    const items = query ? await smartScandalSearch(query, Math.max(1, Math.min(100, limit))) : [];
    res.json({ success: true, query, total: items.length, items });
  } catch (error) {
    console.error("[platform] falha na busca dedicada de escândalos:", { name: error instanceof Error ? error.name : "Error", code: (error as { code?: unknown })?.code ?? null });
    res.status(500).json({ success: false, error: "Falha ao pesquisar escândalos." });
  }
};

export const getScandalFeatureMetricsSnapshotRoute: RequestHandler = (_req, res) => {
  res.json(getScandalFeatureMetricsSnapshot());
};
