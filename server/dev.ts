import "dotenv/config";
import { createServer } from "./index";

const app = createServer();
const port = Number(process.env.API_PORT || 3001);

app.listen(port, () => {
  console.log(`[api] backend rodando em http://localhost:${port}`);
});

process.on("SIGTERM", () => {
  console.log("[api] encerrando (SIGTERM)");
  process.exit(0);
});

process.on("SIGINT", () => {
  console.log("[api] encerrando (SIGINT)");
  process.exit(0);
});
