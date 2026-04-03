export function openDb(): any {
  throw new Error(
    "SQLite foi desativado. Configure DB_PROVIDER=postgres e utilize apenas os caminhos PostgreSQL.",
  );
}
