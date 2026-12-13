import axios from "axios";
import { getCached, setCached } from "../legislative/cache";
import { cappedAxiosConfig } from "../security/safeUrl";

const IBGE_API = "https://servicodados.ibge.gov.br/api/v1/localidades";
const REGIONS_TTL_MS = 24 * 60 * 60 * 1000;

type IbgeState = {
  id: number;
  sigla: string;
  nome: string;
  regiao?: { id: number; sigla: string; nome: string };
};

type IbgeCity = {
  id: number;
  nome: string;
  microrregiao?: {
    mesorregiao?: {
      UF?: {
        id: number;
        sigla: string;
        nome: string;
        regiao?: { id: number; sigla: string; nome: string };
      };
    };
  };
  ["regiao-imediata"]?: {
    ["regiao-intermediaria"]?: {
      UF?: {
        id: number;
        sigla: string;
        nome: string;
        regiao?: { id: number; sigla: string; nome: string };
      };
    };
  };
};

export interface RegionRecord {
  id: string;
  nome: string;
  tipo: "estado" | "municipio";
  uf: string | null;
  regiao: string | null;
  fonteUrl: string;
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

async function fetchStates() {
  const cached = getCached<IbgeState[]>("explore:ibge:states");
  if (cached) {
    return { items: cached.value, cachedAt: cached.cachedAt, ageSeconds: cached.ageSeconds };
  }

  const response = await axios.get<IbgeState[]>(`${IBGE_API}/estados`, {
    timeout: 8000,
    ...cappedAxiosConfig(2 * 1024 * 1024),
  });
  setCached("explore:ibge:states", response.data, REGIONS_TTL_MS);
  return { items: response.data, cachedAt: Date.now(), ageSeconds: 0 };
}

async function fetchCities() {
  const cached = getCached<IbgeCity[]>("explore:ibge:cities");
  if (cached) {
    return { items: cached.value, cachedAt: cached.cachedAt, ageSeconds: cached.ageSeconds };
  }

  const response = await axios.get<IbgeCity[]>(`${IBGE_API}/municipios?orderBy=nome`, {
    timeout: 8000,
    // Lista completa de municípios: alguns MB, nunca dezenas.
    ...cappedAxiosConfig(16 * 1024 * 1024),
  });
  setCached("explore:ibge:cities", response.data, REGIONS_TTL_MS);
  return { items: response.data, cachedAt: Date.now(), ageSeconds: 0 };
}

export const regionSearchClient = {
  async search(query: string, stateFilter?: string, limit = 10) {
    // The initial view only displays states; downloading every municipality delays unrelated results.
    const [statesPayload, citiesPayload] = await Promise.all([
      fetchStates(),
      query.trim() ? fetchCities() : Promise.resolve({ items: [] as IbgeCity[], cachedAt: Date.now(), ageSeconds: 0 }),
    ]);
    const queryText = normalizeText(query);

    const stateRecords: RegionRecord[] = statesPayload.items.map((state) => ({
      id: `ibge-state-${state.id}`,
      nome: state.nome,
      tipo: "estado",
      uf: state.sigla,
      regiao: state.regiao?.nome ?? null,
      fonteUrl: `${IBGE_API}/estados/${state.id}`,
    }));

    const cityRecords: RegionRecord[] = citiesPayload.items.map((city) => {
      const uf =
        city["regiao-imediata"]?.["regiao-intermediaria"]?.UF ??
        city.microrregiao?.mesorregiao?.UF;
      return {
        id: `ibge-city-${city.id}`,
        nome: city.nome,
        tipo: "municipio",
        uf: uf?.sigla ?? null,
        regiao: uf?.regiao?.nome ?? null,
        fonteUrl: `${IBGE_API}/municipios/${city.id}`,
      };
    });

    const allRecords = [...stateRecords, ...cityRecords];
    const filtered = allRecords
      .filter((record) => {
        if (stateFilter && record.uf && record.uf !== stateFilter) return false;
        if (!queryText) return record.tipo === "estado";

        const haystack = normalizeText(
          `${record.nome} ${record.uf ?? ""} ${record.regiao ?? ""} ${record.tipo}`,
        );
        return haystack.includes(queryText);
      })
      .slice(0, limit);

    return {
      items: filtered,
      total: filtered.length,
      collectedAt: new Date().toISOString(),
      origin: citiesPayload.ageSeconds > 0 || statesPayload.ageSeconds > 0 ? "cache" : "source",
      ageSeconds: Math.max(citiesPayload.ageSeconds, statesPayload.ageSeconds),
      sourceUrl: `${IBGE_API}/estados`,
    };
  },
};
