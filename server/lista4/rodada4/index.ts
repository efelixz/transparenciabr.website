/**
 * Lista 4, Rodada 4 (itens 16–20) — ponto único de integração do servidor.
 *
 * O coordenador liga em server/index.ts (arquivo compartilhado, fora desta
 * frente) com algo como:
 *
 *   import { createLista4Rodada4Router } from "./lista4/rodada4";
 *   app.use("/api/lista4/rodada4", createLista4Rodada4Router({
 *     carregarComparacao, // (indicadorId, ibges) => ValorCidade[]
 *     carregarFicha,      // (id) => FichaExportavel | null
 *     carregarBundle,     // () => ArquivoBundle[] da carga inicial medida
 *   }));
 *
 * Rotas (só LEITURA; export é transformação, nada é gravado):
 *   GET /comparacao-cidades?indicador=&ibge=3550308,3304557
 *   GET /exportar/:id.csv   ·   GET /exportar/:id.html (imprimível/PDF)
 *   GET /desempenho         (orçamento × bundle medido; sem loader, lacuna)
 *   GET /offline.html       (página offline honesta)
 *
 * Alertas (item 17) NÃO têm rota: opt-in e fila são locais no aparelho,
 * sem envio externo e sem escrita pública. Acessibilidade (item 19) é
 * auditoria estática em ./acessibilidade.ts, executada em teste/CI.
 */
import { Router, type RequestHandler } from "express";
import { compararCidades, type ValorCidade } from "./comparacaoCidades";
import { gerarCsv, gerarHtmlImprimivel, ExportacaoRecusada, type FichaExportavel } from "./exportacao";
import { avaliarBundle, gerarPaginaOfflineHtml, ORCAMENTO_BUNDLE, type ArquivoBundle } from "./desempenho";

export * from "./comparacaoCidades";
export * from "./alertasContrato";
export * from "./exportacao";
export * from "./acessibilidade";
export * from "./desempenho";

export type Lista4Rodada4Deps = {
  carregarComparacao?: (indicadorId: string, ibges: string[]) => ValorCidade[] | Promise<ValorCidade[]>;
  carregarFicha?: (id: string) => FichaExportavel | null | Promise<FichaExportavel | null>;
  carregarBundle?: () => ArquivoBundle[] | Promise<ArquivoBundle[]>;
};

export function createLista4Rodada4Router(deps: Lista4Rodada4Deps = {}): Router {
  const router = Router();

  const comparacao: RequestHandler = async (req, res, next) => {
    try {
      const indicador = String(req.query.indicador ?? "");
      const ibges = String(req.query.ibge ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      if (!deps.carregarComparacao) {
        return res.json({ resultado: null, lacuna: "comparação ainda sem fonte ligada nesta rota" });
      }
      const valores = await deps.carregarComparacao(indicador, ibges);
      return res.json({ resultado: compararCidades(valores), lacuna: null });
    } catch (error) {
      return next(error);
    }
  };
  router.get("/comparacao-cidades", comparacao);

  const exportar = (formato: "csv" | "html"): RequestHandler => async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const ficha = deps.carregarFicha ? await deps.carregarFicha(id) : null;
      if (!ficha) return res.status(404).json({ erro: "ficha não encontrada ou export ainda sem fonte ligada" });
      if (formato === "csv") {
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        // id vem da URL: nunca direto no header (aspas/CRLF quebrariam o filename).
        const nomeArquivo = id.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^\.+/, "") || "ficha";
        res.setHeader("Content-Disposition", `attachment; filename="${nomeArquivo}.csv"`);
        return res.send(gerarCsv(ficha));
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.send(gerarHtmlImprimivel(ficha));
    } catch (error) {
      if (error instanceof ExportacaoRecusada) return res.status(422).json({ erro: error.message });
      return next(error);
    }
  };
  router.get("/exportar/:id.csv", exportar("csv"));
  router.get("/exportar/:id.html", exportar("html"));

  const desempenho: RequestHandler = async (_req, res, next) => {
    try {
      if (!deps.carregarBundle) {
        return res.json({ orcamento: ORCAMENTO_BUNDLE, medicao: null, lacuna: "bundle ainda não medido nesta rota" });
      }
      return res.json({ orcamento: ORCAMENTO_BUNDLE, medicao: avaliarBundle(await deps.carregarBundle()), lacuna: null });
    } catch (error) {
      return next(error);
    }
  };
  router.get("/desempenho", desempenho);

  router.get("/offline.html", (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.send(gerarPaginaOfflineHtml());
  });

  return router;
}
