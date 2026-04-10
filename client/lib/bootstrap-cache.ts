export const BOOTSTRAP_CACHE_KEYS = {
  indicadores: "bootstrap:indicadores",
  materias: "bootstrap:materias",
} as const;

interface CacheEnvelope<T> {
  data: T;
  cachedAt: string;
}

function readCacheEnvelope<T>(key: string): CacheEnvelope<T> | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as CacheEnvelope<T>;
  } catch {
    return null;
  }
}

function writeCacheEnvelope<T>(key: string, data: T) {
  try {
    const payload: CacheEnvelope<T> = {
      data,
      cachedAt: new Date().toISOString(),
    };
    sessionStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // no-op
  }
}

export function readBootstrapCache<T>(key: string): T | null {
  const envelope = readCacheEnvelope<T>(key);
  return envelope?.data ?? null;
}

export async function warmCriticalBootstrapData() {
  const targets = [
    {
      key: BOOTSTRAP_CACHE_KEYS.indicadores,
      url: "/api/indicadores",
      validate: (payload: unknown) => Array.isArray(payload),
    },
    {
      key: BOOTSTRAP_CACHE_KEYS.materias,
      url: "/api/legislativo/materias?pageSize=6&sort=atividade",
      validate: (payload: unknown) =>
        typeof payload === "object" && payload !== null && Array.isArray((payload as { items?: unknown[] }).items),
    },
  ] as const;

  await Promise.all(
    targets.map(async (target) => {
      try {
        const response = await fetch(target.url);
        if (!response.ok) return;

        const payload = (await response.json()) as unknown;
        if (!target.validate(payload)) return;

        writeCacheEnvelope(target.key, payload);
      } catch {
        // no-op
      }
    }),
  );
}
