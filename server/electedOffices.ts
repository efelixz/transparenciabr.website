export async function syncCurrentElectedOfficesIfNeeded(_force = false) {
  return;
}

export async function getCurrentElectedOfficeCoverage() {
  throw new Error("Modulo legado desativado: use server/postgres/electedOfficesReadAdapter.ts");
}

export async function listCurrentElectedOffices(_officeCode?: string) {
  throw new Error("Modulo legado desativado: use server/postgres/electedOfficesReadAdapter.ts");
}
