import "dotenv/config";
import { closePgPool } from "./client";
import { importNominalVotes, parseVotesCliArgs } from "./importFederalVotes";

/**
 * Coleta só do Senado (mesmo importador das votações nominais).
 * Padrão histórico deste script: últimos 90 dias, em blocos de 30.
 * CLI: pnpm db:pg:import:senate-votes [-- --days=30]
 */
async function run() {
  const options = parseVotesCliArgs(process.argv.slice(2));
  const summary = await importNominalVotes({ days: 90, ...options, houses: ["senado"] });
  if (summary.status === "erro") process.exitCode = 1;
}

run()
  .catch((error) => {
    console.error("[senado-votes]", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(closePgPool);
