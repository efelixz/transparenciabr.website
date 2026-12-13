import path from "node:path";
import { createServer } from "./index";
import * as express from "express";
import { closePgPool } from "./postgres/client";
import { assertRedisReadyForProduction, closeRedisClient } from "./cache/redis";
import { CACHE_REVALIDAR, opcoesStaticProducao } from "./lista5/rodada1/cacheHttp";
import { arquivoPrerenderizado } from "./seo-prerender";

const app = createServer();
const port = Number(process.env.PORT || 3000);

// In production, serve the built SPA files
const __dirname = import.meta.dirname;
const distPath = path.join(__dirname, "../spa");

// Serve static files (Lista 5 Rodada 1: asset com hash imutável por 1 ano,
// HTML/manifest/SW revalidando — ver lista5/rodada1/cacheHttp.ts)
app.use(express.static(distPath, opcoesStaticProducao()));

// Handle React Router - serve index.html for all non-API routes
app.get("/{*path}", (req, res) => {
  // Don't serve index.html for API routes
  if (req.path.startsWith("/api/") || req.path.startsWith("/health")) {
    return res.status(404).json({ error: "API endpoint not found" });
  }

  res.setHeader("Cache-Control", CACHE_REVALIDAR);
  // Rota pública estática: HTML com a meta da rota (pré-render do build),
  // servido na URL canônica sem redirect de barra final.
  res.sendFile(arquivoPrerenderizado(distPath, req.path) ?? path.join(distPath, "index.html"));
});

let server: ReturnType<typeof app.listen>;
try {
  // Em produção, não escuta porta sem Redis configurado, autenticado e respondendo.
  await assertRedisReadyForProduction();
} catch (error) {
  console.error(`[transparencia-br] startup recusado: ${error instanceof Error ? error.message : "Redis obrigatório indisponível."}`);
  process.exit(1);
}
server = app.listen(port, () => {
  console.log(`[transparencia-br] servidor em produção escutando na porta ${port}`);
});
server.requestTimeout = 120_000;
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[transparencia-br] recebendo ${signal}, encerrando com segurança...`);
  const forceTimer = setTimeout(() => {
    console.error("[transparencia-br] timeout no encerramento, finalizando processo.");
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  await Promise.allSettled([closePgPool(), closeRedisClient()]);
  clearTimeout(forceTimer);
  process.exit(0);
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
