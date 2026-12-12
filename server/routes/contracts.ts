import type { RequestHandler } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
import { normalizeCnpj } from "../postgres/publicIdentifiers";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data inválida");
const querySchema = z.object({
  search: z.string().trim().max(200).default(""),
  state: z.string().regex(/^[A-Z]{2}$/).optional(),
  city: z.string().trim().min(1).max(200).optional(),
  cnpj: z.string().max(32).optional(),
  dateFrom: dateSchema.optional(),
  dateTo: dateSchema.optional(),
  minValue: z.coerce.number().nonnegative().max(1e13).optional(),
  maxValue: z.coerce.number().nonnegative().max(1e13).optional(),
  sort: z.enum(["publicacao-desc", "publicacao-asc", "valor-desc", "valor-asc"]).default("publicacao-desc"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).refine((value) => !value.dateFrom || !value.dateTo || value.dateFrom <= value.dateTo, { message: "período invertido" })
  .refine((value) => value.minValue === undefined || value.maxValue === undefined || value.minValue <= value.maxValue, { message: "faixa de valor invertida" });

/** Ordenações permitidas. Chave vem do enum validado; nunca interpolar entrada crua. */
const ORDER_BY: Record<z.infer<typeof querySchema>["sort"], string> = {
  "publicacao-desc": "publication_date DESC, pncp_id",
  "publicacao-asc": "publication_date ASC, pncp_id",
  "valor-desc": "global_value DESC NULLS LAST, publication_date DESC, pncp_id",
  "valor-asc": "global_value ASC NULLS LAST, publication_date DESC, pncp_id",
};

export const getPublicContracts: RequestHandler = async (req, res, next) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Filtros de contratos inválidos." }); return; }
  let cnpj: string | undefined;
  try { cnpj = parsed.data.cnpj ? normalizeCnpj(parsed.data.cnpj) : undefined; }
  catch { res.status(400).json({ error: "CNPJ inválido." }); return; }
  const { search, state, city, dateFrom, dateTo, minValue, maxValue, sort, page, pageSize } = parsed.data;
  const params: unknown[] = []; const filters: string[] = [];
  if (search) {
    // Escapa curingas do ILIKE para a busca ser texto literal, não padrão.
    params.push(`%${search.replace(/[\\%_]/g, "\\$&")}%`);
    filters.push(`(contract_object ILIKE $${params.length} ESCAPE '\\' OR organization_name ILIKE $${params.length} ESCAPE '\\' OR supplier_name ILIKE $${params.length} ESCAPE '\\')`);
  }
  if (state) { params.push(state); filters.push(`state=$${params.length}`); }
  if (city) { params.push(city); filters.push(`lower(city)=lower($${params.length})`); }
  if (cnpj) { params.push(cnpj); filters.push(`supplier_cnpj=$${params.length}`); }
  if (dateFrom) { params.push(dateFrom); filters.push(`publication_date >= $${params.length}`); }
  if (dateTo) { params.push(dateTo); filters.push(`publication_date <= $${params.length}`); }
  if (minValue !== undefined) { params.push(minValue); filters.push(`global_value >= $${params.length}`); }
  if (maxValue !== undefined) { params.push(maxValue); filters.push(`global_value <= $${params.length}`); }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  try {
    const pool = getPgPool();
    const [count, data, coverage, summary, history] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM public_contracts ${where}`, params),
      pool.query(`SELECT pncp_id AS id,organization_name AS "organization",supplier_name AS "supplier",supplier_cnpj AS "supplierCnpj",contract_object AS "object",global_value::text AS "value",state,city,publication_date::text AS "publicationDate",source_url AS "sourceUrl",collected_at AS "collectedAt" FROM public_contracts ${where} ORDER BY ${ORDER_BY[sort]} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, pageSize, (page - 1) * pageSize]),
      pool.query("SELECT min(publication_date)::text AS start,max(publication_date)::text AS end,max(collected_at) AS collected,count(*)::int AS total FROM public_contracts"),
      // Resumo do recorte filtrado: soma só de quem tem valor publicado;
      // contrato sem valor conta à parte e nunca entra como zero.
      pool.query(`SELECT min(publication_date)::text AS start,max(publication_date)::text AS end,count(global_value)::int AS "withValue",coalesce(sum(global_value),0)::text AS "totalValue" FROM public_contracts ${where}`, params),
      // Histórico acumulado da cobertura importada, por ano de publicação,
      // dentro do mesmo recorte. Não é o histórico completo do ente público:
      // é o que já foi importado do PNCP até a última coleta.
      pool.query(`SELECT extract(year FROM publication_date)::int AS year,count(*)::int AS contracts,count(global_value)::int AS "withValue",coalesce(sum(global_value),0)::text AS "totalValue" FROM public_contracts ${where} GROUP BY 1 ORDER BY 1 ASC`, params),
    ]);
    const total = count.rows[0]?.total ?? 0;
    const summaryRow = summary.rows[0] ?? {};
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    res.json({
      items: data.rows,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      coverage: coverage.rows[0] ?? { start: null, end: null, collected: null, total: 0 },
      summary: {
        start: summaryRow.start ?? null,
        end: summaryRow.end ?? null,
        withValue: summaryRow.withValue ?? 0,
        withoutValue: Math.max(0, total - (summaryRow.withValue ?? 0)),
        totalValue: summaryRow.totalValue ?? "0",
      },
      history: (history.rows ?? []).filter((row: { year?: unknown }) => Number.isInteger(row?.year)),
      source: "Portal Nacional de Contratações Públicas — PNCP",
    });
  } catch (error) { next(error); }
};
