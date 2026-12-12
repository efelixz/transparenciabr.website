/**
 * Item 18 — Rotas da correção cidadã, prontas para integração:
 *   app.use("/api/correcoes", createCorrectionRouter({ store, limiter, rateLimitKey, requireReviewer }))
 *
 * - POST /            público, entra na fila como `pendente` (nunca publica).
 * - GET  /fila        só revisor (middleware injetado pelo coordenador,
 *                     reusando requireAdmin/requireUser existentes).
 * - POST /:id/decisao só revisor; exige justificativa; trilha append-only.
 * Sem `requireReviewer`, as rotas de revisão respondem 501 (fechado por
 * padrão) em vez de ficarem abertas por esquecimento.
 */
import { Router, type Request, type RequestHandler } from "express";
import {
  decideCorrection,
  submitCorrection,
  type CorrectionStatus,
  type CorrectionStore,
  type RateLimiter,
} from "./correction";

export interface CorrectionRouteDeps {
  store: CorrectionStore;
  limiter: RateLimiter;
  rateLimitKey: (req: Request) => string;
  requireReviewer?: RequestHandler;
}

export function createCorrectionRouter(deps: CorrectionRouteDeps): Router {
  const router = Router();
  const reviewerGate: RequestHandler = deps.requireReviewer ?? ((_req, res) => {
    res.status(501).json({ error: "Revisão não configurada neste ambiente." });
  });

  router.post("/", async (req, res) => {
    const result = await submitCorrection(
      deps.store,
      deps.limiter,
      deps.rateLimitKey(req),
      req.body ?? {},
    );
    if (!result.ok) {
      return res.status(result.rateLimited ? 429 : 422).json({ errors: result.errors });
    }
    return res.status(201).json({
      id: result.request.id,
      status: result.request.status,
      message: "Pedido recebido e na fila de revisão. Nada foi publicado automaticamente.",
    });
  });

  router.get("/fila", reviewerGate, async (req, res) => {
    const status = (typeof req.query.status === "string" ? req.query.status : "pendente") as CorrectionStatus;
    const items = await deps.store.listByStatus(status, 100);
    return res.json({ status, count: items.length, items });
  });

  router.post("/:id/decisao", reviewerGate, async (req, res) => {
    const decision = req.body?.decision as CorrectionStatus;
    const note = typeof req.body?.note === "string" ? req.body.note : "";
    const result = await decideCorrection(deps.store, String(req.params.id), decision, note);
    if (!result.ok) return res.status(422).json({ error: result.error });
    return res.json({ id: result.request.id, status: result.request.status, trail: result.request.trail });
  });

  return router;
}
