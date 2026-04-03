import "dotenv/config";
import { createServer } from "./index";
import { closePgPool } from "./postgres/client";
import { closeRedisClient } from "./cache/redis";

process.env.DB_PROVIDER ||= "postgres";

const app = createServer();
const port = Number(process.env.API_PORT || 3001);

app.listen(port, () => {
  console.log(`[api] backend rodando em http://localhost:${port}`);
});

async function shutdown(signal: string) {
  console.log(`[api] encerrando (${signal})`);
  await Promise.allSettled([closePgPool(), closeRedisClient()]);
  process.exit(0);
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
