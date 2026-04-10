type ScandalFeature = "replay" | "semantic" | "learning";

interface FeatureCounter {
  total: number;
  actions: Record<string, number>;
  uniqueUsers: Set<string>;
  lastEventAt: string | null;
}

interface ScandalFeatureBag {
  replay: FeatureCounter;
  semantic: FeatureCounter;
  learning: FeatureCounter;
  eventsTotal: number;
  lastEventAt: string | null;
}

export interface ScandalFeatureEvent {
  slug: string;
  feature: ScandalFeature;
  action: string;
  userId?: string | null;
}

function createCounter(): FeatureCounter {
  return {
    total: 0,
    actions: {},
    uniqueUsers: new Set<string>(),
    lastEventAt: null,
  };
}

function createBag(): ScandalFeatureBag {
  return {
    replay: createCounter(),
    semantic: createCounter(),
    learning: createCounter(),
    eventsTotal: 0,
    lastEventAt: null,
  };
}

const featureBySlug = new Map<string, ScandalFeatureBag>();

function safeUserId(userId: string | null | undefined) {
  return String(userId || "anon").slice(0, 80);
}

export function recordScandalFeatureEvent(event: ScandalFeatureEvent) {
  const slug = String(event.slug || "").trim();
  if (!slug) {
    return;
  }

  const bucket = featureBySlug.get(slug) || createBag();
  const target = bucket[event.feature];
  const action = String(event.action || "unknown").slice(0, 80);
  const now = new Date().toISOString();

  target.total += 1;
  target.actions[action] = (target.actions[action] || 0) + 1;
  target.uniqueUsers.add(safeUserId(event.userId));
  target.lastEventAt = now;

  bucket.eventsTotal += 1;
  bucket.lastEventAt = now;

  featureBySlug.set(slug, bucket);
}

function toSerializableCounter(counter: FeatureCounter) {
  return {
    total: counter.total,
    uniqueUsers: counter.uniqueUsers.size,
    actions: counter.actions,
    lastEventAt: counter.lastEventAt,
  };
}

export function getScandalFeatureMetrics(slug: string) {
  const bucket = featureBySlug.get(slug);
  if (!bucket) {
    return {
      slug,
      eventsTotal: 0,
      lastEventAt: null,
      replay: toSerializableCounter(createCounter()),
      semantic: toSerializableCounter(createCounter()),
      learning: toSerializableCounter(createCounter()),
    };
  }

  return {
    slug,
    eventsTotal: bucket.eventsTotal,
    lastEventAt: bucket.lastEventAt,
    replay: toSerializableCounter(bucket.replay),
    semantic: toSerializableCounter(bucket.semantic),
    learning: toSerializableCounter(bucket.learning),
  };
}

export function getScandalFeatureMetricsSnapshot() {
  let totalEvents = 0;
  const bySlug = Array.from(featureBySlug.entries()).map(([slug, bucket]) => {
    totalEvents += bucket.eventsTotal;
    return {
      slug,
      eventsTotal: bucket.eventsTotal,
      lastEventAt: bucket.lastEventAt,
      replay: toSerializableCounter(bucket.replay),
      semantic: toSerializableCounter(bucket.semantic),
      learning: toSerializableCounter(bucket.learning),
    };
  });

  bySlug.sort((a, b) => b.eventsTotal - a.eventsTotal);

  return {
    totalScandalsTracked: bySlug.length,
    totalEvents,
    generatedAt: new Date().toISOString(),
    bySlug,
  };
}

export function resetScandalFeatureMetrics() {
  featureBySlug.clear();
}
