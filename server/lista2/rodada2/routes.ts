/**
 * Lista 2 · Rodada 2 — rotas prontas para o coordenador montar:
 *
 *   import { registerLista2Rodada2Routes } from "./lista2/rodada2/routes";
 *   registerLista2Rodada2Routes(app);            // sem providers: lacuna explícita
 *   registerLista2Rodada2Routes(app, providers); // com loaders reais pós-deploy
 *
 * Sem provider, leitura devolve estrutura vazia com lacuna — nunca dado
 * inventado. POSTs são validação/cálculo puro (não gravam nada).
 */
import { Router, type Express, type Request, type Response } from "express";
import { montarRede, type ArestaRelacao, type NoRelacao } from "./relacoes";
import {
  estadoLicitacao,
  filtrarLicitacoesDaCidade,
  type Licitacao,
} from "./licitacoes";
import { coletarPublicacoes, type PublicacaoDiario } from "./diarioOficial";
import { montarCalendarioVigencia, montarComoIssoTeAfetaLei, type LeiVigencia } from "./vigenciaLeis";
import { resumirDivida, type ValorComFonte } from "./dividaPublica";

export interface Lista2Rodada2Providers {
  relacoes?: () => Promise<{ nos: NoRelacao[]; arestas: ArestaRelacao[] }>;
  licitacoes?: () => Promise<Licitacao[]>;
  diarioOficial?: () => Promise<PublicacaoDiario[]>;
  leisVigencia?: () => Promise<LeiVigencia[]>;
  dividaPublica?: () => Promise<Parameters<typeof resumirDivida>[0]>;
  /** Relógio injetável para testes; padrão: hoje em UTC. */
  hoje?: () => string;
}

const UF_VALIDA = /^[A-Z]{2}$/;

export function createLista2Rodada2Router(providers: Lista2Rodada2Providers = {}): Router {
  const router = Router();
  const hoje = () => providers.hoje?.() ?? new Date().toISOString().slice(0, 10);

  // Item 6 — rede de relações documentadas
  router.get("/lista2/rodada2/relacoes", async (_req: Request, res: Response) => {
    const dados = providers.relacoes ? await providers.relacoes() : { nos: [], arestas: [] };
    res.json(montarRede(dados.nos, dados.arestas));
  });
  router.post("/lista2/rodada2/relacoes/validar", (req: Request, res: Response) => {
    const corpo = (req.body || {}) as { nos?: NoRelacao[]; arestas?: ArestaRelacao[] };
    res.json(montarRede(corpo.nos ?? [], corpo.arestas ?? []));
  });

  // Item 7 — licitações abertas da cidade
  router.get("/lista2/rodada2/licitacoes/:uf/:ibgeId", async (req: Request, res: Response) => {
    const uf = String(req.params.uf || "").toUpperCase();
    const ibgeId = Number(req.params.ibgeId);
    if (!UF_VALIDA.test(uf) || !Number.isInteger(ibgeId) || ibgeId < 1000000 || ibgeId > 9999999) {
      res.status(400).json({ erro: "UF ou código IBGE de município inválido." });
      return;
    }
    const todas = providers.licitacoes ? await providers.licitacoes() : [];
    const daCidade = filtrarLicitacoesDaCidade(todas, { uf, municipioIbgeId: ibgeId }).map((item) => ({
      ...item.licitacao,
      correspondencia: item.correspondencia,
      estado: estadoLicitacao(item.licitacao, hoje()),
    }));
    res.json({
      uf,
      municipioIbgeId: ibgeId,
      licitacoes: daCidade,
      abertas: daCidade.filter((l) => l.estado === "aberta").length,
      lacuna: daCidade.length
        ? null
        : "Nenhuma licitação desta cidade nesta coleta do PNCP. Ausência aqui não prova que não haja edital publicado.",
    });
  });

  // Item 8 — Diário Oficial traduzido (fato × interpretação separados)
  router.get("/lista2/rodada2/diario-oficial", async (_req: Request, res: Response) => {
    const publicacoes = providers.diarioOficial ? await providers.diarioOficial() : [];
    const resultado = coletarPublicacoes(publicacoes);
    res.json({
      ...resultado,
      lacuna: resultado.publicacoes.length ? null : "Nenhuma publicação oficial coletada nesta base ainda.",
    });
  });
  router.post("/lista2/rodada2/diario-oficial/traduzir", (req: Request, res: Response) => {
    try {
      res.json(coletarPublicacoes(req.body));
    } catch (erro) {
      res.status(400).json({ erro: erro instanceof Error ? erro.message : "corpo inválido" });
    }
  });

  // Item 9 — calendário de vigência + Como isso te afeta
  router.get("/lista2/rodada2/leis/vigencia", async (_req: Request, res: Response) => {
    const leis = providers.leisVigencia ? await providers.leisVigencia() : [];
    res.json({
      ...montarCalendarioVigencia(leis, hoje()),
      lacuna: leis.length ? null : "Nenhuma lei com texto oficial coletado nesta base ainda.",
    });
  });
  router.post("/lista2/rodada2/leis/como-isso-te-afeta", (req: Request, res: Response) => {
    const lei = (req.body || {}) as LeiVigencia;
    if (!lei.rotulo || !lei.ementa) {
      res.status(400).json({ erro: "lei com rotulo e ementa é obrigatória" });
      return;
    }
    res.json(montarComoIssoTeAfetaLei(lei));
  });

  // Item 10 — dívida pública e juros
  router.get("/lista2/rodada2/divida-publica", async (_req: Request, res: Response) => {
    const entrada = providers.dividaPublica ? await providers.dividaPublica() : {};
    res.json(resumirDivida(entrada));
  });
  router.post("/lista2/rodada2/divida-publica/calcular", (req: Request, res: Response) => {
    const corpo = (req.body || {}) as {
      estoque?: ValorComFonte | null;
      jurosPeriodo?: (ValorComFonte & { diasPeriodo: number }) | null;
      populacao?: { habitantes: number; ano: number; fonte: ValorComFonte["fonte"] } | null;
    };
    res.json(resumirDivida(corpo));
  });

  return router;
}

export function registerLista2Rodada2Routes(app: Express, providers: Lista2Rodada2Providers = {}): void {
  app.use("/api", createLista2Rodada2Router(providers));
}
