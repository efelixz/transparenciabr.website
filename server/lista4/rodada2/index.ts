/**
 * Lista 4 · Rodada 2 (itens 6–10) — político em profundidade.
 * Ponto único de integração; o coordenador monta em server/index.ts:
 *   import { registerLista4Rodada2Routes } from "./lista4/rodada2";
 *   registerLista4Rodada2Routes(app, { ...loaders });
 * Rotas sob /api/lista4/rodada2 (todas de leitura; nada é persistido):
 *   GET  /ficha/:politicoId            (6 · ficha em 30 segundos)
 *   GET  /patrimonio/:politicoId       (7 · patrimônio entre mandatos, TSE)
 *   GET  /quem-financia?candidatoId=&ano= (8 · rede doador→candidato)
 *   GET  /presenca/:politicoId         (9 · presença real por sessão)
 *   GET  /voto-decisivo/:politicoId    (10 · votos matematicamente decisivos)
 *   POST /voto-decisivo/avaliar        (10 · cálculo puro sobre placar+regra
 *                                       informados, com fonte exigida)
 * Sem loaders injetados, leitura responde lacuna explícita (200), nunca dado
 * inventado. Loaders devolvem os registros crus; toda validação de fonte,
 * vínculo e regra acontece nos módulos puros desta pasta.
 */
import { Router, type Express } from "express";
import { montarFicha30s, type EntradaFicha30s } from "./ficha30s";
import { avaliarPatrimonio, type EntradaPatrimonio } from "./patrimonio";
import { montarRedeFinanciamento, type DoacaoEntrada } from "./quemFinancia";
import { avaliarPresenca, type EntradaPresenca } from "./presenca";
import { avaliarVotosDecisivos, type VotacaoEntrada } from "./votoDecisivo";

export * from "./fonte";
export * from "./ficha30s";
export * from "./patrimonio";
export * from "./quemFinancia";
export * from "./presenca";
export * from "./votoDecisivo";

export type Lista4Rodada2Deps = {
  carregarFicha?: (politicoId: string) => EntradaFicha30s | null | Promise<EntradaFicha30s | null>;
  carregarPatrimonio?: (politicoId: string) => EntradaPatrimonio | null | Promise<EntradaPatrimonio | null>;
  carregarDoacoes?: () => DoacaoEntrada[] | Promise<DoacaoEntrada[]>;
  carregarPresenca?: (politicoId: string) => EntradaPresenca | null | Promise<EntradaPresenca | null>;
  carregarVotacoes?: (politicoId: string) => VotacaoEntrada[] | Promise<VotacaoEntrada[]>;
};

const q = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function createLista4Rodada2Router(deps: Lista4Rodada2Deps = {}): Router {
  const r = Router();

  r.get("/ficha/:politicoId", async (req, res) => {
    const id = req.params.politicoId;
    const entrada = await (deps.carregarFicha?.(id) ?? null);
    return res.json(montarFicha30s(entrada ?? { politicoId: id }));
  });

  r.get("/patrimonio/:politicoId", async (req, res) => {
    const id = req.params.politicoId;
    const entrada = await (deps.carregarPatrimonio?.(id) ?? null);
    // Sem loader/registro: sem vínculo TSE ⇒ lacuna total (nunca estimar).
    return res.json(avaliarPatrimonio(entrada ?? { politicoId: id }));
  });

  r.get("/quem-financia", async (req, res) => {
    const anoBruto = q(req.query.ano);
    const ano = anoBruto === undefined ? undefined : Number(anoBruto);
    if (ano !== undefined && (!Number.isInteger(ano) || ano < 1988 || ano > 2100))
      return res.status(400).json({ status: "erro", motivo: "ano deve ser um ano de eleição válido" });
    const doacoes = await (deps.carregarDoacoes?.() ?? []);
    return res.json(montarRedeFinanciamento(doacoes, { candidatoId: q(req.query.candidatoId), ano }));
  });

  r.get("/presenca/:politicoId", async (req, res) => {
    const id = req.params.politicoId;
    const entrada = await (deps.carregarPresenca?.(id) ?? null);
    return res.json(avaliarPresenca(entrada ?? { politicoId: id }));
  });

  r.get("/voto-decisivo/:politicoId", async (req, res) => {
    const id = req.params.politicoId;
    const votacoes = await (deps.carregarVotacoes?.(id) ?? []);
    return res.json(avaliarVotosDecisivos(id, votacoes));
  });

  r.post("/voto-decisivo/avaliar", (req, res) => {
    const body = (req.body ?? {}) as { politicoId?: unknown; votacoes?: unknown };
    if (typeof body.politicoId !== "string" || !body.politicoId.trim() || !Array.isArray(body.votacoes))
      return res.status(400).json({ status: "erro",
        motivo: "Informe politicoId e votacoes[] (cada uma com placar, voto, regra de maioria e fonte oficial)." });
    return res.json(avaliarVotosDecisivos(body.politicoId, body.votacoes as VotacaoEntrada[]));
  });

  return r;
}

export function registerLista4Rodada2Routes(app: Express, deps: Lista4Rodada2Deps = {}): void {
  app.use("/api/lista4/rodada2", createLista4Rodada2Router(deps));
}
