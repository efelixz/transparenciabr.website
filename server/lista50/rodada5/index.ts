/**
 * Lista 50, Rodada 5 (itens 41–50) — ponto único de integração.
 *
 * O coordenador liga em server/index.ts (arquivo compartilhado, fora
 * desta frente):
 *
 *   import { createLista50Rodada5Router } from "./lista50/rodada5";
 *   app.use("/api/lista50/rodada5", createLista50Rodada5Router({
 *     provedoresExportacao: { politico: carregarFichaPolitico, ... },
 *     carregarResumoModeracao, // () => { correcoes, zeladoria } agregados
 *     carregarMedicaoBundle,   // () => MedicaoBundle do dist publicado
 *   }));
 *
 * Rotas só de LEITURA. Escrita pública de correção/zeladoria continua
 * onde já está (server/routes/filas.ts, atrás de flag); alertas são
 * locais no aparelho, sem rota e sem envio externo. Sem loader, a rota
 * responde lacuna nomeada — nunca dado inventado.
 */
import { Router, type RequestHandler } from "express";
import { avaliarInventario, MODULOS_COBERTURA } from "./cobertura";
import { SECOES_OBRIGATORIAS, CONTATO_PUBLICADO } from "./metodologia";
import {
  resumirCorrecoesPublico,
  visaoPublicaZeladoria,
} from "./moderacao";
import { exportarFichaLigada, type ProvedoresExportacao } from "./exportacaoLigada";
import { LIMITE_LEITOR_TELA } from "./acessibilidade";
import { LARGURAS_MATRIZ, LIMITE_VISUAL_RESPONSIVO } from "./responsivo";
import { avaliarOrcamentoTravado, type MedicaoBundle } from "./desempenho";
import { PLANO_PRERENDER_DINAMICO, SEM_PROMESSA_POSICAO } from "./seoEntidade";
import type { CorrectionRequest } from "../../rodada4/correction";
import type { ReporteZeladoria } from "../../lista3/rodada4/zeladoria";

export * from "./cobertura";
export * from "./metodologia";
export * from "./moderacao";
export * from "./alertas";
export * from "./exportacaoLigada";
export * from "./acessibilidade";
export * from "./responsivo";
export * from "./desempenho";
export * from "./seoEntidade";

export type Lista50Rodada5Deps = {
  provedoresExportacao?: ProvedoresExportacao;
  carregarFilasModeracao?: () => Promise<{
    correcoes: CorrectionRequest[];
    zeladoria: ReporteZeladoria[];
  }>;
  carregarMedicaoBundle?: () => MedicaoBundle | Promise<MedicaoBundle>;
  /** Data de referência do inventário (testes); padrão: hoje. */
  hojeIso?: string;
};

export function createLista50Rodada5Router(deps: Lista50Rodada5Deps = {}): Router {
  const router = Router();

  // 41 — inventário real + frescor; código local nunca conta como cobertura.
  router.get("/cobertura", (_req, res) => {
    res.json({
      avaliacao: avaliarInventario(MODULOS_COBERTURA, undefined, deps.hojeIso),
      modulos: MODULOS_COBERTURA,
    });
  });

  // 42 — contrato de completude de /como-trabalhamos + contato publicado.
  router.get("/metodologia", (_req, res) => {
    res.json({
      secoesObrigatorias: SECOES_OBRIGATORIAS,
      contatoPublicado: CONTATO_PUBLICADO,
      nota: "Telefone e endereço postal não estão confirmados no site e não são exibidos; nenhum canal novo é inventado.",
    });
  });

  // 43+44 — só agregados públicos das filas; sem loader, lacuna.
  const moderacao: RequestHandler = async (_req, res, next) => {
    try {
      if (!deps.carregarFilasModeracao) {
        return res.json({
          correcoes: null,
          zeladoria: null,
          lacuna:
            "resumo público de moderação ainda sem loader ligado (filas existem em server/routes/filas.ts, atrás de flag)",
        });
      }
      const filas = await deps.carregarFilasModeracao();
      return res.json({
        correcoes: resumirCorrecoesPublico(filas.correcoes),
        zeladoria: visaoPublicaZeladoria(filas.zeladoria),
        lacuna: null,
      });
    } catch (error) {
      return next(error);
    }
  };
  router.get("/moderacao/resumo", moderacao);

  // 46 — export ligado por provedor; sem provedor, lacuna nomeada.
  const exportar = (formato: "csv" | "html"): RequestHandler => async (req, res, next) => {
    try {
      const resultado = await exportarFichaLigada(
        deps.provedoresExportacao ?? {},
        String(req.params.tipo),
        String(req.params.id),
        formato,
      );
      if (!resultado.ok) {
        return res
          .status(resultado.status)
          .json({ erro: resultado.erro, lacuna: resultado.lacuna ?? null });
      }
      res.setHeader("Content-Type", resultado.contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${resultado.nomeArquivo}"`,
      );
      return res.send(resultado.corpo);
    } catch (error) {
      return next(error);
    }
  };
  router.get("/exportar/:tipo/:id.csv", exportar("csv"));
  router.get("/exportar/:tipo/:id.html", exportar("html"));

  // 47+48 — limites declarados das auditorias estáticas.
  router.get("/auditorias/limites", (_req, res) => {
    res.json({
      acessibilidade: { limite: LIMITE_LEITOR_TELA },
      responsivo: { larguras: LARGURAS_MATRIZ, limite: LIMITE_VISUAL_RESPONSIVO },
    });
  });

  // 49 — orçamento × medição injetada; sem medição, lacuna (não "ok").
  const desempenho: RequestHandler = async (_req, res, next) => {
    try {
      if (!deps.carregarMedicaoBundle) {
        return res.json({
          avaliacao: null,
          lacuna:
            "bundle ainda não medido nesta rota; medição reproduzível: node scripts/medir-bundle.mjs dist/spa (sai 1 fora do orçamento)",
        });
      }
      return res.json({
        avaliacao: avaliarOrcamentoTravado(await deps.carregarMedicaoBundle()),
        lacuna: null,
      });
    } catch (error) {
      return next(error);
    }
  };
  router.get("/desempenho", desempenho);

  // 50 — plano de pré-render dinâmico avaliado, sem promessa de posição.
  router.get("/seo/plano-prerender", (_req, res) => {
    res.json({ plano: PLANO_PRERENDER_DINAMICO, nota: SEM_PROMESSA_POSICAO });
  });

  return router;
}
