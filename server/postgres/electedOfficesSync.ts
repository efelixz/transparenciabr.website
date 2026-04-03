type SyncStats = {
  copiedCurrent: number;
  copiedCoverage: number;
  skipped: boolean;
};

declare global {
  var __transBrasilPgElectedOfficesSyncPromise: Promise<SyncStats> | undefined;
  var __transBrasilPgElectedOfficesSyncLastRunAt: number | undefined;
}

export async function ensurePostgresElectedOfficesSynced(_force = false): Promise<SyncStats> {
  return {
    copiedCurrent: 0,
    copiedCoverage: 0,
    skipped: true,
  };
}
