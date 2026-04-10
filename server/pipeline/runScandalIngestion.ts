import { ingestAllScandals } from "./scandal-ingestion";

async function main() {
  const results = await ingestAllScandals();
  console.log(JSON.stringify({ success: true, results }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error("[scandal-ingestion] falha na execução:", error);
    process.exitCode = 1;
  });
}
