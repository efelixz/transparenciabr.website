import "dotenv/config";
import { collectBlogDrafts } from "./collect";
import { closePgPool } from "../postgres/client";

/**
 * Uso:
 *   pnpm blog:collect -- --dry-run   (coleta e relata, não grava)
 *   pnpm blog:collect                (grava rascunhos na fila de revisão)
 * Nunca publica: publicação exige revisão editorial registrada.
 */
const dryRun = process.argv.includes("--dry-run");
try {
  const report = await collectBlogDrafts({
    dryRun,
    maxDraftsPerRun: Number(process.env.BLOG_MAX_DRAFTS_PER_RUN || 10),
  });
  console.log(JSON.stringify({ dryRun, ...report }, null, 2));
} finally {
  await closePgPool().catch(() => undefined);
}
