/**
 * Persistência e leitura dos agregados ANP por município/semana.
 * Schema em combustivelSchema.sql (arquivo próprio; não toca schema.sql
 * compartilhado). Sem banco de produção aqui: quem chama decide a conexão
 * (pool padrão de server/postgres/client, ou um fake nos testes).
 */
import { getPgPool } from "../postgres/client";
import type { AliasMunicipioAnp, AnpPrecoMunicipioCasado, MunicipioAnpNaoCasado } from "./combustivelCasamento";
import { COMBUSTIVEL_SCHEMA_SQL } from "./combustivelSchema";

export type PoolMinimo = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
};

export type RegistroImportacaoAnp = {
  arquivoUrl: string;
  sha256: string | null;
  bytes: number | null;
  linhasLidas: number | null;
  linhasDescartadas: number | null;
  agregados: number | null;
  agregadosCasados: number | null;
  naoCasados: MunicipioAnpNaoCasado[];
  status: "ok" | "parcial" | "erro";
  erro: string | null;
};

export type SemanaCombustivel = {
  semanaInicio: string;
  coletas: number;
  precoMedio: number;
  precoMinimo: number;
  precoMaximo: number;
  primeiraColeta: string;
  ultimaColeta: string;
  arquivoUrl: string;
  coletadoEm: string | null;
};

export type ComparacaoCombustivel = {
  /** Média ponderada pelas coletas da amostra, mesma semana/produto/unidade. */
  precoMedioPonderado: number;
  coletas: number;
  municipios: number;
};

export type ConsultaCombustivelCidade = {
  uf: string;
  /** Um dos dois: código IBGE (preferido) ou nome normalizado dentro da UF. */
  municipioIbgeId?: number;
  municipioNomeNormalizado?: string;
  produto: string;
  semanas: number;
};

export type ResultadoConsultaCombustivel = {
  municipio: { ibgeId: number; nome: string; uf: string } | null;
  unidade: string | null;
  /** Série do município, semana mais recente primeiro. */
  serie: SemanaCombustivel[];
  /** Comparação na semana mais recente da série; null sem série comparável. */
  comparacao: { semanaInicio: string; estado: ComparacaoCombustivel | null; nacional: ComparacaoCombustivel | null } | null;
  /** Cobertura importada do produto (para distinguir "fora da amostra" de "nunca importou"). */
  cobertura: { semanaMaisRecente: string | null; municipiosNaSemanaMaisRecente: number; coletadoEm: string | null };
};

export interface RepositorioCombustivel {
  garantirSchema(): Promise<void>;
  listarAliases(): Promise<AliasMunicipioAnp[]>;
  gravarAgregados(casados: AnpPrecoMunicipioCasado[], arquivoUrl: string): Promise<number>;
  registrarImportacao(registro: RegistroImportacaoAnp): Promise<void>;
  consultarCidade(consulta: ConsultaCombustivelCidade): Promise<ResultadoConsultaCombustivel>;
}

/** Erro do Postgres para tabela inexistente (importação nunca rodou). */
export function isTabelaCombustivelAusente(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "42P01";
}

const UPSERT_SQL = `
INSERT INTO anp_combustivel_municipio_semana (
  uf, municipio_ibge_id, municipio_nome_ibge, municipio_nome_normalizado,
  municipio_nome_anp, produto, unidade, semana_inicio, coletas,
  preco_medio, preco_minimo, preco_maximo, primeira_coleta, ultima_coleta,
  arquivo_url, coletado_em, atualizado_em
) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now(),now())
ON CONFLICT (municipio_ibge_id, produto, unidade, semana_inicio) DO UPDATE SET
  uf = EXCLUDED.uf,
  municipio_nome_ibge = EXCLUDED.municipio_nome_ibge,
  municipio_nome_normalizado = EXCLUDED.municipio_nome_normalizado,
  municipio_nome_anp = EXCLUDED.municipio_nome_anp,
  coletas = EXCLUDED.coletas,
  preco_medio = EXCLUDED.preco_medio,
  preco_minimo = EXCLUDED.preco_minimo,
  preco_maximo = EXCLUDED.preco_maximo,
  primeira_coleta = EXCLUDED.primeira_coleta,
  ultima_coleta = EXCLUDED.ultima_coleta,
  arquivo_url = EXCLUDED.arquivo_url,
  coletado_em = EXCLUDED.coletado_em,
  atualizado_em = now()`;

function numero(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function textoData(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "").slice(0, 10);
}

function textoTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function criarRepositorioCombustivelPg(pool: PoolMinimo = getPgPool()): RepositorioCombustivel {
  return {
    async garantirSchema() {
      await pool.query(COMBUSTIVEL_SCHEMA_SQL);
    },

    async listarAliases() {
      const result = await pool.query(
        "SELECT uf, nome_anp_normalizado, municipio_ibge_id, municipio_nome_ibge FROM anp_municipio_alias",
      );
      return result.rows.map((row) => ({
        uf: String(row.uf),
        nomeAnpNormalizado: String(row.nome_anp_normalizado),
        municipioIbgeId: numero(row.municipio_ibge_id),
        municipioNomeIbge: String(row.municipio_nome_ibge),
      }));
    },

    async gravarAgregados(casados, arquivoUrl) {
      // Upsert linha a linha em lotes: o agregado semanal nacional é da ordem
      // de milhares de linhas, não milhões; simplicidade > SQL gigante.
      let gravados = 0;
      for (const item of casados) {
        await pool.query(UPSERT_SQL, [
          item.uf,
          item.municipioIbgeId,
          item.municipioNomeIbge,
          item.municipioNomeNormalizado,
          item.municipioNomeAnp,
          item.produto,
          item.unidade,
          item.semanaInicio,
          item.coletas,
          item.precoMedio,
          item.precoMinimo,
          item.precoMaximo,
          item.primeiraColeta,
          item.ultimaColeta,
          arquivoUrl,
        ]);
        gravados += 1;
      }
      return gravados;
    },

    async registrarImportacao(registro) {
      await pool.query(
        `INSERT INTO anp_combustivel_importacao (
           arquivo_url, sha256, bytes, linhas_lidas, linhas_descartadas,
           agregados, agregados_casados, nao_casados, status, erro, concluido_em
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,now())`,
        [
          registro.arquivoUrl,
          registro.sha256,
          registro.bytes,
          registro.linhasLidas,
          registro.linhasDescartadas,
          registro.agregados,
          registro.agregadosCasados,
          JSON.stringify(registro.naoCasados),
          registro.status,
          registro.erro,
        ],
      );
    },

    async consultarCidade(consulta) {
      const filtroMunicipio = consulta.municipioIbgeId
        ? { sql: "municipio_ibge_id = $1", params: [consulta.municipioIbgeId] as unknown[] }
        : { sql: "uf = $1 AND municipio_nome_normalizado = $2", params: [consulta.uf, consulta.municipioNomeNormalizado || ""] as unknown[] };
      const base = filtroMunicipio.params.length;
      const serieResult = await pool.query(
        `SELECT uf, municipio_ibge_id, municipio_nome_ibge, unidade,
                semana_inicio::text AS semana_inicio, coletas,
                preco_medio::text AS preco_medio, preco_minimo::text AS preco_minimo,
                preco_maximo::text AS preco_maximo,
                primeira_coleta::text AS primeira_coleta, ultima_coleta::text AS ultima_coleta,
                arquivo_url, coletado_em
           FROM anp_combustivel_municipio_semana
          WHERE ${filtroMunicipio.sql} AND produto = $${base + 1}
          ORDER BY semana_inicio DESC
          LIMIT $${base + 2}`,
        [...filtroMunicipio.params, consulta.produto, consulta.semanas],
      );

      const coberturaResult = await pool.query(
        `SELECT max(semana_inicio)::text AS semana_mais_recente, max(coletado_em) AS coletado_em
           FROM anp_combustivel_municipio_semana WHERE produto = $1`,
        [consulta.produto],
      );
      const semanaMaisRecente: string | null = coberturaResult.rows[0]?.semana_mais_recente || null;
      let municipiosNaSemanaMaisRecente = 0;
      if (semanaMaisRecente) {
        const count = await pool.query(
          `SELECT count(DISTINCT municipio_ibge_id)::int AS total
             FROM anp_combustivel_municipio_semana WHERE produto = $1 AND semana_inicio = $2`,
          [consulta.produto, semanaMaisRecente],
        );
        municipiosNaSemanaMaisRecente = numero(count.rows[0]?.total);
      }
      const cobertura = {
        semanaMaisRecente,
        municipiosNaSemanaMaisRecente,
        coletadoEm: textoTimestamp(coberturaResult.rows[0]?.coletado_em),
      };

      if (!serieResult.rows.length) {
        return { municipio: null, unidade: null, serie: [], comparacao: null, cobertura };
      }

      // Um produto pode ter mais de uma unidade em eras diferentes; a série
      // exibida é a da unidade da semana mais recente, sem misturar unidades.
      const unidade = String(serieResult.rows[0].unidade);
      const linhas = serieResult.rows.filter((row) => String(row.unidade) === unidade);
      const serie: SemanaCombustivel[] = linhas.map((row) => ({
        semanaInicio: textoData(row.semana_inicio),
        coletas: numero(row.coletas),
        precoMedio: numero(row.preco_medio),
        precoMinimo: numero(row.preco_minimo),
        precoMaximo: numero(row.preco_maximo),
        primeiraColeta: textoData(row.primeira_coleta),
        ultimaColeta: textoData(row.ultima_coleta),
        arquivoUrl: String(row.arquivo_url),
        coletadoEm: textoTimestamp(row.coletado_em),
      }));
      const municipio = {
        ibgeId: numero(serieResult.rows[0].municipio_ibge_id),
        nome: String(serieResult.rows[0].municipio_nome_ibge),
        uf: String(serieResult.rows[0].uf),
      };

      // Comparação só na MESMA semana/produto/unidade da semana mais recente
      // do município (regra saoComparaveis), ponderada pelas coletas.
      const semanaComparacao = serie[0].semanaInicio;
      const comparacaoSql = (filtroUf: boolean) => `
        SELECT (sum(preco_medio * coletas) / nullif(sum(coletas), 0))::text AS preco_medio_ponderado,
               sum(coletas)::int AS coletas,
               count(DISTINCT municipio_ibge_id)::int AS municipios
          FROM anp_combustivel_municipio_semana
         WHERE produto = $1 AND unidade = $2 AND semana_inicio = $3${filtroUf ? " AND uf = $4" : ""}`;
      const [estadoResult, nacionalResult] = await Promise.all([
        pool.query(comparacaoSql(true), [consulta.produto, unidade, semanaComparacao, municipio.uf]),
        pool.query(comparacaoSql(false), [consulta.produto, unidade, semanaComparacao]),
      ]);
      const mapearComparacao = (row: any): ComparacaoCombustivel | null =>
        row && row.preco_medio_ponderado !== null && numero(row.coletas) > 0
          ? { precoMedioPonderado: numero(row.preco_medio_ponderado), coletas: numero(row.coletas), municipios: numero(row.municipios) }
          : null;

      return {
        municipio,
        unidade,
        serie,
        comparacao: {
          semanaInicio: semanaComparacao,
          estado: mapearComparacao(estadoResult.rows[0]),
          nacional: mapearComparacao(nacionalResult.rows[0]),
        },
        cobertura,
      };
    },
  };
}
