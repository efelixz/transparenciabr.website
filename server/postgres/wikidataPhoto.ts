import { escapeSparqlStringLiteral } from "../security/sparql";
import axios from "axios";
import { cappedAxiosConfig } from "../security/safeUrl";

const wikidataHttp = axios.create({
  timeout: 20000,
  ...cappedAxiosConfig(10 * 1024 * 1024),
  headers: {
    "User-Agent": "TransBrasil/1.0 (photo-resolver; contato: dados-publicos)",
    Accept: "application/sparql-results+json",
  },
});

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeCommonsFilePath(url: string) {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }

  return `https://${url.replace(/^\/+/, "")}`;
}

async function queryWikidataImage(name: string) {
  const sparql = `
    SELECT ?item ?itemLabel ?image WHERE {
      VALUES ?label {
        "${escapeSparqlStringLiteral(name)}"
      }
      ?item wdt:P31 wd:Q5 .
      ?item rdfs:label ?label .
      OPTIONAL { ?item wdt:P18 ?image }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en" }
    }
    LIMIT 10
  `;

  const response = await wikidataHttp.get("https://query.wikidata.org/sparql", {
    params: {
      query: sparql,
      format: "json",
    },
  });

  const bindings = Array.isArray(response.data?.results?.bindings) ? response.data.results.bindings : [];
  for (const binding of bindings) {
    const imageUrl = binding?.image?.value;
    if (isNonEmptyString(imageUrl)) {
      return normalizeCommonsFilePath(imageUrl);
    }
  }

  return null;
}

export async function fetchWikidataPhotoByName(name: string) {
  const normalized = name.trim();
  if (!normalized) {
    return null;
  }

  try {
    const variants = [normalized, normalized.toUpperCase(), normalized.toLowerCase()];
    for (const variant of variants) {
      const photo = await queryWikidataImage(variant);
      if (photo) {
        return photo;
      }
    }
    return null;
  } catch {
    return null;
  }
}
