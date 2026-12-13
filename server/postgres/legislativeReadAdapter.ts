import { escapeLikePattern } from "../security/sqlLike";
import { getPgPool } from "./client";
import { expandLegislativeSearch } from "./legislativeSearchTerms";
import { LegislativeMatterListItem, LegislativeListResponse, LegislativeSyncStatus } from "@shared/api";

export async function listLegislativeMatters(filters: {
  search?: string;
  house?: string;
  type?: string;
  status?: string;
  organ?: string;
  author?: string;
  comVotacao?: boolean;
  approved?: boolean;
  rejected?: boolean;
  page?: number;
  pageSize?: number;
  sort?: string;
}): Promise<LegislativeListResponse> {
  const pool = getPgPool();
  const params: any[] = [];
  const whereClauses: string[] = [];

  let paramIdx = 1;

  if (filters.search) {
    // Sinônimos (ex.: "financiamento empresarial" → ementa da PEC 26/2026)
    // ampliam os termos, sem fabricar resultado. Ver legislativeSearchTerms.ts.
    const terms = expandLegislativeSearch(filters.search);
    const termClauses: string[] = [];
    for (const term of terms) {
      termClauses.push(`(
        summary ILIKE $${paramIdx} ESCAPE '\\' OR
        matter_type ILIKE $${paramIdx} ESCAPE '\\' OR
        current_status ILIKE $${paramIdx} ESCAPE '\\' OR
        current_organ ILIKE $${paramIdx} ESCAPE '\\' OR
        (matter_type || ' ' || matter_number || '/' || coalesce(matter_year, '')) ILIKE $${paramIdx} ESCAPE '\\'
      )`);
      params.push(`%${escapeLikePattern(term)}%`);
      paramIdx++;
    }
    whereClauses.push(`(${termClauses.join(" OR ")})`);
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
    whereClauses.push(`current_status ILIKE $${paramIdx} ESCAPE '\\'`);
    params.push(`%${escapeLikePattern(filters.status)}%`);
    paramIdx++;
  }

  if (filters.organ) {
    whereClauses.push(`current_organ ILIKE $${paramIdx} ESCAPE '\\'`);
    params.push(`%${escapeLikePattern(filters.organ)}%`);
    paramIdx++;
  }

  if (filters.author) {
    // authors is a jsonb array `[{ "nome": "..." }]`
    whereClauses.push(`authors::text ILIKE $${paramIdx} ESCAPE '\\'`);
    params.push(`%${escapeLikePattern(filters.author)}%`);
    paramIdx++;
  }

  if (filters.comVotacao) {
    whereClauses.push(`EXISTS (SELECT 1 FROM legislative_votes v WHERE v.matter_id = legislative_matters.id)`);
  }
  if (filters.approved) {
    whereClauses.push(`EXISTS (SELECT 1 FROM legislative_votes v WHERE v.matter_id = legislative_matters.id AND v.voting_result ILIKE '%aprov%')`);
  }
  if (filters.rejected) {
    whereClauses.push(`EXISTS (SELECT 1 FROM legislative_votes v WHERE v.matter_id = legislative_matters.id AND v.voting_result ILIKE '%rejeit%')`);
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
    SELECT legislative_matters.*, lv.voting_result AS latest_voting_result,
           lv.voting_description AS latest_voting_description, lv.voted_at AS latest_voted_at,
           COALESCE(lv.nominal_votes, 0) AS nominal_votes
    FROM legislative_matters
    LEFT JOIN LATERAL (
      SELECT voting_result, voting_description, voted_at,
             (SELECT count(*)::int FROM legislative_votes vv
               WHERE vv.matter_id = legislative_matters.id
                 AND vv.external_vote_id = legislative_votes.external_vote_id) AS nominal_votes
      FROM legislative_votes
      WHERE matter_id = legislative_matters.id
      ORDER BY voted_at DESC NULLS LAST, id DESC
      LIMIT 1
    ) lv ON true
    ${whereStr}
    ORDER BY ${orderBy}
    LIMIT $${paramIdx} OFFSET $${paramIdx + 1}
  `;

  params.push(pageSize, offset);

  const filterParams = params.slice(0, paramIdx - 1);
  const [countResult, dataResult, totalsResult, groupsResult, sourcesResult, votesCoverageResult] = await Promise.all([
    pool.query(countQuery, filterParams),
    pool.query(dataQuery, params),
    pool.query(`SELECT
      count(*) FILTER (WHERE current_status ILIKE '%tramit%')::int AS tramitation,
      count(*) FILTER (WHERE updated_at >= now() - interval '72 hours')::int AS recent,
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM legislative_votes v WHERE v.matter_id = legislative_matters.id))::int AS com_votacao
      FROM legislative_matters ${whereStr}`, filterParams),
    pool.query(`WITH filtered AS (SELECT * FROM legislative_matters ${whereStr})
      SELECT 'house' AS category, house AS label, count(*)::int AS total FROM filtered GROUP BY house
      UNION ALL SELECT 'type', matter_type, count(*)::int FROM filtered GROUP BY matter_type
      UNION ALL SELECT 'status', current_status, count(*)::int FROM filtered GROUP BY current_status`, filterParams),
    pool.query(`SELECT house, max(updated_at) AS collected_at FROM legislative_matters GROUP BY house`),
    pool.query(`SELECT m.house,
        count(DISTINCT (v.matter_id, v.external_vote_id))::int AS votacoes,
        count(*)::int AS votos,
        count(DISTINCT v.matter_id)::int AS materias,
        min(v.voted_at) AS periodo_inicio, max(v.voted_at) AS periodo_fim,
        max(v.collected_at) AS ultima_coleta
      FROM legislative_votes v JOIN legislative_matters m ON m.id = v.matter_id
      GROUP BY m.house`).catch(() => ({ rows: [] as any[] })),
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
      },
      resultadoVotacao: row.latest_voting_result ?? null,
      votacao: row.nominal_votes > 0 ? {
        resultado: row.latest_voting_result ?? null,
        resumo: row.latest_voting_description ?? null,
        placar: null,
      } : null,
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
      comVotacao: totalsResult.rows[0].com_votacao ?? 0,
      atualizadasRecentemente: totalsResult.rows[0].recent,
      distribuicaoPorCasa: distribution("house"),
      distribuicaoPorTipo: distribution("type"),
      distribuicaoPorStatus: distribution("status"),
      ultimasAtualizacoes: items.slice(0, 5),
      coberturaVotosNominais: (() => {
        const rows = votesCoverageResult.rows as any[];
        const iso = (v: any) => (v ? new Date(v).toISOString() : null);
        const inicios = rows.map((r) => iso(r.periodo_inicio)).filter(Boolean).sort();
        const fins = rows.map((r) => iso(r.periodo_fim)).filter(Boolean).sort();
        const coletas = rows.map((r) => iso(r.ultima_coleta)).filter(Boolean).sort();
        const totalVotos = rows.reduce((sum, r) => sum + (r.votos ?? 0), 0);
        return {
          estado: totalVotos > 0 ? "ok" as const : "vazio" as const,
          totalVotacoes: rows.reduce((sum, r) => sum + (r.votacoes ?? 0), 0),
          totalVotos,
          materiasComVotos: rows.reduce((sum, r) => sum + (r.materias ?? 0), 0),
          periodoInicio: inicios[0] ?? null,
          periodoFim: fins[fins.length - 1] ?? null,
          ultimaColeta: coletas[coletas.length - 1] ?? null,
          observacao: totalVotos > 0
            ? "Votos nominais importados das APIs oficiais; a cobertura é parcial e cresce com a coleta diária."
            : "Nenhum voto nominal importado ainda; matérias sem votos aqui não significam ausência de votação.",
          porCasa: (["camara", "senado"] as const).map((casa) => {
            const row = rows.find((r) => r.house === casa);
            return { casa, votacoes: row?.votacoes ?? 0, votos: row?.votos ?? 0, ultimaColeta: iso(row?.ultima_coleta) };
          }),
        };
      })(),
    },
    syncStatus
  };
}
