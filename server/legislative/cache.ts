type CacheRecord<T> = {
  value: T;
  cachedAt: number;
  ttlMs: number;
};

const store = new Map<string, CacheRecord<unknown>>();

export function getCached<T>(key: string) {
  const record = store.get(key) as CacheRecord<T> | undefined;
  if (!record) return null;
  const expired = Date.now() - record.cachedAt > record.ttlMs;
  if (expired) {
    store.delete(key);
    return null;
  }
  return {
    value: record.value,
    cachedAt: record.cachedAt,
    ageSeconds: Math.floor((Date.now() - record.cachedAt) / 1000),
  };
}

export function setCached<T>(key: string, value: T, ttlMs: number) {
  store.set(key, {
    value,
    cachedAt: Date.now(),
    ttlMs,
  });
}
