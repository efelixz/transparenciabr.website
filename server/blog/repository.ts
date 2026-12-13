import { escapeLikePattern } from "../security/sqlLike";
import type { BlogPost } from "@shared/blog";
import { getPgPool } from "../postgres/client";

/**
 * Persistência do blog. O post inteiro vai em JSONB (contrato em
 * shared/blog.ts) com colunas de consulta para status/categoria/slug e
 * hash de idempotência por URL+tema da fonte.
 */

interface BlogPostRow {
  post: BlogPost;
}

export async function insertDraftIfNew(post: BlogPost, sourceHash: string): Promise<boolean> {
  const pool = getPgPool();
  const result = await pool.query(
    `INSERT INTO blog_posts (slug, status, category, source_hash, post, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
     ON CONFLICT (source_hash) DO NOTHING`,
    [post.slug, post.status, post.category, sourceHash, JSON.stringify(post), post.createdAt, post.updatedAt],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listPublishedPosts(filters: {
  category?: string;
  search?: string;
  limit?: number;
}): Promise<BlogPost[]> {
  const pool = getPgPool();
  const limit = Math.max(1, Math.min(filters.limit ?? 30, 100));
  const result = await pool.query<BlogPostRow>(
    `SELECT post FROM blog_posts
     WHERE status = 'publicado'
       AND ($1::text IS NULL OR category = $1)
       AND ($2::text IS NULL OR post->>'title' ILIKE '%' || $2 || '%' ESCAPE '\\'
            OR post->>'summary' ILIKE '%' || $2 || '%' ESCAPE '\\')
     ORDER BY (post->>'publishedAt') DESC NULLS LAST, created_at DESC
     LIMIT $3`,
    [filters.category ?? null, filters.search ? escapeLikePattern(filters.search) : null, limit],
  );
  return result.rows.map((row) => row.post);
}

export async function getPublishedPost(slug: string): Promise<BlogPost | null> {
  const pool = getPgPool();
  const result = await pool.query<BlogPostRow>(
    `SELECT post FROM blog_posts WHERE slug = $1 AND status = 'publicado' LIMIT 1`,
    [slug],
  );
  return result.rows[0]?.post ?? null;
}

export async function listReviewQueue(): Promise<BlogPost[]> {
  const pool = getPgPool();
  const result = await pool.query<BlogPostRow>(
    `SELECT post FROM blog_posts WHERE status IN ('rascunho', 'em_revisao')
     ORDER BY created_at ASC LIMIT 100`,
  );
  return result.rows.map((row) => row.post);
}

export async function getPostBySlugAnyStatus(slug: string): Promise<BlogPost | null> {
  const pool = getPgPool();
  const result = await pool.query<BlogPostRow>(
    `SELECT post FROM blog_posts WHERE slug = $1 LIMIT 1`,
    [slug],
  );
  return result.rows[0]?.post ?? null;
}

export async function savePost(post: BlogPost): Promise<void> {
  const pool = getPgPool();
  await pool.query(
    `UPDATE blog_posts SET status = $2, post = $3::jsonb, updated_at = $4 WHERE slug = $1`,
    [post.slug, post.status, JSON.stringify(post), post.updatedAt],
  );
}

export async function recordCollectionRun(report: unknown): Promise<void> {
  const pool = getPgPool();
  await pool.query(`INSERT INTO blog_collection_runs (report) VALUES ($1::jsonb)`, [
    JSON.stringify(report),
  ]);
}
