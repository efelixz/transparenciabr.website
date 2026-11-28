import "dotenv/config";
import { createServer } from "./index";
import { closePgPool } from "./postgres/client";
import { closeRedisClient } from "./cache/redis";

process.env.DB_PROVIDER ||= "postgres";

const app = createServer();
const port = Number(process.env.API_PORT || 3001);

const server = app.listen(port, process.env.API_HOST || "127.0.0.1", (error?: Error) => {
  if (error) {
    console.error(`[api] falha ao iniciar na porta ${port}:`, error.message);
    process.exit(1);
  }
  console.log(`[api] backend rodando em http://localhost:${port}`);
});
server.requestTimeout = 120_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;

async function shutdown(signal: string) {
  console.log(`[api] encerrando (${signal})`);
  server.close();
  await Promise.allSettled([closePgPool(), closeRedisClient()]);
  process.exit(0);
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
