import type { Express, Request, RequestHandler, Response } from "express";
import type { BlogPost } from "@shared/blog";
import { newsletterDeAprovados, podcastDeAprovados, videoCurtoDeAprovado } from "./derivados";
import { avaliarFontesBlog, planoColetaBlog } from "./fontesOficiais";
import { auditarDossiesSeed, listarMonitoramento } from "./monitoramento";
import {
  buscarPostsPublicados,
  montarPostPublico,
  rssBlogPublicados,
  sitemapBlogPublicados,
} from "./postPublico";
import {
  aplicarDecisaoRevisao,
  montarFilaRevisao,
  type EntradaTrilhaRevisao,
} from "./revisao";

/**
 * Lista 50 · Rodada 4 (itens 31–40) — rotas prontas, fiação do coordenador:
 *
 *   import { registerLista50Rodada4Routes } from "./lista50/rodada4/routes";
 *   registerLista50Rodada4Routes(app, {
 *     requireAdmin,                       // server/security/auth.ts
 *     listarPosts: ...,                   // blog/repository (publicados+fila)
 *     obterPost: getPostBySlugAnyStatus,  // blog/repository
 *     salvarPost: savePost,               // blog/repository
 *     registrarTrilha: ...,               // persistir EntradaTrilhaRevisao
 *   });
 *
 * Sem deps de leitura, responde lacuna honesta (nunca inventa post).
 * Nenhuma rota envia e-mail, publica sem revisor ou promove monitoramento.
 * As rotas públicas reaplicam o filtro "só publicado" na camada.
 */
export interface Lista50Rodada4Deps {
  requireAdmin: RequestHandler;
  /** Todos os posts que o loader quiser entregar; o filtro é da camada. */
  listarPosts?: () => Promise<BlogPost[]>;
  obterPost?: (slug: string) => Promise<BlogPost | null>;
  salvarPost?: (post: BlogPost) => Promise<void>;
  registrarTrilha?: (entrada: EntradaTrilhaRevisao) => Promise<void>;
  listarTrilha?: () => Promise<EntradaTrilhaRevisao[]>;
  siteUrl?: string;
  agora?: () => Date;
}

const SITE_URL_PADRAO = "https://transparenciabr.website";

