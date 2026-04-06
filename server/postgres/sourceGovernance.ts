import { getPgPool } from "./client";

export type SourceGovernance = {
  sourceId: number | null;
  sourceKey: string;
  sourceName: string;
  sourceType: string;
  sourceTier: string;
  reliabilityWeight: number;
  sourceUrl: string | null;
};

type SourceCatalogRow = {
  id: number;
  source_key: string;
  source_name: string;
  source_type: string;
  source_tier: string | null;
  reliability_weight: string | number | null;
  base_url: string | null;
};

const sourceCache = new Map<string, SourceCatalogRow>();
let sourceCatalogLoaded = false;

function toNumber(value: string | number | null | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeHost(url: string | null | undefined) {
  if (!url) {
    return null;
  }

  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function inferSourceKey(source: string | null | undefined, sourceHouse: string | null | undefined, sourceUrl: string | null | undefined) {
  const normalizedSource = String(source || "").toLowerCase();
  const normalizedHouse = String(sourceHouse || "").toLowerCase();
  const host = normalizeHost(sourceUrl);

  if (normalizedSource.startsWith("tse_consulta_cand_") || host?.includes("tse.jus.br")) {
    return "tse";
  }
  if (normalizedSource === "wikidata" || host?.includes("wikidata.org")) {
    return "wikidata";
  }
  if (normalizedSource === "wikipedia" || host?.includes("wikipedia.org") || host?.includes("wikimedia.org")) {
    return "wikipedia";
  }
  if (
    normalizedSource === "receita_federal" ||
    normalizedSource === "sintegra" ||
    host?.includes("sintegra.gov.br") ||
    host?.includes("receita.fazenda.gov.br")
  ) {
    return "receita_federal";
  }
  if (
    normalizedSource === "google_search" ||
    normalizedSource.startsWith("web_search_") ||
    normalizedSource.includes("google") ||
    host?.includes("google.")
  ) {
    return "google_search";
  }
  if (normalizedSource.includes("duckduckgo") || host?.includes("duckduckgo.com")) {
    return "google_search";
  }
  if (normalizedSource === "notable_seed" || normalizedHouse === "editorial") {
    return "editorial_seed";
  }
  if (normalizedSource === "camara_api" || normalizedHouse === "camara" || host?.includes("camara.leg.br")) {
    return "camara";
  }
  if (normalizedSource === "senado_api" || normalizedHouse === "senado" || host?.includes("senado.leg.br")) {
    return "senado";
  }
  if (host?.includes("stf.jus.br")) {
    return "stf";
  }
  if (host?.includes("stj.jus.br")) {
    return "stj";
  }
  if (host?.includes("gov.br")) {
    return "gov_br";
  }
  if (host?.includes("g1.globo.com")) {
    return "g1";
  }
  if (host?.includes("folha.uol.com.br")) {
    return "folha";
  }
  if (host?.includes("estadao.com.br")) {
    return "estadao";
  }
  if (host?.includes("cnnbrasil.com.br")) {
    return "cnn_brasil";
  }
  if (host?.includes("sbtnews.sbt.com.br")) {
    return "sbt_news";
  }
  if (host?.includes("band.uol.com.br")) {
    return "band_news";
  }
  if (host?.includes("veja.abril.com.br")) {
    return "veja";
  }
  if (normalizedHouse === "editorial") {
    return "gov_br";
  }
  return "gov_br";
}

async function loadSourceCatalog() {
  if (sourceCatalogLoaded) {
    return;
  }

  const pool = getPgPool();
  const result = await pool.query<SourceCatalogRow>(
    `
      SELECT id, source_key, source_name, source_type, source_tier, reliability_weight, base_url
      FROM source_catalog
      WHERE is_active = TRUE
    `,
  );

  sourceCache.clear();
  for (const row of result.rows) {
    sourceCache.set(row.source_key, row);
  }
  sourceCatalogLoaded = true;
}

export async function resolveSourceGovernance(input: {
  source: string | null | undefined;
  sourceHouse?: string | null | undefined;
  sourceUrl?: string | null | undefined;
}): Promise<SourceGovernance> {
  await loadSourceCatalog();

  const sourceKey = inferSourceKey(input.source, input.sourceHouse, input.sourceUrl);
  const resolved = sourceCache.get(sourceKey);

  if (!resolved) {
    if (sourceKey === "editorial_seed") {
      return {
        sourceId: null,
        sourceKey,
        sourceName: "Curadoria editorial",
        sourceType: "editorial",
        sourceTier: "D",
        reliabilityWeight: 0.35,
        sourceUrl: input.sourceUrl ?? null,
      };
    }

    if (sourceKey === "wikidata") {
      return {
        sourceId: null,
        sourceKey,
        sourceName: "Wikidata",
        sourceType: "editorial",
        sourceTier: "D",
        reliabilityWeight: 0.45,
        sourceUrl: input.sourceUrl ?? "https://www.wikidata.org/",
      };
    }

    if (sourceKey === "wikipedia") {
      return {
        sourceId: null,
        sourceKey,
        sourceName: "Wikipedia",
        sourceType: "editorial",
        sourceTier: "D",
        reliabilityWeight: 0.35,
        sourceUrl: input.sourceUrl ?? "https://pt.wikipedia.org/",
      };
    }

    if (sourceKey === "receita_federal") {
      return {
        sourceId: null,
        sourceKey,
        sourceName: "Receita Federal / Sintegra",
        sourceType: "official_secondary",
        sourceTier: "B",
        reliabilityWeight: 0.75,
        sourceUrl: input.sourceUrl ?? "https://www.sintegra.gov.br/",
      };
    }

    if (sourceKey === "google_search") {
      return {
        sourceId: null,
        sourceKey,
        sourceName: "Busca Web",
        sourceType: "discovery",
        sourceTier: "E",
        reliabilityWeight: 0.1,
        sourceUrl: input.sourceUrl ?? null,
      };
    }

    return {
      sourceId: null,
      sourceKey,
      sourceName: sourceKey,
      sourceType: "official_secondary",
      sourceTier: "C",
      reliabilityWeight: 0.5,
      sourceUrl: input.sourceUrl ?? null,
    };
  }

  return {
    sourceId: resolved.id,
    sourceKey: resolved.source_key,
    sourceName: resolved.source_name,
    sourceType: resolved.source_type,
    sourceTier: resolved.source_tier ?? "C",
    reliabilityWeight: toNumber(resolved.reliability_weight, 0.5),
    sourceUrl: input.sourceUrl ?? resolved.base_url ?? null,
  };
}
