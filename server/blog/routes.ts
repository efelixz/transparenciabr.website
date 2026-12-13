import type { Express, Request, Response } from "express";
import { BLOG_CATEGORIES } from "@shared/blog";
import { buildBlogRss, publishPost } from "./core";
import { montarRobotsTxt, montarSitemapXml } from "@shared/seo";
import {
  getPostBySlugAnyStatus,
  getPublishedPost,
  listPublishedPosts,
  listReviewQueue,
  savePost,
} from "./repository";
import { requireAdmin } from "../security/auth";

const SITE_URL = process.env.SITE_URL || "https://transparenciabr.website";

function dbUnavailable(res: Response) {
  return res.status(503).json({
    error: "Blog indisponível no momento.",
    detail: "Nenhum post é exibido sem a base de dados; tente novamente mais tarde.",
    posts: [],
  });
}

export function registerBlogRoutes(app: Express): void {
  app.get("/api/blog", async (req: Request, res: Response) => {
    const category = typeof req.query.categoria === "string" ? req.query.categoria : undefined;
    const search = typeof req.query.q === "string" ? req.query.q.slice(0, 120) : undefined;
    if (category && !(BLOG_CATEGORIES as readonly string[]).includes(category)) {
      return res.status(400).json({ error: "Categoria inválida.", categories: BLOG_CATEGORIES });
    }
    try {
      const posts = await listPublishedPosts({ category, search });
      return res.json({
        posts,
        categories: BLOG_CATEGORIES,
        empty: posts.length === 0,
        note:
          posts.length === 0
            ? "Nenhum post publicado ainda. Rascunhos só aparecem após revisão editorial registrada."
            : undefined,
      });
    } catch {
      return dbUnavailable(res);
    }
  });

  app.get("/api/blog/:slug", async (req: Request, res: Response) => {
    try {
      const post = await getPublishedPost(String(req.params.slug));
      if (!post) return res.status(404).json({ error: "Post não encontrado ou ainda não publicado." });
      return res.json({ post });
    } catch {
      return dbUnavailable(res);
    }
  });

  app.get("/blog/rss.xml", async (_req: Request, res: Response) => {
    try {
      const posts = await listPublishedPosts({ limit: 50 });
      res.type("application/rss+xml").send(buildBlogRss(posts, SITE_URL));
    } catch {
      res.type("application/rss+xml").send(buildBlogRss([], SITE_URL));
    }
  });

  // Lista 5 · Rodada 3: sitemap completo das rotas públicas + posts
  // publicados (shared/seo.ts). Sem banco, as rotas públicas continuam
  // no sitemap — só os posts somem, nunca o contrário.
  app.get("/sitemap.xml", async (_req: Request, res: Response) => {
    try {
      const posts = await listPublishedPosts({ limit: 100 });
      res.type("application/xml").send(montarSitemapXml(posts, SITE_URL));
    } catch {
      res.type("application/xml").send(montarSitemapXml([], SITE_URL));
    }
  });

  app.get("/robots.txt", (_req: Request, res: Response) => {
    res.type("text/plain").send(montarRobotsTxt(SITE_URL));
  });

  // Fila de revisão editorial: só admin, aprovação registrada com revisor.
  app.get("/api/admin/blog/revisao", requireAdmin, async (_req: Request, res: Response) => {
    try {
      return res.json({ queue: await listReviewQueue() });
    } catch {
      return dbUnavailable(res);
    }
  });

  app.post("/api/admin/blog/:slug/aprovar", requireAdmin, async (req: Request, res: Response) => {
    const reviewerId = (req as Request & { user?: { id: string } }).user?.id;
    if (!reviewerId) return res.status(401).json({ error: "Revisor não identificado." });
    try {
      const post = await getPostBySlugAnyStatus(String(req.params.slug));
      if (!post) return res.status(404).json({ error: "Post não encontrado." });
      if (post.status === "publicado") return res.status(409).json({ error: "Post já publicado." });
      const published = publishPost(post, reviewerId, new Date().toISOString());
      await savePost(published);
      return res.json({ post: published });
    } catch (error) {
      return res.status(422).json({
        error: error instanceof Error ? error.message : "Gate editorial bloqueou a publicação.",
      });
    }
  });

  app.post("/api/admin/blog/:slug/rejeitar", requireAdmin, async (req: Request, res: Response) => {
    const reviewerId = (req as Request & { user?: { id: string } }).user?.id;
    if (!reviewerId) return res.status(401).json({ error: "Revisor não identificado." });
    try {
      const post = await getPostBySlugAnyStatus(String(req.params.slug));
      if (!post) return res.status(404).json({ error: "Post não encontrado." });
      const now = new Date().toISOString();
      const rejected = {
        ...post,
        status: "rejeitado" as const,
        reviewerId,
        reviewedAt: now,
        updatedAt: now,
      };
      await savePost(rejected);
      return res.json({ post: rejected });
    } catch {
      return dbUnavailable(res);
    }
  });
}
