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

  const [countResult, dataResult] = await Promise.all([
    pool.query(countQuery, params.slice(0, paramIdx - 1)),
    pool.query(dataQuery, params),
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
        origem: "source",
        idadeCacheSegundos: 0,
      }
    };
  });

  // Calculate aggregates over the returned slice (for simplicity) 
  // In a real prod environment we could calculate true global aggregates 
  // with separate queries, but for now we mimic the previous behavior
  const countMap = (values: Array<string | null | undefined>) =>
    Array.from(
      values.reduce((map, value) => {
        const key = value || "Indisponível";
        map.set(key, (map.get(key) ?? 0) + 1);
        return map;
      }, new Map<string, number>()),
    ).map(([label, total]) => ({ label, total }));

  const syncStatus: LegislativeSyncStatus = {
    fontesAtivas: [
      {
        casa: "camara",
        nome: "Câmara dos Deputados",
        ativo: true,
        detalhe: "Dados alimentados via PostgreSQL",
        ultimaColeta: new Date().toISOString()
      },
      {
        casa: "senado",
        nome: "Senado Federal",
        ativo: true,
        detalhe: "Dados alimentados via PostgreSQL",
        ultimaColeta: new Date().toISOString()
      }
    ],
    ultimaAtualizacao: new Date().toISOString(),
    status: "ok"
  };

  return {
    items,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    aggregates: {
      totalRegistros: total,
      emTramitacao: items.filter(i => /tramit/i.test(i.situacaoAtual || "")).length,
      pautadas: 0,
      comVotacao: 0,
      atualizadasRecentemente: items.length,
      distribuicaoPorCasa: countMap(items.map(i => i.casa === "camara" ? "Câmara" : "Senado")),
      distribuicaoPorTipo: countMap(items.map(i => i.tipoMateria)),
      distribuicaoPorStatus: countMap(items.map(i => i.situacaoAtual)),
      ultimasAtualizacoes: items.slice(0, 5)
    },
    syncStatus
  };
}
