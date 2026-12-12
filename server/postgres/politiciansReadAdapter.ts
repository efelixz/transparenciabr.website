import { injectOfficialProfileSections } from "./officialProfileSections";
import type {
  PoliticianDetailResponse,
  PoliticianEntityResolutionResponse,
  PoliticianProfileInitialResponse,
  PoliticianProfileSectionsResponse,
  PoliticianProfileStatus,
  PoliticianListMeta,
  PoliticianListItem,
  PoliticianProfileDetail,
  PoliticianSection,
} from "@shared/api";
import { getPgPool } from "./client";
import { buildDonationSection } from "./donationSection";
import { getVerifiedCompanyContracts } from "./companyContracts";
import { getCacheNamespaceVersion, getJsonCache, setJsonCache } from "../cache/redis";
import {
  inferPoliticianIdeologyLabel,
  synthesizePoliticianDetail,
} from "./politicianDetailSynthesis";
import {
  currentOfficeLabels,
  normalizeName,
  officeToMandate,
  primaryOfficeLabel,
  resolveEntity,
  type StoredOffice,
} from "./executiveOffices";

type PoliticianListFilters = {
  search?: string;
  party?: string;
  state?: string;
  house?: string;
  activeOnly?: boolean;
  sort?: "relevance" | "name" | "office";
  page?: number;
  pageSize?: number;
};

type PgPoliticianRow = {
  id: number;
  slug: string;
  source?: string | null;
  external_id?: string | null;
  display_name: string | null;
  full_name: string | null;
  office_title: string | null;
  party_acronym: string | null;
  party_name: string | null;
  state: string | null;
  region: string | null;
  electoral_state?: string | null;
  source_house: string | null;
  photo_url: string | null;
  email?: string | null;
  website?: string | null;
  current_status?: string | null;
  source_url?: string | null;
  score_risco: string | number | null;
  nivel_risco: string | null;
  ideologia: string | null;
  resumo: string | null;
  updated_at: Date | string | null;
  social_profiles_json?: unknown;
  latest_news_json?: unknown;
  detail_json: PoliticianProfileDetail | null;
  profile_status?: string | null;
  completeness_percent?: string | number | null;
};

export type PoliticianPhotoContext = {
  id: number;
  slug: string;
  source: string | null;
  sourceHouse: string | null;
  officeTitle: string | null;
  externalId: string | null;
  sourceUrl: string | null;
  displayName: string | null;
  fullName: string | null;
  sourceIdentifiers: {
    idNoTse: string | null;
    numeroCandidatura: string | null;
    idPublico: string | null;
    situacaoEleitoral: string | null;
    referenciasSituacao: string[];
    baseEleitoral: string | null;
  } | null;
  photoUrl: string | null;
  photoSourcePage: string | null;
  photoConfidence: number | null;
  photoSearchStatus: string | null;
};

const LIST_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_LIST_TTL_SECONDS || 30);
const DETAIL_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_DETAIL_TTL_SECONDS || 120);
const FACETS_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_FACETS_TTL_SECONDS || 300);
const RESOLVER_CACHE_TTL_SECONDS = Number(process.env.REDIS_POLITICIANS_RESOLVER_TTL_SECONDS || 120);
let adapterPgReadState: "unknown" | "available" | "unavailable" = "unknown";

const FAMOUS_POLITICIAN_SLUG_PATTERNS = [
  "notable-luiz-inacio-lula-da-silva-%",
  "notable-flavio-bolsonaro-%",
  "notable-tarcisio-freitas-%",
  "notable-romeu-zema-%",
  "notable-ronaldo-caiado-%",
  "notable-ratinho-junior-%",
  "notable-eduardo-leite-%",
  "notable-fernando-haddad-%",
  "notable-simone-tebet-%",
  "notable-marina-silva-%",
  "notable-marcio-franca-%",
  "notable-aldo-rebelo-%",
  "notable-renan-santos-%",
  "notable-rui-costa-pimenta-%",
  "notable-edmilson-costa-%",
  "notable-samara-martins-%",
  "notable-guilherme-boulos-%",
  "notable-flavio-dino-%",
  "notable-alexandre-de-moraes-%",
  "notable-rosangela-lula-da-silva-%",
  "notable-jair-bolsonaro-%",
  "notable-geraldo-alckmin-%",
  "notable-michelle-bolsonaro-%",
  "notable-dilma-rousseff-%",
  "notable-michel-temer-%",
  "notable-fernando-henrique-cardoso-%",
  "notable-luis-roberto-barroso-%",
  "notable-gilmar-mendes-%",
  "notable-andre-mendonca-%",
  "notable-edson-fachin-%",
  "notable-dias-toffoli-%",
  "notable-kassio-nunes-marques-%",
  "notable-luiz-fux-%",
  "notable-carmen-lucia-%",
  "notable-cristiano-zanin-%",
];

const EXECUTIVE_DUPLICATE_SUPPRESSION_SQL = `
  NOT (
    politicians.source <> 'notable_seed'
    AND EXISTS (
      SELECT 1
      FROM politicians notable
      WHERE notable.source = 'notable_seed'
        AND regexp_replace(
          translate(lower(coalesce(notable.full_name, notable.display_name, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
          '[^a-z0-9]+',
          '',
          'g'
        ) = regexp_replace(
          translate(lower(coalesce(politicians.full_name, politicians.display_name, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
          '[^a-z0-9]+',
          '',
          'g'
        )
        AND regexp_replace(
          translate(lower(coalesce(notable.office_title, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
          '[^a-z0-9]+',
          '',
          'g'
        ) = regexp_replace(
          translate(lower(coalesce(politicians.office_title, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
          '[^a-z0-9]+',
          '',
          'g'
        )
    )
  )
`;

const POLITICIAN_SLUG_ALIASES: Record<string, string> = {
  "tse-2022-280001607829-presidente": "notable-luiz-inacio-lula-da-silva-luiz-inacio-lula-da-silva",
};

const SQL_TRANSLITERATION_FROM =
  "ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ";
const SQL_TRANSLITERATION_TO = "AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn";

function normalizedSql(expression: string) {
  return `regexp_replace(translate(lower(coalesce(${expression}, '')), '${SQL_TRANSLITERATION_FROM}', '${SQL_TRANSLITERATION_TO}'), '[^a-z0-9]+', '', 'g')`;
}

function hasRealPhotoSql(alias: string) {
  return `${alias}.photo_url IS NOT NULL
    AND ${alias}.photo_url NOT ILIKE 'https://ui-avatars.com/%'
    AND ${alias}.photo_url NOT ILIKE 'data:image/svg+xml%'`;
}

function sourcePrioritySql(alias: string) {
  return `CASE
    WHEN ${alias}.source = 'notable_seed' THEN 0
    WHEN ${alias}.source = 'camara_api' THEN 1
    WHEN ${alias}.source = 'senado_api' THEN 2
    WHEN ${alias}.source = 'tse_consulta_cand_2024' THEN 3
    WHEN ${alias}.source = 'tse_consulta_cand_2022' THEN 4
    ELSE 5
  END`;
}

