import "dotenv/config";
import { closePgPool } from "./client";
import { enqueuePhotoSearchJobs } from "./photoSearchPipeline";

async function run() {
  const limit = Number(process.env.PHOTO_SEARCH_ENQUEUE_LIMIT || 5000);

  try {
    const queued = await enqueuePhotoSearchJobs(limit);
    console.log("[photo-search] jobs enfileirados", { queued, limit });
  } catch (error) {
    console.error("[photo-search] falha ao enfileirar jobs:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

void run();
