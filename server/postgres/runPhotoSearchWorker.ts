import "dotenv/config";
import { closePgPool } from "./client";
import { closeRedisClient } from "../cache/redis";
import { processQueuedPhotoSearchJobs } from "./photoSearchPipeline";

async function run() {
  const batchSize = Number(process.env.PHOTO_SEARCH_WORKER_BATCH_SIZE || 100);

  try {
    const summary = await processQueuedPhotoSearchJobs(batchSize);
    console.log("[worker] photo_search processado", summary);
  } catch (error) {
    console.error("[worker] falha ao processar photo_search:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