function statusPrioritySql(alias: string) {
  return `CASE
    WHEN lower(coalesce(${alias}.current_status, '')) IN ('em exercicio', 'em_exercicio', 'ativo', 'active') THEN 0
    WHEN lower(coalesce(${alias}.current_status, '')) = 'eleito' THEN 1
    WHEN lower(coalesce(${alias}.current_status, '')) LIKE 'pre-candidato%' THEN 2
    WHEN lower(coalesce(${alias}.current_status, '')) LIKE 'cotado%' THEN 3
    ELSE 4
  END`;
}

function officePrioritySql(alias: string) {
  return `CASE ${normalizedSql(`${alias}.office_title`)}
    WHEN 'presidente' THEN 0
    WHEN 'vicepresidente' THEN 1
    WHEN 'governador' THEN 2
    WHEN 'senador' THEN 3
    WHEN 'ministro' THEN 4
    WHEN 'ministra' THEN 4
    WHEN 'deputadofederal' THEN 5
    WHEN 'deputadoestadual' THEN 6
    ELSE 9
  END`;
}

function samePersonSql(leftAlias: string, rightAlias: string) {
  return `(
    ${normalizedSql(`coalesce(${leftAlias}.full_name, ${leftAlias}.display_name, '')`)} = ${normalizedSql(`coalesce(${rightAlias}.full_name, ${rightAlias}.display_name, '')`)}
    OR (
      ${normalizedSql(`coalesce(${leftAlias}.display_name, '')`)} <> ''
      AND ${normalizedSql(`coalesce(${leftAlias}.display_name, '')`)} = ${normalizedSql(`coalesce(${rightAlias}.display_name, '')`)}
    )
  )`;
}

const LIST_DUPLICATE_SUPPRESSION_SQL = `
  NOT (
    politicians.source = 'notable_seed'
    AND EXISTS (
      SELECT 1
      FROM politicians better
      WHERE better.slug <> politicians.slug
        AND better.source = 'notable_seed'
        AND ${samePersonSql("better", "politicians")}
        AND (
          ${officePrioritySql("better")} < ${officePrioritySql("politicians")}
          OR (
            ${officePrioritySql("better")} = ${officePrioritySql("politicians")}
            AND better.updated_at > politicians.updated_at
          )
        )
    )
  )
  AND NOT (
    politicians.source <> 'notable_seed'
    AND EXISTS (
      SELECT 1
      FROM politicians notable
      WHERE notable.source = 'notable_seed'
        AND ${samePersonSql("notable", "politicians")}
    )
  )
  AND NOT (
    politicians.source IN ('tse_consulta_cand_2022', 'tse_consulta_cand_2024')
    AND ${normalizedSql("politicians.office_title")} = 'deputadofederal'
    AND EXISTS (
      SELECT 1
      FROM politicians camara
      WHERE camara.source = 'camara_api'
        AND ${normalizedSql("camara.office_title")} = 'deputadofederal'
        AND ${samePersonSql("camara", "politicians")}
    )
  )
  AND NOT (
    politicians.source IN ('tse_consulta_cand_2022', 'tse_consulta_cand_2024')
    AND ${normalizedSql("politicians.office_title")} = 'senador'
    AND EXISTS (
      SELECT 1
      FROM politicians senado
      WHERE senado.source = 'senado_api'
        AND ${normalizedSql("senado.office_title")} = 'senador'
        AND ${samePersonSql("senado", "politicians")}
    )
  )
`;

function isExpectedPgOfflineError(error: unknown) {
  if (process.env.FALLBACK_SMOKE_EXPECT_PG_OFFLINE !== "true") {
    return false;
  }

  if (!error || typeof error !== "object") {
    return false;
  }

  return (error as { code?: string }).code === "ECONNREFUSED";
}

function logPgFallback(message: string, error: unknown) {
  if (isExpectedPgOfflineError(error)) {
    console.warn(`${message} (ECONNREFUSED esperado no smoke de fallback)`);
    return;
  }
  console.error(message, error);
}

function shouldMarkPgUnavailable(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const code = String((error as { code?: string }).code || "").toUpperCase();
  return ["ECONNREFUSED", "ENOTFOUND", "57P01", "57P02", "57P03"].includes(code);
}

function usePostgresReadPath() {
  return (process.env.DB_PROVIDER || "postgres") === "postgres";
}

function usePostgresOnlyMode() {
  return usePostgresReadPath() && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

function canTryPostgresRead() {
  return usePostgresReadPath() && adapterPgReadState !== "unavailable";
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const objectValue = value as Record<string, unknown>;
  const keys = Object.keys(objectValue).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(objectValue[key])}`)
    .join(",")}}`;
}

function listCacheKey(version: string, filters: PoliticianListFilters) {
  return `api:politicians:v${version}:list:${stableStringify(filters)}`;
}

function detailCacheKey(version: string, slug: string) {
  return `api:politicians:v${version}:detail:${slug}`;
}

function initialCacheKey(version: string, slug: string) {
  return `api:politicians:v${version}:initial:${slug}`;
}

function sectionsCacheKey(version: string, slug: string) {
  return `api:politicians:v${version}:sections:${slug}`;
}

function facetsCacheKey(version: string) {
  return `api:politicians:v${version}:facets`;
}

function resolverCacheKey(version: string, query: string) {
  return `api:politicians:v${version}:resolver2:${normalizeName(query)}`;
}

function toNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toIsoString(value: Date | string | null | undefined) {
  if (!value) {
    return new Date().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(value).toISOString();
}

function sanitizePhotoUrl(photoUrl: string | null) {
  if (!photoUrl) {
    return null;
  }

  const normalized = photoUrl.toLowerCase();
  if (normalized.includes("ui-avatars.com") || normalized.startsWith("data:image/svg+xml")) {
    return null;
  }

  return photoUrl;
}

function toProfileStatus(value: string | null | undefined): PoliticianProfileStatus {
  if (value === "ready_full" || value === "ready_core" || value === "partial" || value === "failed") {
    return value;
  }
  return "pending";
}

function normalizeIdentityValue(value: string | null | undefined) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function normalizeOfficeValue(value: string | null | undefined) {
  return normalizeIdentityValue(value);
}

function aliasesOverlap(left: PgPoliticianRow, right: PgPoliticianRow) {
  const leftAliases = new Set(
    [normalizeIdentityValue(left.full_name), normalizeIdentityValue(left.display_name)].filter(Boolean),
  );
  const rightAliases = [
    normalizeIdentityValue(right.full_name),
    normalizeIdentityValue(right.display_name),
  ].filter(Boolean);

  return rightAliases.some((alias) => leftAliases.has(alias));
}

function isNotableSource(row: PgPoliticianRow) {
  return row.source_house === "editorial";
}

function isFederalDeputyRecord(row: PgPoliticianRow) {
  if (row.source_house !== "camara" && row.source_house !== "tse") {
    return false;
  }

  return normalizeOfficeValue(row.office_title) === "deputadofederal";
}

function isSenatorRecord(row: PgPoliticianRow) {
  if (row.source_house !== "senado" && row.source_house !== "tse") {
    return false;
  }

  return normalizeOfficeValue(row.office_title) === "senador";
}

function shouldCollapseListDuplicate(existing: PgPoliticianRow, candidate: PgPoliticianRow) {
  if (!aliasesOverlap(existing, candidate)) {
    return false;
  }

  if (isNotableSource(existing) || isNotableSource(candidate)) {
    return true;
  }

  if (isFederalDeputyRecord(existing) && isFederalDeputyRecord(candidate)) {
    return true;
  }

  if (isSenatorRecord(existing) && isSenatorRecord(candidate)) {
    return true;
  }

  return false;
}

async function resolveCanonicalSlugFromPostgres(slug: string) {
  const explicitAlias = POLITICIAN_SLUG_ALIASES[slug];
  if (explicitAlias) {
    return explicitAlias;
  }

  const pool = getPgPool();
  const result = await pool.query<{ slug: string }>(
    `
      WITH base AS (
        SELECT
          politicians.*,
          ${normalizedSql("coalesce(politicians.full_name, politicians.display_name, '')")} AS norm_full_name,
          ${normalizedSql("coalesce(politicians.display_name, '')")} AS norm_display_name,
          ${normalizedSql("politicians.office_title")} AS norm_office_title,
          ${sourcePrioritySql("politicians")} AS source_priority_rank,
          ${statusPrioritySql("politicians")} AS status_priority_rank,
          ${officePrioritySql("politicians")} AS office_priority_rank
        FROM politicians
        WHERE slug = $1
           OR ${normalizedSql("coalesce(politicians.full_name, politicians.display_name, '')")} = (
             SELECT ${normalizedSql("coalesce(target.full_name, target.display_name, '')")}
             FROM politicians target
             WHERE target.slug = $1
             LIMIT 1
           )
           OR ${normalizedSql("coalesce(politicians.display_name, '')")} = (
             SELECT ${normalizedSql("coalesce(target.display_name, '')")}
             FROM politicians target
             WHERE target.slug = $1
             LIMIT 1
           )
      ),
      target AS (
        SELECT *
        FROM base
        WHERE slug = $1
        LIMIT 1
      ),
      candidates AS (
        SELECT base.*
        FROM base
        CROSS JOIN target
        WHERE base.slug = target.slug
           OR (
             target.norm_full_name <> ''
             AND (
               base.norm_full_name = target.norm_full_name
               OR (
                 base.norm_display_name <> ''
                 AND base.norm_display_name = target.norm_display_name
               )
             )
             AND (
               (
                 target.source = 'notable_seed'
                 AND base.source IN ('notable_seed', 'camara_api', 'senado_api', 'tse_consulta_cand_2022', 'tse_consulta_cand_2024')
               )
               OR (
                 base.source = 'notable_seed'
                 AND target.source IN ('notable_seed', 'camara_api', 'senado_api', 'tse_consulta_cand_2022', 'tse_consulta_cand_2024')
               )
               OR (
                 target.source IN ('camara_api', 'tse_consulta_cand_2022', 'tse_consulta_cand_2024')
                 AND base.source IN ('camara_api', 'tse_consulta_cand_2022', 'tse_consulta_cand_2024')
                 AND target.norm_office_title = 'deputadofederal'
                 AND base.norm_office_title = 'deputadofederal'
               )
               OR (
                 target.source IN ('senado_api', 'tse_consulta_cand_2022', 'tse_consulta_cand_2024')
                 AND base.source IN ('senado_api', 'tse_consulta_cand_2022', 'tse_consulta_cand_2024')
                 AND target.norm_office_title = 'senador'
                 AND base.norm_office_title = 'senador'
               )
             )
           )
      )
      SELECT slug
      FROM candidates
      ORDER BY
        source_priority_rank ASC,
        status_priority_rank ASC,
        office_priority_rank ASC,
        CASE WHEN ${hasRealPhotoSql("candidates")} THEN 0 ELSE 1 END,
        updated_at DESC NULLS LAST,
        slug ASC
      LIMIT 1
    `,
    [slug],
  );

  return result.rows[0]?.slug || slug;
}

function emptySection(): PoliticianSection {
  return {
    status: "unavailable",
    resumo: "",
    itens: [],
  };
}

function normalizePoliticianDetail(detail?: Partial<PoliticianProfileDetail> | null): PoliticianProfileDetail {
  const fallbackSection = emptySection();
  const fallback = {
    idade: null,
    dataNascimento: null,
    estadoNascimento: null,
    naturalidade: null,
    cpf: null,
    identificadoresPublicos: {
      idNoTse: null,
      numeroCandidatura: null,
      situacaoEleitoral: null,
      referenciasSituacao: [],
      idPublico: null,
    },
    mandatos: [],
    carreiraPolitica: "",
    sumarioIA: "",
    patrimonioDeclarado: fallbackSection,
    historico: fallbackSection,
    empresasLigadas: fallbackSection,
    doacoesRecebidas: fallbackSection,
    familiaresLigados: fallbackSection,
    contratosPublicos: fallbackSection,
    licitacoes: fallbackSection,
    movimentacoesSuspeitas: fallbackSection,
    votacoesEComportamento: fallbackSection,
    historicoProcessosEInvestigacoes: fallbackSection,
    processos: fallbackSection,
    usoDeVerbaPublica: fallbackSection,
    privilegiosERegalias: fallbackSection,
    presencaPlenario: fallbackSection,
    deteccaoProxyEmpresaFachada: fallbackSection,
    analiseNoticiasEscandalos: fallbackSection,
    scoreDeRisco: {
      score: 0,
      nivel: "indefinido",
      explicacao: "",
    },
    ideologiaEstimada: {
      classificacao: "Indefinida",
      baseadoEmPartido: "",
      baseadoEmVotacoes: "",
      baseadoEmDiscursos: "",
    },
    cargosPoliticos: fallbackSection,
    historicoDeTrabalho: fallbackSection,
    filiacao: fallbackSection,
    estado: null,
    regiao: null,
    baseEleitoral: "",
    desempenhoEleitoral: fallbackSection,
    agendasEconomicas: fallbackSection,
    redesSociais: [],
    ultimasNoticias: [],
  } satisfies PoliticianProfileDetail;

  const normalizedDetail = detail ?? {};
  const normalizedIdentifiers = normalizedDetail.identificadoresPublicos ?? fallback.identificadoresPublicos;

  return {
    ...fallback,
    ...normalizedDetail,
    identificadoresPublicos: {
      ...fallback.identificadoresPublicos,
      ...normalizedIdentifiers,
      referenciasSituacao: normalizedIdentifiers.referenciasSituacao ?? [],
    },
    mandatos: normalizedDetail.mandatos ?? fallback.mandatos,
    patrimonioDeclarado: normalizedDetail.patrimonioDeclarado ?? fallback.patrimonioDeclarado,
    historico: normalizedDetail.historico ?? fallback.historico,
    empresasLigadas: normalizedDetail.empresasLigadas ?? fallback.empresasLigadas,
    doacoesRecebidas: normalizedDetail.doacoesRecebidas ?? fallback.doacoesRecebidas,
    familiaresLigados: normalizedDetail.familiaresLigados ?? fallback.familiaresLigados,
    contratosPublicos: normalizedDetail.contratosPublicos ?? fallback.contratosPublicos,
    licitacoes: normalizedDetail.licitacoes ?? fallback.licitacoes,
    movimentacoesSuspeitas: normalizedDetail.movimentacoesSuspeitas ?? fallback.movimentacoesSuspeitas,
    votacoesEComportamento: normalizedDetail.votacoesEComportamento ?? fallback.votacoesEComportamento,
    historicoProcessosEInvestigacoes:
      normalizedDetail.historicoProcessosEInvestigacoes ?? fallback.historicoProcessosEInvestigacoes,
    processos: normalizedDetail.processos ?? fallback.processos,
    usoDeVerbaPublica: normalizedDetail.usoDeVerbaPublica ?? fallback.usoDeVerbaPublica,
    privilegiosERegalias: normalizedDetail.privilegiosERegalias ?? fallback.privilegiosERegalias,
    presencaPlenario: normalizedDetail.presencaPlenario ?? fallback.presencaPlenario,
    deteccaoProxyEmpresaFachada:
      normalizedDetail.deteccaoProxyEmpresaFachada ?? fallback.deteccaoProxyEmpresaFachada,
    analiseNoticiasEscandalos:
      normalizedDetail.analiseNoticiasEscandalos ?? fallback.analiseNoticiasEscandalos,
    scoreDeRisco: normalizedDetail.scoreDeRisco ?? fallback.scoreDeRisco,
    ideologiaEstimada: normalizedDetail.ideologiaEstimada ?? fallback.ideologiaEstimada,
    cargosPoliticos: normalizedDetail.cargosPoliticos ?? fallback.cargosPoliticos,
    historicoDeTrabalho: normalizedDetail.historicoDeTrabalho ?? fallback.historicoDeTrabalho,
    filiacao: normalizedDetail.filiacao ?? fallback.filiacao,
    desempenhoEleitoral: normalizedDetail.desempenhoEleitoral ?? fallback.desempenhoEleitoral,
    agendasEconomicas: normalizedDetail.agendasEconomicas ?? fallback.agendasEconomicas,
    redesSociais: normalizedDetail.redesSociais ?? fallback.redesSociais,
    ultimasNoticias: normalizedDetail.ultimasNoticias ?? fallback.ultimasNoticias,
    dossieMeta: normalizedDetail.dossieMeta ?? undefined,
    camposEstruturados: normalizedDetail.camposEstruturados ?? undefined,
  };
}

/**
 * Cargos registrados em politician_offices (Executivo, governadores,
 * ex-presidentes, mesas). Antes da migração a tabela/colunas podem não
 * existir: devolve vazio em vez de derrubar lista/perfil.
 */
async function fetchStoredOffices(
  politicianIds: number[],
): Promise<Map<number, StoredOffice[]>> {
  const byId = new Map<number, StoredOffice[]>();
  if (politicianIds.length === 0) return byId;
  try {
    const pool = getPgPool();
    const result = await pool.query<any>(
      `SELECT po.politician_id, eo.office_code, po.office_title, po.status,
              po.is_current, po.start_date::text AS start_date,
              po.end_date::text AS end_date, po.election_year,
              po.jurisdiction_name, po.electoral_state, po.source_name,
              po.source_url, po.source_updated_at::text AS source_updated_at,
              po.collected_at, po.note
         FROM politician_offices po
         JOIN elected_offices eo ON eo.id = po.office_id
        WHERE po.politician_id = ANY($1::bigint[])
        ORDER BY po.is_current DESC, po.election_year DESC NULLS LAST, po.office_title ASC`,
      [politicianIds],
    );
    for (const row of result.rows) {
      const office: StoredOffice = {
        officeCode: row.office_code,
        officeTitle: row.office_title || row.office_code,
        status: row.status || "historico",
        isCurrent: Boolean(row.is_current),
        startDate: row.start_date || null,
        endDate: row.end_date || null,
        electionYear: row.election_year ?? null,
        jurisdictionName: row.jurisdiction_name || null,
        electoralState: row.electoral_state || null,
        sourceName: row.source_name || null,
        sourceUrl: row.source_url || null,
        sourceUpdatedAt: row.source_updated_at || null,
        collectedAt: row.collected_at ? toIsoString(row.collected_at) : null,
        note: row.note || null,
      };
      const list = byId.get(Number(row.politician_id)) ?? [];
      list.push(office);
      byId.set(Number(row.politician_id), list);
    }
  } catch (error) {
    console.error("[pg-adapter] cargos (politician_offices) indisponíveis:", error);
  }
  return byId;
}

function mapListItem(row: PgPoliticianRow, offices: StoredOffice[] = []): PoliticianListItem {
  const inferredIdeology = inferPoliticianIdeologyLabel({
    ideologia: row.ideologia,
    party_acronym: row.party_acronym,
  });

  return {
    id: row.id,
    slug: row.slug,
    nome: row.display_name || row.full_name || row.slug,
    cargo: primaryOfficeLabel(offices, row.office_title),
    cargosAtuais: currentOfficeLabels(offices),
    partido: row.party_acronym,
    partidoNome: row.party_name,
    estado: row.state,
    regiao: row.region,
    casa: row.source_house || "desconhecida",
    fotoUrl: sanitizePhotoUrl(row.photo_url),
    updatedAt: toIsoString(row.updated_at),
    statusAtual: row.current_status ?? null,
    scoreRisco: toNumber(row.score_risco, 0),
    nivelRisco: row.nivel_risco || "indefinido",
    ideologiaEstimada: row.ideologia || inferredIdeology,
    resumo: row.resumo || "",
  };
}

async function listPoliticiansFromPostgres(filters: PoliticianListFilters) {
  const pool = getPgPool();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(12, filters.pageSize ?? 24));
  const searchText = filters.search?.trim();

  const conditions: string[] = [];
  const filterParams: unknown[] = [];

  if (searchText) {
    // Busca insensível a acento/caixa dos dois lados ("Rogério Marinho"
    // encontra "Rogerio Marinho") e por apelido verificado ("Lula").
    const normalizedSearch = normalizeName(searchText).replace(/\s+/g, "");
    filterParams.push(`%${normalizedSearch}%`);
    const index = filterParams.length;
    conditions.push(
      `(${normalizedSql("display_name")} LIKE $${index}
        OR ${normalizedSql("full_name")} LIKE $${index}
        OR ${normalizedSql("slug")} LIKE $${index}
        OR ${normalizedSql("party_acronym")} LIKE $${index}
        OR ${normalizedSql("office_title")} LIKE $${index}
        OR EXISTS (
          SELECT 1 FROM politician_aliases pa
          WHERE pa.politician_id = politicians.id
            AND ${normalizedSql("pa.alias_name")} LIKE $${index}
        ))`,
    );
  }

  if (filters.party?.trim()) {
    filterParams.push(filters.party.trim());
    conditions.push(`party_acronym = $${filterParams.length}`);
  }

  if (filters.state?.trim()) {
    filterParams.push(filters.state.trim().toUpperCase());
    conditions.push(`state = $${filterParams.length}`);
  }

  if (filters.house?.trim()) {
    filterParams.push(filters.house.trim().toLowerCase());
    conditions.push(`source_house = $${filterParams.length}`);
  }

  if (filters.activeOnly) {
    conditions.push(`EXISTS (SELECT 1 FROM elected_offices_current e WHERE e.politician_id = politicians.id AND e.is_active = 1)`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const totalResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text as total FROM politicians ${whereClause}`,
    filterParams,
  );

  const total = Number(totalResult.rows[0]?.total || 0);

  const baseParams: unknown[] = [...filterParams];
  let searchExactParam: number | null = null;
  let searchPrefixParam: number | null = null;
  let searchRawParam: number | null = null;
  let famousSlugPatternsParam: number | null = null;

  if (searchText) {
    baseParams.push(searchText.toLowerCase());
    searchExactParam = baseParams.length;

    baseParams.push(`${searchText.toLowerCase()}%`);
    searchPrefixParam = baseParams.length;

    baseParams.push(searchText.toLowerCase());
    searchRawParam = baseParams.length;

    baseParams.push(FAMOUS_POLITICIAN_SLUG_PATTERNS);
    famousSlugPatternsParam = baseParams.length;
  }

  const orderByClause = filters.sort === "name"
    ? "ORDER BY display_name ASC NULLS LAST, slug ASC"
    : filters.sort === "office"
    ? "ORDER BY office_title ASC NULLS LAST, display_name ASC NULLS LAST, slug ASC"
    : searchText && searchExactParam && searchPrefixParam && searchRawParam && famousSlugPatternsParam
      ? `
      ORDER BY
        CASE
          WHEN slug LIKE ANY($${famousSlugPatternsParam}::text[]) THEN 0
          WHEN lower(coalesce(display_name, full_name, '')) = $${searchExactParam} THEN 1
          WHEN lower(coalesce(display_name, full_name, '')) LIKE $${searchPrefixParam} THEN 2
          WHEN source = 'notable_seed' THEN 3
          WHEN source IN ('camara_api', 'senado_api', 'tse_consulta_cand_2022', 'tse_consulta_cand_2024') THEN 4
          ELSE 5
        END,
        ${sourcePrioritySql("politicians")} ASC,
        ${officePrioritySql("politicians")} ASC,
        NULLIF(POSITION($${searchRawParam} IN lower(concat_ws(' ', display_name, full_name, slug))), 0),
        display_name ASC NULLS LAST,
        slug ASC
    `
      : `
      ORDER BY
        display_name ASC NULLS LAST,
        ${sourcePrioritySql("politicians")} ASC,
        ${officePrioritySql("politicians")} ASC,
        slug ASC
    `;

  // Paginate source records directly. Heuristic name deduplication made totals and deep pages inconsistent.
  const params: unknown[] = [...baseParams, pageSize, (page - 1) * pageSize];
  const rowsResult = await pool.query<PgPoliticianRow>(`
    SELECT id, slug, source, display_name, full_name, office_title,
      party_acronym, party_name, state, region, source_house, photo_url,
      current_status, score_risco, nivel_risco, ideologia, resumo, updated_at
    FROM politicians ${whereClause} ${orderByClause}
    LIMIT $${params.length - 1} OFFSET $${params.length}
  `, params);
  const pageRows = rowsResult.rows;
  const officesById = await fetchStoredOffices(pageRows.map((r) => Number(r.id)));

  return {
    items: pageRows.map((row) => mapListItem(row, officesById.get(Number(row.id)) ?? [])),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    } satisfies PoliticianListMeta,
  };
}

async function getPoliticianFacetsFromPostgres() {
  const pool = getPgPool();
  const [partiesResult, statesResult] = await Promise.all([
    pool.query<{ value: string }>(
      `
        SELECT DISTINCT party_acronym as value
        FROM politicians
        WHERE party_acronym IS NOT NULL AND party_acronym <> ''
        ORDER BY party_acronym ASC
      `,
    ),
    pool.query<{ value: string }>(
      `
        SELECT DISTINCT state as value
        FROM politicians
        WHERE state IS NOT NULL AND state <> ''
        ORDER BY state ASC
      `,
    ),
  ]);

  return {
    parties: partiesResult.rows.map((row) => row.value),
    states: statesResult.rows.map((row) => row.value),
  };
}

async function getPoliticianBySlugFromPostgres(
  slug: string,
): Promise<PoliticianDetailResponse | null> {
  const record = await getPoliticianRecordFromPostgres(slug);
  if (!record) {
    return {
      id: 0,
      slug,
      nome: slug,
      nomeCompleto: null,
      cargo: "Nao informado",
      partido: null,
      partidoNome: null,
      estado: null,
      regiao: null,
      casa: "desconhecida",
      fotoUrl: null,
      updatedAt: new Date().toISOString(),
      email: null,
      site: null,
      fonteUrl: null,
      statusAtual: null,
      scoreRisco: 0,
      nivelRisco: "indefinido",
      ideologiaEstimada: "indefinida",
      resumo: "",
      atualizadoEm: new Date().toISOString(),
      detalhe: normalizePoliticianDetail(null),
    };
  }

  const { row, detail, offices } = record;
  const inferredIdeology = inferPoliticianIdeologyLabel({
    ideologia: row.ideologia,
    party_acronym: row.party_acronym,
  });

  return {
    id: row.id,
    slug: row.slug,
    nome: row.display_name || row.full_name || row.slug,
    nomeCompleto: row.full_name,
    cargo: primaryOfficeLabel(offices, row.office_title),
    cargosAtuais: currentOfficeLabels(offices),
    partido: row.party_acronym,
    partidoNome: row.party_name,
    estado: row.state,
    regiao: row.region,
    casa: row.source_house || "desconhecida",
    fotoUrl: sanitizePhotoUrl(row.photo_url),
    updatedAt: toIsoString(row.updated_at),
    email: row.email ?? null,
    site: row.website ?? null,
    fonteUrl: row.source_url || null,
    statusAtual: row.current_status ?? null,
    scoreRisco: toNumber(row.score_risco, 0),
    nivelRisco: row.nivel_risco || "indefinido",
    ideologiaEstimada: row.ideologia || inferredIdeology,
    resumo: row.resumo || "",
    atualizadoEm: toIsoString(row.updated_at),
    detalhe: detail,
  };
}

async function getPoliticianRecordFromPostgres(
  slug: string,
): Promise<{ row: PgPoliticianRow; detail: PoliticianProfileDetail; offices: StoredOffice[] } | null> {
  const pool = getPgPool();
  const canonicalSlug = await resolveCanonicalSlugFromPostgres(slug);
  const result = await pool.query<PgPoliticianRow>(
    `
      SELECT
        id,
        slug,
        source,
        external_id,
        display_name,
        full_name,
        office_title,
        party_acronym,
        party_name,
        state,
        region,
        electoral_state,
        source_house,
        photo_url,
        score_risco,
        nivel_risco,
        ideologia,
        resumo,
        email,
        website,
        current_status,
        source_url,
        profile_status,
        completeness_percent,
        updated_at,
        social_profiles_json,
        latest_news_json,
        detail_json
      FROM politicians
      WHERE slug = $1
      LIMIT 1
    `,
    [canonicalSlug],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const hydratedRow = await applyEvidenceOverlayToRow(row);

  const detail = normalizePoliticianDetail(
    synthesizePoliticianDetail({
      ...hydratedRow,
      detail_json: hydratedRow.detail_json as Partial<PoliticianProfileDetail> | null,
    }),
  );

  await injectOfficialProfileSections(Number(row.id), detail);

  // Cargos do Executivo/governadores/ex-presidentes/mesas com fonte e
  // período (politician_offices). Eleito não é apresentado como atual.
  const offices = (await fetchStoredOffices([Number(row.id)])).get(Number(row.id)) ?? [];
  if (offices.length > 0) {
    const officeMandates = offices.map(officeToMandate);
    const seen = new Set(detail.mandatos.map((m) => `${m.titulo}|${m.inicio}|${m.fim}`));
    detail.mandatos = [
      ...officeMandates.filter((m) => !seen.has(`${m.titulo}|${m.inicio}|${m.fim}`)),
      ...detail.mandatos,
    ];
    detail.cargosPoliticos = {
      status: "available",
      resumo:
        "Cargos e funções registrados a partir de fontes oficiais (Planalto, TSE, Câmara, Senado, STF, MPF e Banco Central). Eleito no TSE não comprova exercício atual; primeira/segunda-dama é função institucional não eletiva, sem mandato. Cada item traz fonte, período e limitação.",
      itens: offices.map((office) => ({
        label: office.officeTitle,
        value:
          office.status === "em_exercicio"
            ? "Em exercício segundo a fonte oficial na coleta"
            : office.status === "eleito"
              ? `Eleito em ${office.electionYear ?? "ano não informado"}; exercício atual não confirmado`
              : office.status === "funcao_institucional"
                ? "Função institucional não eletiva, sem mandato (fonte oficial na coleta)"
                : office.status === "ex-presidente"
                ? "Ex-presidente (galeria oficial do Planalto)"
                : office.status,
        descricao: [
          office.startDate ? `Início: ${office.startDate}` : null,
          office.endDate ? `Fim: ${office.endDate}` : null,
          office.sourceUpdatedAt ? `Fonte atualizada em ${office.sourceUpdatedAt}` : null,
          office.note,
        ]
          .filter(Boolean)
          .join(" · "),
        url: office.sourceUrl,
        origemDados: office.sourceName,
        confiabilidade: "alta" as const,
      })),
    };
  }

  // Inject TSE assets
  const assetsRes = await pool.query<{ asset_year: number, declared_total: number, source_url: string }>(
    `SELECT asset_year, declared_total, source_url FROM politician_assets WHERE politician_id = $1 ORDER BY asset_year DESC`,
    [row.id]
  );
  if (assetsRes.rows.length > 0) {
    detail.patrimonioDeclarado = {
      status: "available",
      resumo: "Bens declarados em candidaturas ao TSE, por eleição. Não representam patrimônio atual nem avaliação de origem dos recursos.",
      itens: assetsRes.rows.map(a => ({
        label: `Bens declarados em ${a.asset_year}`,
        url: a.source_url, origemDados: `TSE · eleição ${a.asset_year}`,
        value: `R$ ${Number(a.declared_total).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      }))
    };
  }

  // Inject TSE Donations
  const donationsRes = await pool.query<{ field_value_json: unknown; source_url: string | null }>(
    `SELECT field_value_json, source_url FROM politician_field_values
     WHERE field_key IN ('doacoes_recebidas', 'doacoesRecebidas') AND politician_id = $1
     ORDER BY collected_at DESC, id DESC LIMIT 1`,
    [row.id]
  );
  if (donationsRes.rows.length > 0) {
    const donationSection = buildDonationSection(donationsRes.rows[0].field_value_json, donationsRes.rows[0].source_url);
    if (donationSection) detail.doacoesRecebidas = donationSection;
  }

  const contractsSection = await getVerifiedCompanyContracts(row.id);
  if (contractsSection) detail.contratosPublicos = contractsSection;
  return { row: hydratedRow, detail, offices };
}