export function registerLista50Rodada4Routes(
  app: Express,
  deps: Lista50Rodada4Deps,
): void {
  const siteUrl = (deps.siteUrl ?? SITE_URL_PADRAO).replace(/\/$/, "");
  const agora = () => (deps.agora?.() ?? new Date()).toISOString();

  const carregar = async (res: Response): Promise<BlogPost[] | null> => {
    if (!deps.listarPosts) {
      res.json({
        status: "lacuna",
        lacunas: ["Loader de posts não ligado pelo coordenador; nenhum post é exibido sem a base."],
        posts: [],
      });
      return null;
    }
    try {
      return await deps.listarPosts();
    } catch {
      res.status(503).json({ error: "Blog indisponível no momento.", posts: [] });
      return null;
    }
  };

  // 31 — fontes oficiais e estado de conferência (público, transparência).
  app.get("/api/lista50/rodada4/blog/fontes", (_req: Request, res: Response) => {
    res.json({ fontes: avaliarFontesBlog(), plano: planoColetaBlog() });
  });

  // 34 — categorias + busca, só publicados.
  app.get("/api/lista50/rodada4/blog", async (req: Request, res: Response) => {
    const posts = await carregar(res);
    if (!posts) return;
    const resultado = buscarPostsPublicados(posts, {
      categoria: typeof req.query.categoria === "string" ? req.query.categoria : null,
      q: typeof req.query.q === "string" ? req.query.q : null,
    });
    if (resultado.erro) return res.status(400).json({ error: resultado.erro, ...resultado });
    return res.json(resultado);
  });

  // 33 — post público com fontes/divergência/contraditório visíveis.
  app.get("/api/lista50/rodada4/blog/post/:slug", async (req: Request, res: Response) => {
    const posts = await carregar(res);
    if (!posts) return;
    const post = posts.find((p) => p.slug === String(req.params.slug));
    const publico = post ? montarPostPublico(post) : null;
    if (!publico)
      return res.status(404).json({ error: "Post não encontrado ou ainda não publicado." });
    return res.json({ post: publico });
  });

  // 35 — RSS/sitemap do blog, só publicados.
  app.get("/api/lista50/rodada4/blog/rss.xml", async (_req: Request, res: Response) => {
    const posts = deps.listarPosts ? await deps.listarPosts().catch(() => []) : [];
    res.type("application/rss+xml").send(rssBlogPublicados(posts, siteUrl));
  });
  app.get("/api/lista50/rodada4/blog/sitemap.xml", async (_req: Request, res: Response) => {
    const posts = deps.listarPosts ? await deps.listarPosts().catch(() => []) : [];
    res.type("application/xml").send(sitemapBlogPublicados(posts, siteUrl));
  });

  // 39–40 — monitoramento rotulado e auditoria dos dossiês seed.
  app.get("/api/lista50/rodada4/monitoramento", async (_req: Request, res: Response) => {
    const posts = await carregar(res);
    if (!posts) return;
    return res.json(listarMonitoramento(posts));
  });
  app.get("/api/lista50/rodada4/dossies-seed", (_req: Request, res: Response) => {
    res.json(auditarDossiesSeed());
  });

  // 32 — fila de revisão (admin): listar, aprovar, rejeitar com motivo, trilha.
  app.get(
    "/api/lista50/rodada4/admin/revisao",
    deps.requireAdmin,
    async (_req: Request, res: Response) => {
      const posts = await carregar(res);
      if (!posts) return;
      const trilha = deps.listarTrilha ? await deps.listarTrilha().catch(() => []) : [];
      return res.json({
        ...montarFilaRevisao(posts),
        trilha,
        trilhaPersistida: Boolean(deps.listarTrilha),
      });
    },
  );

  const decidir =
    (decisao: "aprovar" | "rejeitar") =>
    async (req: Request, res: Response) => {
      const revisorId = (req as Request & { user?: { id: string } }).user?.id;
      if (!revisorId) return res.status(401).json({ error: "Revisor não identificado." });
      if (!deps.obterPost || !deps.salvarPost)
        return res.status(503).json({
          error: "Persistência do blog não ligada pelo coordenador; decisão não aplicada.",
        });
      const post = await deps.obterPost(String(req.params.slug)).catch(() => null);
      if (!post) return res.status(404).json({ error: "Post não encontrado." });
      const motivo =
        typeof (req.body as { motivo?: unknown })?.motivo === "string"
          ? (req.body as { motivo: string }).motivo
          : null;
      const resultado = aplicarDecisaoRevisao(post, decisao, revisorId, agora(), motivo);
      if (!resultado.ok) return res.status(422).json({ error: resultado.motivo });
      await deps.salvarPost(resultado.post);
      let trilhaPersistida = false;
      if (deps.registrarTrilha) {
        await deps.registrarTrilha(resultado.trilha);
        trilhaPersistida = true;
      }
      return res.json({ post: resultado.post, trilha: resultado.trilha, trilhaPersistida });
    };

  app.post("/api/lista50/rodada4/admin/revisao/:slug/aprovar", deps.requireAdmin, decidir("aprovar"));
  app.post("/api/lista50/rodada4/admin/revisao/:slug/rejeitar", deps.requireAdmin, decidir("rejeitar"));

  // 36–38 — derivados só de aprovados (admin gera; nada é enviado).
  app.post(
    "/api/lista50/rodada4/admin/derivados/newsletter",
    deps.requireAdmin,
    async (req: Request, res: Response) => {
      const posts = await carregar(res);
      if (!posts) return;
      const body = (req.body ?? {}) as { cidade?: string; data?: string };
      return res.json(
        newsletterDeAprovados(posts, {
          cidade: body.cidade ?? "",
          data: body.data ?? "",
          agora: agora(),
        }),
      );
    },
  );
  app.post(
    "/api/lista50/rodada4/admin/derivados/podcast",
    deps.requireAdmin,
    async (req: Request, res: Response) => {
      const posts = await carregar(res);
      if (!posts) return;
      const body = (req.body ?? {}) as { data?: string; cidade?: string; vozTipo?: string };
      return res.json(
        podcastDeAprovados(posts, {
          data: body.data ?? "",
          cidade: body.cidade ?? null,
          vozTipo: body.vozTipo,
        }),
      );
    },
  );
  app.post(
    "/api/lista50/rodada4/admin/derivados/video-curto/:slug",
    deps.requireAdmin,
    async (req: Request, res: Response) => {
      const posts = await carregar(res);
      if (!posts) return;
      const post = posts.find((p) => p.slug === String(req.params.slug)) ?? null;
      return res.json(videoCurtoDeAprovado(post));
    },
  );
}
