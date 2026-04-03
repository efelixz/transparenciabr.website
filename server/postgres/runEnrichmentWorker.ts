import "dotenv/config";
import { closePgPool } from "./client";
import { processQueuedEnrichmentJobs } from "./enrichment";
import { closeRedisClient } from "../cache/redis";

async function run() {
  const batchSize = Number(process.env.ENRICHMENT_WORKER_BATCH_SIZE || 100);

  try {
    const summary = await processQueuedEnrichmentJobs(batchSize);
    console.log("[worker] enrichment_jobs processados", summary);
  } catch (error) {
    console.error("[worker] falha ao processar enrichment_jobs:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
