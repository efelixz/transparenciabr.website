/**
 * Lista 2, Rodada 4 (itens 16–20) — ponto único de integração do servidor.
 *
 * O coordenador liga em server/index.ts (arquivo compartilhado, fora desta
 * frente) com algo como:
 *
 *   import { createLista2Rodada4Router } from "./lista2/rodada4";
 *   app.use("/api/lista2/rodada4", createLista2Rodada4Router({
 *     carregarAmbiental, carregarOrgaosTransparencia,
 *   }));
 *
 * Rotas: GET /meio-ambiente?ibge=&uf= · GET /ranking-transparencia
 * Sem carregadores injetados, as rotas respondem lacuna explícita
 * (nunca dado inventado, nunca zero por falta de coleta).
 * Glossário (17), jovem cidadão (18) e registro do PWA (19) são do cliente:
 * client/components/lista2/rodada4/. Service worker e página offline:
 * public/sw-lista2.js e public/offline.html (ver docs/LISTA2_RODADA4.md).
 */
import { Router } from "express";
import { createMeioAmbienteHandler, type RegistroAmbiental } from "./meioAmbiente";
import {
  createRankingTransparenciaHandler,
  type OrgaoAvaliado,
} from "./rankingTransparencia";

export * from "./meioAmbiente";
export * from "./rankingTransparencia";
export * from "./pwa";

export type Lista2Rodada4Deps = {
  carregarAmbiental?: () => RegistroAmbiental[] | Promise<RegistroAmbiental[]>;
  carregarOrgaosTransparencia?: () => OrgaoAvaliado[] | Promise<OrgaoAvaliado[]>;
};

export function createLista2Rodada4Router(deps: Lista2Rodada4Deps = {}): Router {
  const router = Router();
  router.get("/meio-ambiente", createMeioAmbienteHandler(deps.carregarAmbiental ?? (() => [])));
  router.get(
    "/ranking-transparencia",
    createRankingTransparenciaHandler(deps.carregarOrgaosTransparencia ?? (() => [])),
  );
  return router;
}
