/**
 * Lista 5, Rodada 4 (itens 16–20) — rotas de operação.
 *
 * Só uma rota nova, administrativa e de leitura:
 *   GET /api/admin/importacoes/relatorios?limite=50&importador=tse:doacoes:2024
 *
 * O health profundo (item 16) estende o GET /api/health existente em
 * server/routes/health.ts; logs (19), backup (18) e smoke (20) não têm
 * rota — são middleware e scripts.
 */
import { Router, type RequestHandler } from "express";
import { getPgPool } from "../../postgres/client";
import { requireAdmin } from "../../security/auth";
import {
  createPgImportReportRepository,
  isMissingImportReportsTable,
  summarizeImportReports,
  type ImportReportRepository,
} from "./importReports";

export type Lista5Rodada4Deps = {
  importReports?: ImportReportRepository;
  /** Injetável para teste; em produção é o requireAdmin real. */
  adminGuard?: RequestHandler;
};

export function createLista5Rodada4Router(deps: Lista5Rodada4Deps = {}): Router {
  const router = Router();
  const repo =
    deps.importReports ??
    createPgImportReportRepository((sql, params) =>
      getPgPool().query(sql, params as never[]),
    );
  const guard = deps.adminGuard ?? requireAdmin;

  router.get("/admin/importacoes/relatorios", guard, async (req, res, next) => {
    try {
      const limite = Number(req.query.limite ?? 50);
      const importador =
        typeof req.query.importador === "string" && req.query.importador
          ? req.query.importador
          : undefined;
      const relatorios = await repo.list({
        limit: Number.isFinite(limite) ? limite : 50,
        importer: importador,
      });
      res.setHeader("Cache-Control", "no-store");
      return res.json({
        relatorios,
        resumo: summarizeImportReports(relatorios),
        lacuna:
          relatorios.length === 0
            ? "nenhum relatório registrado ainda — auto-sync, economia, ANP e blog (se ligado) registram a cada rodada; importadores manuais (TSE, DataJud...) ainda não — ver docs/ATUALIZACAO_DIARIA.md"
            : null,
      });
    } catch (error) {
      if (isMissingImportReportsTable(error)) {
        res.setHeader("Cache-Control", "no-store");
        return res.json({
          relatorios: [],
          resumo: [],
          lacuna: "tabela import_reports ainda não migrada (rodar db:pg:migrate)",
        });
      }
      return next(error);
    }
  });

  return router;
}
