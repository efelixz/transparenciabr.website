/**
 * Rodada 2 — rotas prontas para o coordenador montar em server/index.ts:
 *
 *   import { createRodada2Router } from "./rodada2/routes";
 *   app.use("/api", createRodada2Router({ ...providers }));
 *
 * Sem provider, as rotas de leitura devolvem estrutura vazia com lacuna
 * explícita — nunca dado inventado. As rotas POST são só validação pura
 * (não gravam nada): servem ao fluxo editorial antes de persistir.
 */
import { Router, type Request, type Response } from "express";
import { avaliarDiscursoVoto, type ContextoRevisado, type LeituraEditorial, type PosicaoDocumentada, type VotoNominalDocumentado } from "./discursoVoto";
import { transicionarStatus, type Contraditorio, type EvidenciaPromessa, type Promessa, type StatusPromessa } from "./promessas";
import { inventarioAssembleiasEstaduais, resumoCobertura } from "./casasLegislativas";
import { montarPayloadMunicipio, type EntradaMunicipio } from "./municipio";

export interface Rodada2Providers {
  discursoVotoPorSlug?: (slug: string) => Promise<Array<{ posicao: PosicaoDocumentada; voto: VotoNominalDocumentado; contexto?: ContextoRevisado | null; leituraEditorial?: LeituraEditorial | null }>>;
  promessasPorSlug?: (slug: string) => Promise<Promessa[]>;
  municipio?: (uf: string, municipioIbgeId: number) => Promise<EntradaMunicipio | null>;
}

const UF_VALIDA = /^[A-Z]{2}$/;

export function createRodada2Router(providers: Rodada2Providers = {}): Router {
  const router = Router();

  router.get("/rodada2/casas-legislativas", (_req: Request, res: Response) => {
    const casas = inventarioAssembleiasEstaduais();
    res.json({ casas, resumo: resumoCobertura(casas) });
  });

  router.get("/rodada2/discurso-voto/:slug", async (req: Request, res: Response) => {
    const itens = providers.discursoVotoPorSlug ? await providers.discursoVotoPorSlug(String(req.params.slug)) : [];
    res.json({
      politicoSlug: req.params.slug,
      itens: itens.map((item) => ({ ...item, avaliacao: avaliarDiscursoVoto(item) })),
      lacuna: itens.length ? null : "Nenhum par posição×voto documentado para este político nesta base.",
    });
  });

  router.post("/rodada2/discurso-voto/avaliar", (req: Request, res: Response) => {
    const corpo = (req.body || {}) as Parameters<typeof avaliarDiscursoVoto>[0];
    res.json(avaliarDiscursoVoto(corpo));
  });

  router.get("/rodada2/promessas/:slug", async (req: Request, res: Response) => {
    const promessas = providers.promessasPorSlug ? await providers.promessasPorSlug(String(req.params.slug)) : [];
    res.json({
      politicoSlug: req.params.slug,
      promessas,
      lacuna: promessas.length ? null : "Nenhuma promessa documentada para este político nesta base.",
    });
  });

  router.post("/rodada2/promessas/validar-transicao", (req: Request, res: Response) => {
    const corpo = (req.body || {}) as {
      promessa: Promessa;
      para: StatusPromessa;
      em: string;
      revisor: string;
      evidencias: EvidenciaPromessa[];
      contraditorio: Contraditorio;
    };
    if (!corpo.promessa) {
      res.status(400).json({ ok: false, erros: ["promessa ausente no corpo"], promessa: null });
      return;
    }
    const resultado = transicionarStatus(corpo.promessa, corpo);
    res.status(resultado.ok ? 200 : 422).json(resultado);
  });

  router.get("/rodada2/municipio/:uf/:ibgeId", async (req: Request, res: Response) => {
    const uf = String(req.params.uf || "").toUpperCase();
    const ibgeId = Number(req.params.ibgeId);
    if (!UF_VALIDA.test(uf) || !Number.isInteger(ibgeId) || ibgeId < 1000000 || ibgeId > 9999999) {
      res.status(400).json({ erro: "UF ou código IBGE de município inválido." });
      return;
    }
    const entrada = providers.municipio ? await providers.municipio(uf, ibgeId) : null;
    if (!entrada) {
      res.json(
        montarPayloadMunicipio({
          uf,
          municipioNome: "Município não identificado nesta base",
          municipioIbgeId: ibgeId,
        }),
      );
      return;
    }
    res.json(montarPayloadMunicipio(entrada));
  });

  return router;
}
