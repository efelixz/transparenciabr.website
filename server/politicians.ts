export async function syncPoliticiansIndexIfNeeded(_force = false) {
  return;
}

export async function listPoliticians(_filters: any) {
  throw new Error("Modulo legado desativado: use server/postgres/politiciansReadAdapter.ts");
}

export async function getPoliticianEntityResolution(_query: string) {
  throw new Error("Modulo legado desativado: use server/postgres/politiciansReadAdapter.ts");
}

export async function prewarmPoliticianDetails() {
  return;
}

export async function getPoliticianBySlug(
  _slug: string,
  _options?: { enrich?: "default" | "full" },
) {
  throw new Error("Modulo legado desativado: use server/postgres/politiciansReadAdapter.ts");
}

export async function getPoliticianPhotoUrlBySlug(_slug: string): Promise<string | null> {
  return null;
}

export async function getPoliticianFacets() {
  throw new Error("Modulo legado desativado: use server/postgres/politiciansReadAdapter.ts");
}

export function scheduleDailyPoliticianDossierRefresh() {
  return;
}
