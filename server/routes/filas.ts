/**
 * Backend completo pré-Coolify — rotas das filas persistidas em Postgres:
 * correção cidadã, zeladoria, newsletter/outbox e promessas.
 *
 * Gate editorial/moderação mantido por construção:
 * - Escrita pública (correção, zeladoria, assinatura de newsletter) só
 *   existe com a flag do ambiente ligada
 *   (CORRECOES_PUBLICAS_ENABLED / ZELADORIA_PUBLICA_ENABLED /
 *   NEWSLETTER_ASSINATURA_ENABLED = "true"). Desligada por padrão:
 *   abrir escrita pública é decisão de Jefferson, com revisor nomeado.
 *   Mesmo ligada, a submissão passa pela validação de domínio
 *   (honeypot, tempo mínimo, rate-limit por IP hasheado) e nasce
 *   `pendente` — nunca publica, nunca encaminha, nunca envia.
 * - Fila e decisão são só admin (requireAdmin injetado); decisão exige
 *   justificativa e fica na trilha append-only do registro.
 * - Newsletter: assinatura com opt-in explícito e texto versionado do
 *   servidor; descadastro neutro/idempotente; outbox é local (canal
 *   externo recusado no domínio) e a visão admin mascara o e-mail.
 * - Promessas: cadastro/transição só admin, validados pelo domínio
 *   (fonte, data, evidência, contraditório). Leitura pública segue na
 *   rota existente /api/rodada2/promessas/:slug, agora com provider PG.
 */
import { createHash } from "node:crypto";
import { Router, type Request, type RequestHandler } from "express";
import {
  decideCorrection,
  submitCorrection,
  SlidingWindowRateLimiter,
  type CorrectionStatus,
} from "../rodada4/correction";
import {
  decidirZeladoria,
  submeterZeladoria,
  type StatusZeladoria,
} from "../lista3/rodada4/zeladoria";
import {
  enfileirarEdicaoLocal,
  TEXTO_CONSENTIMENTO,
  VERSAO_TEXTO_CONSENTIMENTO,
  type EdicaoNewsletter,
} from "../lista3/rodada1/newsletter";
import {
  errosDaPromessa,
  transicionarStatus,
  type Promessa,
  type StatusPromessa,
} from "../rodada2/promessas";
import {
  assinaturaNewsletterPublica,
  createPgCorrectionStore,
  createPgNewsletterStore,
  createPgPromessasStore,
  createPgZeladoriaStore,
  type NewsletterStore,
  type PromessasStore,
} from "../postgres/queueStores";
import type { CorrectionStore } from "../rodada4/correction";
import type { ZeladoriaStore } from "../lista3/rodada4/zeladoria";
import { requireAdmin } from "../security/auth";

export type FilasDeps = {
  correcoes?: CorrectionStore;
  zeladoria?: ZeladoriaStore;
  newsletter?: NewsletterStore;
  promessas?: PromessasStore;
  requireReviewer?: RequestHandler;
  env?: NodeJS.ProcessEnv;
  agora?: () => string;
};

const flag = (env: NodeJS.ProcessEnv, nome: string) => env[nome] === "true";

/** Chave de rate-limit sem guardar IP puro (só o hash entra no limiter). */
export function chaveRateLimit(req: Request): string {
  return createHash("sha256").update(req.ip ?? "sem-ip").digest("hex").slice(0, 32);
}

const escritaFechada = (res: Parameters<RequestHandler>[1], oQue: string) =>
  res.status(503).json({
    erro: `${oQue} ainda não está aberto ao público neste ambiente.`,
    detalhe:
      "A fila, a persistência e a revisão admin estão prontas; abrir a escrita pública é decisão registrada do responsável, com revisor nomeado.",
  });

