/**
 * Item 19 — API pública + export CSV (rotas prontas para integração).
 *
 * Desenho para o coordenador ligar em server/index.ts com UMA linha:
 *   app.use("/api/publico/v1", createPublicApiRouter({ providers, limiter }))
 *
 * - Somente leitura (GET). Nenhum provider é chamado sem limite: `limit`
 *   é clampado (máx. 500) e `offset` validado.
 * - Rate-limit injetado (reusar o limiter/Redis já existente no site).
 * - Toda resposta carrega citação: como citar a fonte original. O dado é
 *   da fonte oficial indicada em cada registro; o TransparênciaBR é o
 *   agregador, não a fonte primária.
 * - CSV passa por rowsToCsv (escape, anti-fórmula, sem coluna sensível).
 * - Providers são injetados: este módulo não acessa banco nem segredos.
 */
import { Router, type Request, type Response } from "express";
import { isSensitiveColumn, rowsToCsv } from "./csvExport";
import type { RateLimiter } from "./correction";

export interface PublicDataset {
  /** Slug estável, ex.: "politicos", "votacoes". */
  slug: string;
  title: string;
  description: string;
  /** Fonte primária dos registros, ex.: "TSE / Câmara dos Deputados / Senado Federal". */
  primarySource: string;
  columns: string[];
  fetchRows: (limit: number, offset: number) => Promise<Record<string, unknown>[]>;
}

export const PUBLIC_API_MAX_LIMIT = 500;
export const PUBLIC_API_DEFAULT_LIMIT = 100;

export const CITATION_TEXT =
  "Cite a fonte primária indicada em cada registro (campo fonte/fonte_url). " +
  "Agregação: TransparênciaBR (transparenciabr.website). Dados podem estar " +
  "incompletos onde a fonte oficial não publica; lacuna não é zero.";

export function parsePagination(query: Record<string, unknown>): { limit: number; offset: number } {
  const rawLimit = Number(query.limit);
  const rawOffset = Number(query.offset);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.min(Math.floor(rawLimit), PUBLIC_API_MAX_LIMIT)
    : PUBLIC_API_DEFAULT_LIMIT;
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
  return { limit, offset };
}

export function publicApiDocs(datasets: PublicDataset[]) {
  return {
    name: "TransparênciaBR — API pública",
    version: "v1",
    readOnly: true,
    citation: CITATION_TEXT,
    limits: {
      maxRowsPerRequest: PUBLIC_API_MAX_LIMIT,
      defaultRowsPerRequest: PUBLIC_API_DEFAULT_LIMIT,
      rateLimit: "Aplicado por IP pelo servidor; respostas 429 devem aguardar antes de repetir.",
      note: "Sem chave de API nesta versão. Uso em massa: prefira o CSV paginado e cache local.",
    },
    endpoints: [
      { method: "GET", path: "/api/publico/v1", description: "Esta documentação (JSON)." },
      ...datasets.flatMap((dataset) => [
        {
          method: "GET",
          path: `/api/publico/v1/${dataset.slug}?limit=&offset=`,
          description: `${dataset.title}. ${dataset.description}`,
          primarySource: dataset.primarySource,
          columns: dataset.columns.filter((c) => !isSensitiveColumn(c)),
        },
        {
          method: "GET",
          path: `/api/publico/v1/${dataset.slug}.csv?limit=&offset=`,
          description: `${dataset.title} em CSV (UTF-8, RFC 4180).`,
          primarySource: dataset.primarySource,
          columns: dataset.columns.filter((c) => !isSensitiveColumn(c)),
        },
      ]),
    ],
    gaps:
      "Cobertura depende da importação das fontes oficiais; conjuntos vazios retornam lista vazia, nunca dado estimado.",
  };
}

export interface PublicApiDeps {
  datasets: PublicDataset[];
  limiter?: RateLimiter;
  /** Chave de rate-limit a partir da requisição (o coordenador decide; ex.: hash do IP). */
  rateLimitKey?: (req: Request) => string;
}

export function createPublicApiRouter(deps: PublicApiDeps): Router {
  const router = Router();
  const bySlug = new Map(deps.datasets.map((dataset) => [dataset.slug, dataset]));

  const guard = (req: Request, res: Response): boolean => {
    if (!deps.limiter) return true;
    const key = deps.rateLimitKey ? deps.rateLimitKey(req) : "publico";
    if (deps.limiter.allow(key, Date.now())) return true;
    res.status(429).json({ error: "Limite de requisições atingido. Aguarde e tente de novo." });
    return false;
  };

  router.get("/", (req, res) => {
    if (!guard(req, res)) return;
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(publicApiDocs(deps.datasets));
  });

  router.get("/:slug.csv", async (req, res) => {
    if (!guard(req, res)) return;
    const dataset = bySlug.get(req.params.slug);
    if (!dataset) return res.status(404).json({ error: "Conjunto não encontrado." });
    const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
    const rows = await dataset.fetchRows(limit, offset);
    const { csv, droppedColumns } = rowsToCsv(rows, dataset.columns);
    if (droppedColumns.length) {
      // Auditoria sem valores: coluna sensível nunca sai, mesmo configurada.
      console.warn(`[api-publica] colunas sensíveis removidas de ${dataset.slug}: ${droppedColumns.join(",")}`);
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="transparenciabr-${dataset.slug}.csv"`);
    res.setHeader("X-Fonte-Primaria", dataset.primarySource);
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.send(csv);
  });

  router.get("/:slug", async (req, res) => {
    if (!guard(req, res)) return;
    const dataset = bySlug.get(req.params.slug);
    if (!dataset) return res.status(404).json({ error: "Conjunto não encontrado." });
    const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
    const rows = await dataset.fetchRows(limit, offset);
    // JSON também nunca expõe coluna fora da lista pública do conjunto.
    const safeRows = rows.map((row) =>
      Object.fromEntries(
        dataset.columns.filter((c) => c in row && !isSensitiveColumn(c)).map((c) => [c, row[c]]),
      ),
    );
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.json({
      dataset: dataset.slug,
      primarySource: dataset.primarySource,
      citation: CITATION_TEXT,
      limit,
      offset,
      count: safeRows.length,
      rows: safeRows,
    });
  });

  return router;
}
