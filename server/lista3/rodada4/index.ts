/**
 * Lista 3, Rodada 4 (itens 16–20) — ponto único de integração do servidor.
 *
 * O coordenador liga em server/index.ts (arquivo compartilhado, fora desta
 * frente) com algo como:
 *
 *   import { createLista3Rodada4Router } from "./lista3/rodada4";
 *   app.use("/api/lista3/rodada4", createLista3Rodada4Router({
 *     carregarCursos, carregarFarmaciaPopular, carregarVacinacao,
 *     carregarColeta, carregarResumoZeladoria,
 *   }));
 *
 * Rotas (só LEITURA):
 *   GET /cursos-gratuitos?modalidade=&area=
 *   GET /farmacia-popular?ibge=&uf=
 *   GET /vacinacao?idade_meses=&ibge=&uf=
 *   GET /coleta-lixo?ibge=&municipio=
 *   GET /zeladoria/resumo   (só agregado; sem loader, lacuna explícita)
 *
 * Sem carregadores injetados, as rotas respondem lacuna explícita
 * (nunca dado inventado). Zeladoria (item 20) NÃO tem rota pública de
 * escrita: modelo+validação+fila em ./zeladoria.ts, aguardando store
 * persistente + revisor + storage de fotos (ver LACUNA_ZELADORIA).
 */
import { Router, type RequestHandler } from "express";
import { createCursosGratuitosHandler, type CursoGratuito } from "./cursosGratuitos";
import {
  createFarmaciaPopularHandler,
  type DadosFarmaciaPopular,
} from "./farmaciaPopular";
import { createVacinacaoHandler, type DadosVacinacao } from "./vacinacao";
import { createColetaLixoHandler, type RegistroColeta } from "./coletaLixo";
import { LACUNA_ZELADORIA, type ResumoPublicoZeladoria } from "./zeladoria";

export * from "./cursosGratuitos";
export * from "./farmaciaPopular";
export * from "./vacinacao";
export * from "./coletaLixo";
export * from "./zeladoria";

export type Lista3Rodada4Deps = {
  carregarCursos?: () => CursoGratuito[] | Promise<CursoGratuito[]>;
  carregarFarmaciaPopular?: () => DadosFarmaciaPopular | Promise<DadosFarmaciaPopular>;
  carregarVacinacao?: () => DadosVacinacao | Promise<DadosVacinacao>;
  carregarColeta?: () => RegistroColeta[] | Promise<RegistroColeta[]>;
  /** Só o resumo AGREGADO (resumirZeladoriaPublico); nunca reportes individuais. */
  carregarResumoZeladoria?: () => ResumoPublicoZeladoria | Promise<ResumoPublicoZeladoria>;
  hoje?: () => string;
};

export function createLista3Rodada4Router(deps: Lista3Rodada4Deps = {}): Router {
  const router = Router();
  router.get("/cursos-gratuitos", createCursosGratuitosHandler(deps.carregarCursos ?? (() => []), deps.hoje));
  router.get(
    "/farmacia-popular",
    createFarmaciaPopularHandler(
      deps.carregarFarmaciaPopular ?? (() => ({ unidades: [], medicamentos: [], estoques: [] })),
      deps.hoje,
    ),
  );
  router.get(
    "/vacinacao",
    createVacinacaoHandler(
      deps.carregarVacinacao ?? (() => ({ regras: [], campanhas: [], postos: [] })),
      deps.hoje,
    ),
  );
  router.get("/coleta-lixo", createColetaLixoHandler(deps.carregarColeta ?? (() => [])));

  const resumoZeladoria: RequestHandler = async (_req, res, next) => {
    try {
      if (!deps.carregarResumoZeladoria) {
        return res.json({ resumo: null, lacuna: LACUNA_ZELADORIA });
      }
      return res.json({ resumo: await deps.carregarResumoZeladoria(), lacuna: null });
    } catch (error) {
      return next(error);
    }
  };
  router.get("/zeladoria/resumo", resumoZeladoria);
  // Sem POST /zeladoria de propósito: escrita pública exige store+revisor.
  return router;
}