export function createFilasRouter(deps: FilasDeps = {}): Router {
  const env = deps.env ?? process.env;
  const agora = deps.agora ?? (() => new Date().toISOString());
  const reviewerGate = deps.requireReviewer ?? requireAdmin;
  const correcoes = deps.correcoes ?? createPgCorrectionStore();
  const zeladoria = deps.zeladoria ?? createPgZeladoriaStore();
  const newsletter = deps.newsletter ?? createPgNewsletterStore();
  const promessas = deps.promessas ?? createPgPromessasStore();
  const limiterCorrecoes = new SlidingWindowRateLimiter(5, 60 * 60 * 1000);
  const limiterZeladoria = new SlidingWindowRateLimiter(5, 60 * 60 * 1000);
  const limiterNewsletter = new SlidingWindowRateLimiter(10, 60 * 60 * 1000);

  const router = Router();

  /* ------------------------------------------------------ correções */
  router.post("/correcoes", async (req, res, next) => {
    try {
      if (!flag(env, "CORRECOES_PUBLICAS_ENABLED")) return escritaFechada(res, "O pedido de correção");
      const result = await submitCorrection(correcoes, limiterCorrecoes, chaveRateLimit(req), req.body ?? {});
      if (!result.ok) return res.status(result.rateLimited ? 429 : 422).json({ errors: result.errors });
      return res.status(201).json({
        id: result.request.id,
        status: result.request.status,
        message: "Pedido recebido e na fila de revisão. Nada foi publicado automaticamente.",
      });
    } catch (error) {
      return next(error);
    }
  });
  router.get("/admin/correcoes/fila", reviewerGate, async (req, res, next) => {
    try {
      const status = (typeof req.query.status === "string" ? req.query.status : "pendente") as CorrectionStatus;
      const items = await correcoes.listByStatus(status, 100);
      return res.json({ status, count: items.length, items });
    } catch (error) {
      return next(error);
    }
  });
  router.post("/admin/correcoes/:id/decisao", reviewerGate, async (req, res, next) => {
    try {
      const result = await decideCorrection(
        correcoes,
        String(req.params.id),
        req.body?.decision as CorrectionStatus,
        typeof req.body?.note === "string" ? req.body.note : "",
      );
      if (!result.ok) return res.status(422).json({ error: result.error });
      return res.json({ id: result.request.id, status: result.request.status, trail: result.request.trail });
    } catch (error) {
      return next(error);
    }
  });

  /* ------------------------------------------------------ zeladoria */
  router.post("/zeladoria/reportes", async (req, res, next) => {
    try {
      if (!flag(env, "ZELADORIA_PUBLICA_ENABLED")) return escritaFechada(res, "O reporte de zeladoria");
      const result = await submeterZeladoria(zeladoria, limiterZeladoria, chaveRateLimit(req), req.body ?? {});
      if (!result.ok) return res.status(result.rateLimited ? 429 : 422).json({ errors: result.errors });
      return res.status(201).json({
        id: result.reporte.id,
        status: result.reporte.status,
        message: "Reporte recebido e na fila de moderação. Nada foi publicado nem encaminhado.",
      });
    } catch (error) {
      return next(error);
    }
  });
  router.get("/admin/zeladoria/fila", reviewerGate, async (req, res, next) => {
    try {
      const status = (typeof req.query.status === "string" ? req.query.status : "pendente") as StatusZeladoria;
      const items = await zeladoria.listByStatus(status, 100);
      return res.json({ status, count: items.length, items });
    } catch (error) {
      return next(error);
    }
  });
  router.post("/admin/zeladoria/:id/decisao", reviewerGate, async (req, res, next) => {
    try {
      const result = await decidirZeladoria(
        zeladoria,
        String(req.params.id),
        req.body?.decision as StatusZeladoria,
        typeof req.body?.note === "string" ? req.body.note : "",
      );
      if (!result.ok) return res.status(422).json({ error: result.error });
      return res.json({ id: result.reporte.id, status: result.reporte.status, trail: result.reporte.trail });
    } catch (error) {
      return next(error);
    }
  });

  /* ----------------------------------------------------- newsletter */
  router.get("/newsletter/consentimento", (_req, res) => {
    res.json({
      texto: TEXTO_CONSENTIMENTO,
      textoVersao: VERSAO_TEXTO_CONSENTIMENTO,
      assinaturaAberta: flag(env, "NEWSLETTER_ASSINATURA_ENABLED"),
      envioExterno: "desativado",
    });
  });
  router.post("/newsletter/assinaturas", async (req, res, next) => {
    try {
      if (!flag(env, "NEWSLETTER_ASSINATURA_ENABLED")) return escritaFechada(res, "A assinatura da newsletter");
      if (!limiterNewsletter.allow(chaveRateLimit(req), Date.now())) {
        return res.status(429).json({ erro: "Muitas tentativas em pouco tempo. Tente mais tarde." });
      }
      const result = await newsletter.registrar({
        email: typeof req.body?.email === "string" ? req.body.email : "",
        cidade: typeof req.body?.cidade === "string" ? req.body.cidade : "",
        optInExplicito: req.body?.optInExplicito === true,
        // Versão e instante são do servidor: o cliente não forja consentimento.
        textoVersao: VERSAO_TEXTO_CONSENTIMENTO,
        consentidoEm: agora(),
        origem: "formulario_site",
      });
      if (!result.ok) return res.status(422).json({ erro: result.motivo });
      return res.status(202).json({
        assinatura: assinaturaNewsletterPublica(result.assinatura),
        nota: "Assinatura registrada com opt-in explícito. O envio externo ainda está desativado; nada é enviado sem provedor aprovado.",
      });
    } catch (error) {
      return next(error);
    }
  });
  router.post("/newsletter/descadastrar", async (req, res, next) => {
    try {
      // Neutro e idempotente: não confirma se o e-mail estava assinado.
      await newsletter.descadastrar(
        typeof req.body?.email === "string" ? req.body.email : "",
        typeof req.body?.cidade === "string" ? req.body.cidade : "",
        agora(),
      );
      return res.status(202).json({ ok: true, nota: "Se havia assinatura ativa para esse e-mail e cidade, ela foi descadastrada." });
    } catch (error) {
      return next(error);
    }
  });
  router.get("/admin/newsletter/assinaturas", reviewerGate, async (req, res, next) => {
    try {
      const cidade = typeof req.query.cidade === "string" ? req.query.cidade : undefined;
      const assinaturas = await newsletter.listarAssinaturas(cidade);
      return res.json({ count: assinaturas.length, assinaturas: assinaturas.map(assinaturaNewsletterPublica) });
    } catch (error) {
      return next(error);
    }
  });
  router.get("/admin/newsletter/outbox", reviewerGate, async (_req, res, next) => {
    try {
      const itens = await newsletter.listarOutbox(200);
      return res.json({ count: itens.length, itens, envioExterno: "desativado" });
    } catch (error) {
      return next(error);
    }
  });
  // Enfileira uma edição JÁ aprovada (id/cidade) na outbox local. Gerar o
  // conteúdo da edição exige conteúdo aprovado do loader — sem isso, o
  // admin só enfileira referência de edição existente, nunca pauta inventada.
  router.post("/admin/newsletter/outbox/enfileirar", reviewerGate, async (req, res, next) => {
    try {
      const edicaoId = typeof req.body?.edicaoId === "string" ? req.body.edicaoId.trim() : "";
      const cidade = typeof req.body?.cidade === "string" ? req.body.cidade.trim() : "";
      if (!edicaoId || !cidade) return res.status(422).json({ erro: "Informe edicaoId e cidade da edição aprovada." });
      const edicao = { id: edicaoId, cidade } as EdicaoNewsletter;
      const assinaturas = await newsletter.listarAssinaturas(cidade);
      const existentes = await newsletter.listarOutbox(500);
      const fila = enfileirarEdicaoLocal(edicao, assinaturas, existentes, { agora: agora() });
      if (!fila.ok) return res.status(422).json({ erro: fila.motivo });
      const inseridos = await newsletter.enfileirar(fila.novos);
      return res.json({ enfileirados: inseridos, ignorados: fila.ignorados, envioExterno: "desativado" });
    } catch (error) {
      return next(error);
    }
  });

  /* ------------------------------------------------------ promessas */
  router.get("/admin/promessas", reviewerGate, async (_req, res, next) => {
    try {
      const items = await promessas.listar(200);
      return res.json({ count: items.length, items });
    } catch (error) {
      return next(error);
    }
  });
  router.post("/admin/promessas", reviewerGate, async (req, res, next) => {
    try {
      const promessa = (req.body ?? {}) as Promessa;
      const erros = errosDaPromessa(promessa);
      if (!["registrada", "em_andamento"].includes(promessa.status)) {
        erros.push("promessa nova nasce 'registrada' ou 'em_andamento'; status final só por transição com evidência");
      }
      if (!Array.isArray(promessa.historico)) erros.push("promessa.historico deve ser lista (pode ser vazia)");
      if (erros.length) return res.status(422).json({ erros });
      if (await promessas.get(promessa.id)) return res.status(409).json({ erro: "Já existe promessa com esse id." });
      await promessas.salvar(promessa);
      return res.status(201).json({ promessa });
    } catch (error) {
      return next(error);
    }
  });
  router.post("/admin/promessas/:id/transicao", reviewerGate, async (req, res, next) => {
    try {
      const atual = await promessas.get(String(req.params.id));
      if (!atual) return res.status(404).json({ erro: "Promessa não encontrada." });
      const revisor = (req as Request & { user?: { id: string } }).user?.id;
      const resultado = transicionarStatus(atual, {
        para: req.body?.para as StatusPromessa,
        em: typeof req.body?.em === "string" ? req.body.em : agora().slice(0, 10),
        revisor: revisor ? `admin:${revisor}` : "admin",
        evidencias: Array.isArray(req.body?.evidencias) ? req.body.evidencias : [],
        contraditorio: req.body?.contraditorio ?? { resultado: "nao_buscado" },
      });
      if (!resultado.ok || !resultado.promessa) return res.status(422).json({ erros: resultado.erros });
      await promessas.salvar(resultado.promessa);
      return res.json({ promessa: resultado.promessa });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