async function getEvidenceSourcesForPolitician(politicianId: number) {
  const pool = getPgPool();
  const result = await pool.query<{
    source_name: string | null;
    source_url: string | null;
    source_type: string | null;
    source_tier: string | null;
    evidences: string;
  }>(
    `
      SELECT
        source_name,
        source_url,
        source_type,
        source_tier,
        COUNT(*)::text AS evidences
      FROM politician_field_values
      WHERE politician_id = $1
      GROUP BY source_name, source_url, source_type, source_tier
      ORDER BY
        MIN(source_priority) ASC,
        COUNT(*) DESC,
        source_name ASC NULLS LAST
      LIMIT 10
    `,
    [politicianId],
  );

  return result.rows.map((row) => ({
    nome: row.source_name || "Fonte nao identificada",
    url: row.source_url || null,
    tipo: row.source_type === "editorial" || row.source_type === "news" || row.source_type === "discovery"
      ? ("nao_oficial" as const)
      : ("oficial" as const),
    tier: row.source_tier || "C",
    evidences: Number(row.evidences || 0),
  }));
}

async function getTopFieldEvidenceForPolitician(
  politicianId: number,
  fieldKeys: string[],
): Promise<Map<string, unknown>> {
  const values = new Map<string, unknown>();
  const normalizedKeys = fieldKeys.filter(Boolean);

  if (normalizedKeys.length === 0) {
    return values;
  }

  const pool = getPgPool();
  const result = await pool.query<{
    field_key: string;
    field_value_json: unknown;
  }>(
    `
      SELECT
        field_key,
        field_value_json
      FROM politician_field_values
      WHERE politician_id = $1
        AND field_key = ANY($2::text[])
      ORDER BY
        field_key ASC,
        source_priority ASC NULLS LAST,
        is_verified DESC,
        confidence_score DESC NULLS LAST,
        updated_at DESC NULLS LAST
    `,
    [politicianId, normalizedKeys],
  );

  for (const row of result.rows) {
    const current = values.get(row.field_key);
    const candidate = evidenceStringValue(row.field_value_json);

    if (!values.has(row.field_key)) {
      values.set(row.field_key, row.field_value_json);
      continue;
    }

    if (!hasMeaningfulDetailValue(current) && hasMeaningfulDetailValue(candidate)) {
      values.set(row.field_key, row.field_value_json);
    }
  }

  return values;
}

