/**
 * Lista 5, Rodada 4 (itens 16–20) — operação pós-deploy.
 *
 * Integração em server/index.ts (mínima):
 *   import { requestLogger } from "./lista5/rodada4/logger";
 *   import { createLista5Rodada4Router } from "./lista5/rodada4";
 *   app.use(requestLogger());
 *   app.use("/api", createLista5Rodada4Router());
 *
 * E em server/worker.ts: startWorkerHeartbeat(...) para o health enxergar
 * o worker. Backup (18) e smoke pós-deploy (20) vivem em scripts/.
 */
export * from "./logger";
export * from "./health";
export * from "./importReports";
export * from "./routes";
