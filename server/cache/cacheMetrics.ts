type CacheBucket = {
  hits: number;
  misses: number;
  writes: number;
  namespaceBumps: number;
  lastHitAt: string | null;
  lastMissAt: string | null;
  lastWriteAt: string | null;
  lastNamespaceBumpAt: string | null;
};

const buckets = new Map<string, CacheBucket>();

function nowIso() {
  return new Date().toISOString();
}

function getOrCreateBucket(scope: string) {
  const existing = buckets.get(scope);
  if (existing) {
    return existing;
  }

  const created: CacheBucket = {
    hits: 0,
    misses: 0,
    writes: 0,
    namespaceBumps: 0,
    lastHitAt: null,
    lastMissAt: null,
    lastWriteAt: null,
    lastNamespaceBumpAt: null,
  };
  buckets.set(scope, created);
  return created;
}

export function parseCacheScope(key: string) {
  const parts = key.split(":").filter(Boolean);
  if (parts.length === 0) {
    return "unknown";
  }

  if (parts[0] !== "api") {
    return parts[0];
  }

  return parts.slice(0, Math.min(3, parts.length)).join(":");
}

export function recordCacheHit(key: string) {
  const bucket = getOrCreateBucket(parseCacheScope(key));
  bucket.hits += 1;
  bucket.lastHitAt = nowIso();
}

export function recordCacheMiss(key: string) {
  const bucket = getOrCreateBucket(parseCacheScope(key));
  bucket.misses += 1;
  bucket.lastMissAt = nowIso();
}

export function recordCacheWrite(key: string) {
  const bucket = getOrCreateBucket(parseCacheScope(key));
  bucket.writes += 1;
  bucket.lastWriteAt = nowIso();
}

export function recordNamespaceBump(namespace: string) {
  const bucket = getOrCreateBucket(`namespace:${namespace}`);
  bucket.namespaceBumps += 1;
  bucket.lastNamespaceBumpAt = nowIso();
}

export function getCacheMetricsSnapshot() {
  const entries = [...buckets.entries()].map(([scope, value]) => ({
    scope,
    ...value,
    hitRate:
      value.hits + value.misses > 0
        ? Number(((value.hits / (value.hits + value.misses)) * 100).toFixed(2))
        : null,
  }));

  return {
    generatedAt: nowIso(),
    totalScopes: entries.length,
    entries: entries.sort((a, b) => a.scope.localeCompare(b.scope)),
  };
}

export function resetCacheMetrics() {
  buckets.clear();
}