function evidenceStringValue(value: unknown) {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return null;
}

function hasMeaningfulDetailValue(value: unknown) {
  if (typeof value !== "string") {
    return Boolean(value);
  }

  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  return !normalized.startsWith("nao informado") && !normalized.startsWith("nao informada");
}

async function applyEvidenceOverlayToRow(row: PgPoliticianRow): Promise<PgPoliticianRow> {
  const evidence = await getTopFieldEvidenceForPolitician(row.id, [
    "email",
    "website",
    "naturalidade",
    "nascimento_data",
    "idade",
  ]);

  const detailJson: Partial<PoliticianProfileDetail> = {
    ...((row.detail_json as Partial<PoliticianProfileDetail> | null) ?? {}),
  };

  const naturalidade = evidenceStringValue(evidence.get("naturalidade"));
  const dataNascimento =
    evidenceStringValue(evidence.get("nascimento_data")) ??
    evidenceStringValue(evidence.get("idade"));
  const email = evidenceStringValue(evidence.get("email"));
  const website = evidenceStringValue(evidence.get("website"));

  if (naturalidade && !hasMeaningfulDetailValue(detailJson.naturalidade)) {
    detailJson.naturalidade = naturalidade;
  }
  if (dataNascimento && !hasMeaningfulDetailValue(detailJson.dataNascimento)) {
    detailJson.dataNascimento = dataNascimento;
  }

  return {
    ...row,
    email: row.email || email,
    website: row.website || website,
    detail_json: detailJson as PoliticianProfileDetail,
  };
}

