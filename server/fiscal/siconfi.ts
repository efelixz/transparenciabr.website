/**
 * Cliente mínimo da API pública do SICONFI (Tesouro Nacional).
 * Base e parâmetros confirmados na documentação em apidatalake.tesouro.gov.br/docs/siconfi/
 * e em chamadas reais de leitura (GET /rreo, exercício 2024, 6º bimestre, Tocantins).
 * Fonte: os dados são enviados pelos próprios entes; podem divergir das publicações locais.
 */
import { readJsonCapped } from "../security/safeUrl";

export const SICONFI_BASE = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt";

export interface RreoRow {
  exercicio: number;
  periodo: number;
  cod_ibge: number;
  uf: string;
  anexo: string;
  rotulo?: string;
  coluna: string;
  cod_conta: string;
  conta: string;
  valor: number | null;
}

export interface RreoQuery {
  year: number;
  period: number;
  ibgeCode: number;
  sphere: "E" | "M" | "U";
  annex?: string;
}

export function buildRreoUrl(query: RreoQuery, base = SICONFI_BASE): string {
  if (!Number.isInteger(query.year) || query.year < 2013 || query.year > 2100) throw new RangeError("Exercício inválido.");
  if (!Number.isInteger(query.period) || query.period < 1 || query.period > 6) throw new RangeError("Bimestre deve estar entre 1 e 6.");
  if (!Number.isInteger(query.ibgeCode) || query.ibgeCode < 1) throw new RangeError("Código IBGE inválido.");
  const params = new URLSearchParams({
    an_exercicio: String(query.year),
    nr_periodo: String(query.period),
    co_tipo_demonstrativo: "RREO",
    no_anexo: query.annex ?? "RREO-Anexo 01",
    id_ente: String(query.ibgeCode),
    co_esfera: query.sphere,
  });
  return `${base}/rreo?${params.toString()}`;
}

/** Busca as linhas do RREO. A API pode demorar; use timeout e cache na camada chamadora. */
export async function fetchRreo(query: RreoQuery, fetchImpl: typeof fetch = fetch, timeoutMs = 150_000): Promise<RreoRow[]> {
  const response = await fetchImpl(buildRreoUrl(query), { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`SICONFI respondeu HTTP ${response.status}.`);
  const body = await readJsonCapped<{ items?: RreoRow[] }>(response, 32 * 1024 * 1024);
  return Array.isArray(body.items) ? body.items : [];
}

/** Valor de uma conta do RREO em uma coluna, ou null se a conta não existir. */
export function findRreoValue(rows: RreoRow[], codConta: string, coluna: string): number | null {
  const row = rows.find((item) => item.cod_conta === codConta && item.coluna === coluna);
  return row?.valor ?? null;
}
