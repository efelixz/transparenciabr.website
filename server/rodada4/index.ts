/**
 * Rodada 4 (itens 16–20) — ponto único de integração para o coordenador.
 *
 * Em server/index.ts (NÃO feito aqui, arquivo compartilhado):
 *   import { createCorrectionRouter, createPublicApiRouter, createVoteCardHandler } from "./rodada4";
 *   app.use("/api/correcoes", createCorrectionRouter({ store, limiter, rateLimitKey, requireReviewer: requireAdmin }));
 *   app.use("/api/publico/v1", createPublicApiRouter({ datasets, limiter, rateLimitKey }));
 *   app.get("/api/como-votou.svg", createVoteCardHandler(resolveVoteFromImportedSources));
 *
 * Pendências de integração (decisão/infra do coordenador): store Postgres da
 * correção, datasets reais da API pública a partir das tabelas importadas,
 * resolver do voto a partir dos votos nominais, e plugar os componentes
 * client/components/rodada4/* nas páginas. Ver docs/RODADA4_20_MELHORIAS.md.
 */
export * from "./timeline";
export * from "./voteCard";
export * from "./correction";
export * from "./correctionRoute";
export * from "./csvExport";
export * from "./publicApi";