export async function listPoliticians(filters: PoliticianListFilters) {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: listPoliticians indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = listCacheKey(version, filters);
    const cached = await getJsonCache<Awaited<ReturnType<typeof listPoliticiansFromPostgres>>>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await listPoliticiansFromPostgres(filters);
    adapterPgReadState = "available";
    await setJsonCache(cacheKey, result, LIST_CACHE_TTL_SECONDS);
    return result;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback listPoliticians -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function getPoliticianFacets() {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianFacets indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = facetsCacheKey(version);
    const cached = await getJsonCache<Awaited<ReturnType<typeof getPoliticianFacetsFromPostgres>>>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await getPoliticianFacetsFromPostgres();
    adapterPgReadState = "available";
    await setJsonCache(cacheKey, result, FACETS_CACHE_TTL_SECONDS);
    return result;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianFacets -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function getPoliticianBySlug(
  slug: string,
  options?: { enrich?: "default" | "full" },
): Promise<PoliticianDetailResponse | null> {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianBySlug indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = detailCacheKey(version, slug);
    const cached = await getJsonCache<PoliticianDetailResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const fromPg = await getPoliticianBySlugFromPostgres(slug);
    adapterPgReadState = "available";
    if (fromPg) {
      await setJsonCache(cacheKey, fromPg, DETAIL_CACHE_TTL_SECONDS);
      return fromPg;
    }

    return null;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianBySlug -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function getPoliticianInitialBySlug(
  slug: string,
): Promise<PoliticianProfileInitialResponse | null> {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianInitialBySlug indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = initialCacheKey(version, slug);
    const cached = await getJsonCache<PoliticianProfileInitialResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const record = await getPoliticianRecordFromPostgres(slug);
    adapterPgReadState = "available";
    if (!record) {
      return null;
    }

    const { row, detail, offices } = record;
    const inferredIdeology = inferPoliticianIdeologyLabel({
      ideologia: row.ideologia,
      party_acronym: row.party_acronym,
    });
    const evidenceSources = await getEvidenceSourcesForPolitician(row.id);
    const fontes =
      evidenceSources.length > 0
        ? evidenceSources.map((item) => ({
            nome: item.nome,
            url: item.url,
            tipo: item.tipo,
          }))
        : (detail.camposEstruturados ?? [])
            .filter((item, index, items) =>
              items.findIndex((candidate) => candidate.fonteNome === item.fonteNome && candidate.fonteUrl === item.fonteUrl) === index,
            )
            .slice(0, 10)
            .map((item) => ({
              nome: item.fonteNome,
              url: item.fonteUrl ?? null,
              tipo: item.fonteTipo,
            }));

    const alertas = [
      detail.processos.status !== "available" ? "Processos ainda sem evidência forte consolidada." : null,
      detail.analiseNoticiasEscandalos.status !== "available" ? "Cobertura jornalística ainda em expansão." : null,
      fontes.length < 2 ? "Perfil ainda com menos de 2 fontes estruturadas fortes." : null,
    ].filter(Boolean) as string[];

    const result: PoliticianProfileInitialResponse = {
      slug: row.slug,
      nome: row.display_name || row.full_name || row.slug,
      nomeCompleto: row.full_name,
      cargo: primaryOfficeLabel(offices, row.office_title),
      partido: row.party_acronym,
      partidoNome: row.party_name,
      estado: row.state,
      regiao: row.region,
      casa: row.source_house || "desconhecida",
      fotoUrl: sanitizePhotoUrl(row.photo_url),
      updatedAt: toIsoString(row.updated_at),
      statusAtual: row.current_status ?? null,
      scoreRisco: toNumber(row.score_risco, 0),
      nivelRisco: row.nivel_risco || "indefinido",
      ideologiaEstimada: row.ideologia || inferredIdeology,
      resumo: row.resumo || detail.sumarioIA || "",
      profileStatus: toProfileStatus(row.profile_status),
      completenessPercent: toNumber(row.completeness_percent, detail.dossieMeta?.completudePercentual ?? 0),
      fontes,
      alertas,
    };

    await setJsonCache(cacheKey, result, DETAIL_CACHE_TTL_SECONDS);
    return result;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianInitialBySlug -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function getPoliticianSectionsBySlug(
  slug: string,
): Promise<PoliticianProfileSectionsResponse | null> {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianSectionsBySlug indisponivel sem leitura no PostgreSQL");
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = sectionsCacheKey(version, slug);
    const cached = await getJsonCache<PoliticianProfileSectionsResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const record = await getPoliticianRecordFromPostgres(slug);
    adapterPgReadState = "available";
    if (!record) {
      return null;
    }

    const { row, detail } = record;
    const result: PoliticianProfileSectionsResponse = {
      slug: row.slug,
      updatedAt: toIsoString(row.updated_at),
      profileStatus: toProfileStatus(row.profile_status),
      completenessPercent: toNumber(row.completeness_percent, detail.dossieMeta?.completudePercentual ?? 0),
      sections: {
        mandatos: detail.mandatos,
        patrimonioDeclarado: detail.patrimonioDeclarado,
        historico: detail.historico,
        cargosPoliticos: detail.cargosPoliticos,
        filiacao: detail.filiacao,
        presencaPlenario: detail.presencaPlenario,
        desempenhoEleitoral: detail.desempenhoEleitoral,
        empresasLigadas: detail.empresasLigadas,
        doacoesRecebidas: detail.doacoesRecebidas,
        familiaresLigados: detail.familiaresLigados,
        contratosPublicos: detail.contratosPublicos,
        licitacoes: detail.licitacoes,
        historicoDeTrabalho: detail.historicoDeTrabalho,
        movimentacoesSuspeitas: detail.movimentacoesSuspeitas,
        votacoesEComportamento: detail.votacoesEComportamento,
        historicoProcessosEInvestigacoes: detail.historicoProcessosEInvestigacoes,
        processos: detail.processos,
        usoDeVerbaPublica: detail.usoDeVerbaPublica,
        privilegiosERegalias: detail.privilegiosERegalias,
        deteccaoProxyEmpresaFachada: detail.deteccaoProxyEmpresaFachada,
        analiseNoticiasEscandalos: detail.analiseNoticiasEscandalos,
        ultimasNoticias: detail.ultimasNoticias,
        redesSociais: detail.redesSociais,
      },
    };

    await setJsonCache(cacheKey, result, DETAIL_CACHE_TTL_SECONDS);
    return result;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianSectionsBySlug -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function getPoliticianEntityResolution(
  query: string,
): Promise<PoliticianEntityResolutionResponse> {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianEntityResolution indisponivel sem leitura no PostgreSQL");
  }

  const normalized = query.trim();
  if (!normalized) {
    return {
      query_original: query,
      nome_encontrado: null,
      aliases: [],
      cargo: null,
      fonte_principal: null,
      fontes_secundarias: [],
      confidence: 0,
      metodo: "nao_encontrada",
      slug: null,
      aviso: null,
      candidatos: [],
    };
  }

  try {
    const version = await getCacheNamespaceVersion("politicians");
    const cacheKey = resolverCacheKey(version, normalized);
    const cached = await getJsonCache<PoliticianEntityResolutionResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    // Candidatos por nome (sem acento/caixa) e por apelido verificado.
    // A decisão exata/alias/parcial/ambígua é do módulo puro testado
    // (executiveOffices.resolveEntity): parcial NUNCA vira "exata" com
    // confiança alta — era o bug "Lula" -> Lula da Fonte (0.9, exata).
    const compact = normalizeName(normalized).replace(/\s+/g, "");
    const tokens = normalizeName(normalized).split(" ").filter(Boolean).slice(0, 5);
    const tokenParams = tokens.map((t) => `%${t}%`);
    const tokenCondition = tokens
      .map((_, i) => `(${normalizedSql("p.display_name")} LIKE $${i + 3} OR ${normalizedSql("p.full_name")} LIKE $${i + 3})`)
      .join(" AND ");
    const pool = getPgPool();
    const result = await pool.query<{
      slug: string;
      display_name: string | null;
      full_name: string | null;
      office_title: string | null;
      source_url: string | null;
      aliases: string[] | null;
    }>(
      `
        SELECT p.slug, p.display_name, p.full_name, p.office_title, p.source_url,
               COALESCE(array_agg(DISTINCT pa.alias_name) FILTER (WHERE pa.alias_name IS NOT NULL), '{}') AS aliases
        FROM politicians p
        LEFT JOIN politician_aliases pa ON pa.politician_id = p.id
        WHERE ${normalizedSql("p.display_name")} LIKE $1
           OR ${normalizedSql("p.full_name")} LIKE $1
           OR ${normalizedSql("pa.alias_name")} = $2
           OR (${tokenCondition || "FALSE"})
        GROUP BY p.id, p.slug, p.display_name, p.full_name, p.office_title, p.source_url
        ORDER BY
          CASE
            WHEN ${normalizedSql("p.display_name")} = $2 THEN 0
            WHEN ${normalizedSql("p.full_name")} = $2 THEN 1
            ELSE 2
          END,
          p.display_name ASC NULLS LAST
        LIMIT 25
      `,
      [`%${compact}%`, compact, ...tokenParams],
    );
    adapterPgReadState = "available";

    const resolution = resolveEntity(
      normalized,
      result.rows.map((row) => ({
        slug: row.slug,
        displayName: row.display_name,
        fullName: row.full_name,
        officeTitle: row.office_title,
        sourceUrl: row.source_url,
        aliases: row.aliases ?? [],
      })),
    );

    const payload: PoliticianEntityResolutionResponse = {
      query_original: query,
      ...resolution,
    };

    await setJsonCache(cacheKey, payload, RESOLVER_CACHE_TTL_SECONDS);
    return payload;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianEntityResolution -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function getPoliticianPhotoUrlBySlug(slug: string): Promise<string | null> {
  if (!canTryPostgresRead()) {
    throw new Error("PostgreSQL-only mode ativo: getPoliticianPhotoUrlBySlug indisponivel sem leitura no PostgreSQL");
  }

  try {
    const pool = getPgPool();
    const result = await pool.query<{ photo_url: string | null }>(
      `SELECT photo_url FROM politicians WHERE slug = $1 LIMIT 1`,
      [slug],
    );

    const photoUrl = result.rows[0]?.photo_url || null;
    adapterPgReadState = "available";
    if (photoUrl) {
      return photoUrl;
    }

    return null;
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianPhotoUrlBySlug -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function getPoliticianPhotoContextBySlug(
  slug: string,
): Promise<PoliticianPhotoContext | null> {
  if (!canTryPostgresRead()) {
    throw new Error(
      "PostgreSQL-only mode ativo: getPoliticianPhotoContextBySlug indisponivel sem leitura no PostgreSQL",
    );
  }

  try {
    const pool = getPgPool();
    const result = await pool.query<{
      id: number;
      slug: string;
      source: string | null;
      source_house: string | null;
      office_title: string | null;
      external_id: string | null;
      source_url: string | null;
      display_name: string | null;
      full_name: string | null;
      state: string | null;
      region: string | null;
      electoral_state: string | null;
      party_acronym: string | null;
      party_name: string | null;
      current_status: string | null;
      email: string | null;
      website: string | null;
      score_risco: string | number | null;
      nivel_risco: string | null;
      ideologia: string | null;
      resumo: string | null;
      photo_url: string | null;
      photo_source_page: string | null;
      photo_confidence: number | null;
      photo_search_status: string | null;
      updated_at: Date | string | null;
      social_profiles_json: unknown;
      latest_news_json: unknown;
      detail_json: PoliticianProfileDetail | null;
    }>(
      `
        SELECT
          id,
          slug,
          source,
          source_house,
          office_title,
          external_id,
          source_url,
          display_name,
          full_name,
          state,
          region,
          electoral_state,
          party_acronym,
          party_name,
          current_status,
          email,
          website,
          score_risco,
          nivel_risco,
          ideologia,
          resumo,
          photo_url,
          photo_source_page,
          photo_confidence,
          photo_search_status,
          updated_at,
          social_profiles_json,
          latest_news_json,
          detail_json
        FROM politicians
        WHERE slug = $1
        LIMIT 1
      `,
      [slug],
    );

    adapterPgReadState = "available";
    const row = result.rows[0];
    if (!row) {
      return null;
    }

    const detail = normalizePoliticianDetail(
      synthesizePoliticianDetail({
        ...row,
        detail_json: row.detail_json as Partial<PoliticianProfileDetail> | null,
      }),
    );

    return {
      id: row.id,
      slug: row.slug,
      source: row.source,
      sourceHouse: row.source_house,
      officeTitle: row.office_title,
      externalId: row.external_id,
      sourceUrl: row.source_url,
      displayName: row.display_name,
      fullName: row.full_name,
      sourceIdentifiers: detail.identificadoresPublicos
        ? {
            idNoTse: detail.identificadoresPublicos.idNoTse ?? null,
            numeroCandidatura: detail.identificadoresPublicos.numeroCandidatura ?? null,
            idPublico: detail.identificadoresPublicos.idPublico ?? null,
            situacaoEleitoral: detail.identificadoresPublicos.situacaoEleitoral ?? null,
            referenciasSituacao: detail.identificadoresPublicos.referenciasSituacao ?? [],
            baseEleitoral: detail.baseEleitoral ?? null,
          }
        : null,
      photoUrl: row.photo_url,
      photoSourcePage: row.photo_source_page,
      photoConfidence: row.photo_confidence,
      photoSearchStatus: row.photo_search_status,
    };
  } catch (error) {
    logPgFallback("[pg-adapter] fallback getPoliticianPhotoContextBySlug -> sqlite", error);
    if (shouldMarkPgUnavailable(error)) {
      adapterPgReadState = "unavailable";
    }
    throw error;
  }
}

export async function updatePoliticianPhotoUrlBySlug(
  slug: string,
  photoUrl: string,
  metadata?: {
    sourcePage?: string | null;
    confidence?: number | null;
    query?: string | null;
    status?: string | null;
  },
): Promise<void> {
  if (!canTryPostgresRead()) {
    throw new Error(
      "PostgreSQL-only mode ativo: updatePoliticianPhotoUrlBySlug indisponivel sem leitura no PostgreSQL",
    );
  }

  const pool = getPgPool();
  await pool.query(
    `
      UPDATE politicians
      SET photo_url = $2,
          photo_source_page = COALESCE($3, photo_source_page),
          photo_confidence = COALESCE($4, photo_confidence),
          photo_search_query = COALESCE($5, photo_search_query),
          photo_search_status = COALESCE($6, photo_search_status),
          photo_search_attempted_at = now(),
          photo_updated_at = now(),
          updated_at = now()
      WHERE slug = $1
    `,
    [
      slug,
      photoUrl,
      metadata?.sourcePage ?? null,
      metadata?.confidence ?? null,
      metadata?.query ?? null,
      metadata?.status ?? "success",
    ],
  );
}
