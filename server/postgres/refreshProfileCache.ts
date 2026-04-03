import "dotenv/config";
import { closePgPool } from "./client";
import { refreshProfileCache } from "./enrichment";

async function run() {
  try {
    const mode = await refreshProfileCache();
    console.log(`[postgres] politician_profile_cache atualizado (${mode})`);
  } catch (error) {
    console.error("[postgres] falha ao atualizar politician_profile_cache:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

void run();
