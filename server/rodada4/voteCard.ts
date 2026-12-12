/**
 * Item 17 — Card "como votou" no servidor (mesmo núcleo puro do cliente).
 * Rota pronta: GET devolve image/svg+xml para download/compartilhamento.
 * Quem chama resolve político/matéria/voto nas fontes já importadas e passa
 * os campos; faltando dado, responde 422 com os campos faltantes — nunca
 * gera card com voto presumido.
 */
export * from "../../client/lib/rodada4-vote-card";
import type { RequestHandler } from "express";
import { buildVoteCardSvg, type VoteCardInput } from "../../client/lib/rodada4-vote-card";

export function createVoteCardHandler(
  resolve: (req: Parameters<RequestHandler>[0]) => Promise<VoteCardInput | null>,
): RequestHandler {
  return async (req, res) => {
    const input = await resolve(req);
    if (!input) {
      return res.status(404).json({ error: "Voto não encontrado nas fontes importadas." });
    }
    const result = buildVoteCardSvg(input);
    if (!result.ok) {
      return res.status(422).json({
        error: "Dados insuficientes para gerar o card sem inventar informação.",
        missing: result.missing,
      });
    }
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${result.fileName}"`);
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(result.svg);
  };
}
