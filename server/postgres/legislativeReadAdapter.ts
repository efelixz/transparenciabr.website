import { getPgPool } from "./client";
import { LegislativeMatterListItem, LegislativeListResponse, LegislativeSyncStatus } from "@shared/api";

export async function listLegislativeMatters(filters: {
  search?: string;
  house?: string;
  type?: string;
  status?: string;
  organ?: string;
  author?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
}): Promise<LegislativeListResponse> {
  const pool = getPgPool();
  const params: any[] = [];
  const whereClauses: string[] = [];

  let paramIdx = 1;

  if (filters.search) {
    whereClauses.push(`(
      summary ILIKE $${paramIdx} OR 
      matter_type ILIKE $${paramIdx} OR 
      current_status ILIKE $${paramIdx} OR
      current_organ ILIKE $${paramIdx}
    )`);
    params.push(`%${filters.search}%`);
    paramIdx++;
  }

  if (filters.house) {
    whereClauses.push(`house = $${paramIdx}`);
    params.push(filters.house);
    paramIdx++;
  }

  if (filters.type) {
    whereClauses.push(`matter_type = $${paramIdx}`);
    params.push(filters.type);
    paramIdx++;
  }

  if (filters.status) {
    whereClauses.push(`current_status ILIKE $${paramIdx}`);
    params.push(`%${filters.status}%`);
    paramIdx++;
  }

  if (filters.organ) {
    whereClauses.push(`current_organ ILIKE $${paramIdx}`);
    params.push(`%${filters.organ}%`);
    paramIdx++;
  }

  if (filters.author) {
    // authors is a jsonb array `[{ "nome": "..." }]`
    whereClauses.push(`authors::text ILIKE $${paramIdx}`);
    params.push(`%${filters.author}%`);
    paramIdx++;
  }

  const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : "";
  
  let orderBy = "updated_at DESC";
  if (filters.sort === "data") {
    orderBy = "presentation_date DESC NULLS LAST";
  }

  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.max(1, Math.min(50, filters.pageSize || 18));
  const offset = (page - 1) * pageSize;

  const countQuery = `SELECT count(*) as total FROM legislative_matters ${whereStr}`;
  const dataQuery = `
    SELECT * FROM legislative_matters 
    ${whereStr} 
    ORDER BY ${orderBy}
    LIMIT $${paramIdx} OFFSET $${paramIdx + 1}
  `;

  params.push(pageSize, offset);

  const filterParams = params.slice(0, paramIdx - 1);
  const [countResult, dataResult, totalsResult, groupsResult, sourcesResult] = await Promise.all([
    pool.query(countQuery, filterParams),
    pool.query(dataQuery, params),
    pool.query(`SELECT
      count(*) FILTER (WHERE current_status ILIKE '%tramit%')::int AS tramitation,
      count(*) FILTER (WHERE updated_at >= now() - interval '72 hours')::int AS recent
      FROM legislative_matters ${whereStr}`, filterParams),
    pool.query(`WITH filtered AS (SELECT * FROM legislative_matters ${whereStr})
      SELECT 'house' AS category, house AS label, count(*)::int AS total FROM filtered GROUP BY house
      UNION ALL SELECT 'type', matter_type, count(*)::int FROM filtered GROUP BY matter_type
      UNION ALL SELECT 'status', current_status, count(*)::int FROM filtered GROUP BY current_status`, filterParams),
    pool.query(`SELECT house, max(updated_at) AS collected_at FROM legislative_matters GROUP BY house`),
  ]);

  const total = parseInt(countResult.rows[0].total, 10);
  const items: LegislativeMatterListItem[] = dataResult.rows.map((row) => {
    let parsedAuthors: Array<{ nome: string }> = [];
    if (row.authors) {
      if (typeof row.authors === 'string') {
        try { parsedAuthors = JSON.parse(row.authors); } catch {}
      } else if (Array.isArray(row.authors)) {
        parsedAuthors = row.authors;
      }
    }

    return {
      id: `${row.house}-${row.external_id}`,
      casa: row.house as "camara" | "senado",
      codigoExibivel: `${row.matter_type.toUpperCase()} ${row.matter_number}/${row.matter_year}`,
      ementaOficial: row.summary || "Sem ementa disponível",
      tipoMateria: row.matter_type.toUpperCase(),
      sigla: row.matter_type.toUpperCase(),
      ano: row.matter_year,
      autor: parsedAuthors.length > 0 ? parsedAuthors[0].nome : "Não informado",
      autores: parsedAuthors,
      dataApresentacao: row.presentation_date ? new Date(row.presentation_date).toISOString() : undefined,
      atualizadoEm: new Date(row.updated_at).toISOString(),
      situacaoAtual: row.current_status || "Em tramitação",
      orgaoAtual: row.current_organ || "Não informado",
      linkOficial: row.source_url,
      camposAusentes: [],
      fonte: {
        nome: row.house === "camara" ? "Câmara dos Deputados" : "Senado Federal",
        casa: row.house as "camara" | "senado",
        endpoint: "/banco_dados",
        url: row.source_url || "",
        tipo: "api_oficial",
        coletadoEm: new Date(row.updated_at).toISOString(),
        atualizadoEm: new Date(row.updated_at).toISOString(),
        origem: "cache",
        idadeCacheSegundos: Math.max(0, Math.floor((Date.now() - new Date(row.updated_at).getTime()) / 1000)),
      }
    } as unknown as LegislativeMatterListItem;
  });

  const distribution = (category: string) => groupsResult.rows
    .filter((row) => row.category === category)
    .map((row) => ({ label: category === "house" ? (row.label === "camara" ? "Câmara" : "Senado") : (row.label || "Não informado"), total: row.total }));
  const sourceTime = (house: string) => {
    const value = sourcesResult.rows.find((row) => row.house === house)?.collected_at;
    return value ? new Date(value).toISOString() : null;
  };
  const times = sourcesResult.rows.map((row) => new Date(row.collected_at).toISOString()).sort();
  const syncStatus: LegislativeSyncStatus = {
    fontesAtivas: (["camara", "senado"] as const).map((casa) => ({
      casa, nome: casa === "camara" ? "Câmara dos Deputados" : "Senado Federal",
      ativo: Boolean(sourceTime(casa)),
      detalhe: sourceTime(casa) ? "Registros importados da API oficial. A data indica a coleta, não uma verificação de disponibilidade ao vivo." : "Sem registros importados.",
      ultimaColeta: sourceTime(casa),
    })),
    ultimaAtualizacao: times[times.length - 1] ?? null,
    status: times.length === 2 ? "ok" : times.length ? "parcial" : "erro",
  };

  return {
    items,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    aggregates: {
      totalRegistros: total,
      emTramitacao: totalsResult.rows[0].tramitation,
      pautadas: 0,
      comVotacao: 0,
      atualizadasRecentemente: totalsResult.rows[0].recent,
      distribuicaoPorCasa: distribution("house"),
      distribuicaoPorTipo: distribution("type"),
      distribuicaoPorStatus: distribution("status"),
      ultimasAtualizacoes: items.slice(0, 5)
    },
    syncStatus
  };
}
