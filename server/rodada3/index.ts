/**
 * Rodada 3 (itens 11–15) — ponto único de integração.
 *
 * O coordenador liga em server/index.ts (arquivo compartilhado, fora desta
 * frente) com algo como:
 *
 *   import { createRodada3Router } from "./rodada3";
 *   app.use("/api/rodada3", createRodada3Router({
 *     carregarJudiciario, carregarAuditorias, carregarObras, carregarIndicadores,
 *     alertas: { store, resolverUsuario },
 *   }));
 *
 * Rotas: GET /judiciario · GET /auditorias?orgao= · GET /obras-paradas?uf=&municipio=
 *        GET /indicadores-cidade?ibge=&ano= · /alertas/* (ver alertas.ts)
 * Sem carregadores injetados, as rotas de leitura respondem com lacuna
 * explícita (nunca dado inventado) e alertas usa store em memória.
 */
import { Router, type Request } from "express";
import { createJudiciarioHandler, type JudiciarioDados } from "./judiciario";
import { createAuditoriasHandler, type Auditoria } from "./auditorias";
import { createObrasParadasHandler, type ObraParada } from "./obrasParadas";
import { createIndicadoresCidadeHandler, type IndicadorCidade } from "./indicadoresCidade";
import { AlertasStoreMemoria, createAlertasRouter, type AlertasStore } from "./alertas";

export * from "./fonte";
export * from "./judiciario";
export * from "./auditorias";
export * from "./obrasParadas";
export * from "./indicadoresCidade";
export * from "./alertas";

export type Rodada3Deps = {
  carregarJudiciario?: () => JudiciarioDados | Promise<JudiciarioDados>;
  carregarAuditorias?: () => Auditoria[] | Promise<Auditoria[]>;
  carregarObras?: () => ObraParada[] | Promise<ObraParada[]>;
  carregarIndicadores?: () => IndicadorCidade[] | Promise<IndicadorCidade[]>;
  alertas?: {
    store?: AlertasStore;
    resolverUsuario: (req: Request) => string | null | Promise<string | null>;
  };
};

const LACUNA_SEM_IMPORTADOR = {
  status: "indisponivel" as const,
  motivo: "Importador ainda não ligado pelo coordenador; nenhum dado é exibido até a coleta oficial rodar.",
};

export function createRodada3Router(deps: Rodada3Deps = {}): Router {
  const router = Router();
  router.get(
    "/judiciario",
    createJudiciarioHandler(
      deps.carregarJudiciario ??
        (() => ({ ministros: [], decisoes: [], custosEstrutura: [], lacunas: [LACUNA_SEM_IMPORTADOR] })),
    ),
  );
  router.get("/auditorias", createAuditoriasHandler(deps.carregarAuditorias ?? (() => [])));
  router.get("/obras-paradas", createObrasParadasHandler(deps.carregarObras ?? (() => [])));
  router.get("/indicadores-cidade", createIndicadoresCidadeHandler(deps.carregarIndicadores ?? (() => [])));
  if (deps.alertas) {
    router.use(
      "/alertas",
      createAlertasRouter({
        store: deps.alertas.store ?? new AlertasStoreMemoria(),
        resolverUsuario: deps.alertas.resolverUsuario,
      }),
    );
  }
  return router;
}
