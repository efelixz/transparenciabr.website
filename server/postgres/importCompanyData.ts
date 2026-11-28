/** Company relationships require a verified official source; fabricated companies are never persisted. */
export async function importPoliticianCompanies(): Promise<never> {
  throw new Error("Coletor societário sem fonte oficial configurada. Nenhuma empresa ou relação foi criada. Cadastre evidências verificadas antes de associar CNPJs a políticos.");
}

if (process.argv[1]?.endsWith("importCompanyData.ts")) {
  importPoliticianCompanies().catch((error) => { console.error("[companies]", error.message); process.exitCode = 1; });
}
