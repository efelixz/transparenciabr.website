import axios from "axios";
import { cappedAxiosConfig } from "../security/safeUrl";
import { fetchWikidataPhotoByName } from "./wikidataPhoto";

const wikipediaHttp = axios.create({
  timeout: 20000,
  ...cappedAxiosConfig(10 * 1024 * 1024),
  headers: {
    "User-Agent": "TransBrasil/1.0 (photo-resolver; contato: dados-publicos)",
    Accept: "application/json",
  },
});

type WikipediaSearchResult = {
  title?: string;
};

type WikipediaPageRecord = {
  pageid?: number;
  title?: string;
  original?: {
    source?: string;
    width?: number;
    height?: number;
  };
  thumbnail?: {
    source?: string;
    width?: number;
    height?: number;
  };
  fullurl?: string;
  missing?: string;
  known?: string;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeWikipediaImageUrl(url: string) {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }

  return `https:${url}`;
}

function isLikelyValidImageUrl(url: string) {
  const normalized = url.toLowerCase();
  return (
    normalized.startsWith("http://") ||
    normalized.startsWith("https://") ||
    normalized.startsWith("//upload.wikimedia.org/")
  );
}

function isTooAmbiguousName(name: string) {
  const normalized = name.replace(/\s+/g, " ").trim();
  const tokenCount = normalized.split(" ").filter(Boolean).length;
  return tokenCount <= 1 && normalized.length < 8;
}

async function fetchWikipediaPageImage(title: string) {
  const response = await wikipediaHttp.get("https://pt.wikipedia.org/w/api.php", {
    params: {
      action: "query",
      prop: "pageimages|info",
      titles: title,
      piprop: "original|thumbnail",
      pithumbsize: 1024,
      inprop: "url",
      redirects: 1,
      format: "json",
      origin: "*",
    },
    headers: {
      "User-Agent": "TransBrasil/1.0 (photo-resolver; contato: dados-publicos)",
      Accept: "application/json",
      "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
    },
  });

  const pages = response.data?.query?.pages || {};
  const page = Object.values(pages)[0] as WikipediaPageRecord | undefined;
  if (!page || page.missing || page.known === "" || !page.title) {
    return null;
  }

  const imageUrl = page.original?.source || page.thumbnail?.source || null;
  if (!isNonEmptyString(imageUrl) || !isLikelyValidImageUrl(imageUrl)) {
    return null;
  }

  return normalizeWikipediaImageUrl(imageUrl);
}

export async function fetchWikipediaPhotoByName(name: string) {
  const query = name.trim();
  if (!query) {
    return null;
  }

  if (isTooAmbiguousName(query)) {
    return null;
  }

  const wikidataPhoto = await fetchWikidataPhotoByName(query);
  if (wikidataPhoto) {
    return wikidataPhoto;
  }

  try {
    const searchTerms = [query, `"${query}"`, query.replace(/\s+/g, " ").trim()];
    const searchResults: WikipediaSearchResult[] = [];

    for (const term of searchTerms) {
      const searchResponse = await wikipediaHttp.get("https://pt.wikipedia.org/w/api.php", {
        params: {
          action: "query",
          list: "search",
          srsearch: term,
          srlimit: 5,
          srnamespace: 0,
          format: "json",
          origin: "*",
        },
        headers: {
          "User-Agent": "TransBrasil/1.0 (photo-resolver; contato: dados-publicos)",
          Accept: "application/json",
          "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
        },
      });

      const termResults = Array.isArray(searchResponse.data?.query?.search)
        ? (searchResponse.data.query.search as WikipediaSearchResult[])
        : [];

      for (const result of termResults) {
        if (result.title) {
          searchResults.push(result);
        }
      }

      if (searchResults.length > 0) {
        break;
      }
    }

    for (const result of searchResults) {
      if (!isNonEmptyString(result.title)) {
        continue;
      }

      const imageUrl = await fetchWikipediaPageImage(result.title);
      if (imageUrl) {
        return imageUrl;
      }
    }

    return null;
  } catch {
    return null;
  }
}
