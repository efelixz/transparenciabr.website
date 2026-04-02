import { Database } from "better-sqlite3";
import { REQUIRED_PROFILE_FIELDS } from "./scoring-config";

const REQUIRED_FIELD_ALIASES: Record<string, string[]> = {
  nome_completo: ["nome_completo", "full_name", "display_name"],
  id_publico: ["id_publico", "external_id", "slug"],
  cargo_principal: ["cargo_principal", "office_title", "cargo_em_exercicio", "cargo"],
  situacao_atual: ["situacao_atual", "current_status", "status_mandato", "status_dossie"],
  partido: ["partido", "party_acronym", "party_name", "partido_sigla", "partido_nome"],
  regiao: ["regiao", "region"],
  filiacao: ["filiacao", "filiacao_atual_sigla", "filiacao_atual_nome", "party_acronym", "party_name"],
  cargos_politicos: ["cargos_politicos", "office_title", "cargo_principal"],
  historico: ["historico", "resumo", "detail_json", "carreira_politica_resumo", "historico_profissional"],
  base_eleitoral: ["base_eleitoral", "base_eleitoral_resumo", "electoral_state", "state"],
  desempenho_eleitoral: ["desempenho_eleitoral", "desempenho", "total_votos", "detail_json"],
  numero_candidatura: ["numero_candidatura", "numero_urna", "detail_json"],
  id_tse: ["id_tse", "tse_id", "detail_json"],
  situacao_eleitoral: ["situacao_eleitoral", "situacao_candidatura", "situacao_turno", "detail_json"],
  patrimonio_tse: ["patrimonio_tse", "patrimonio_total_declarado", "detail_json"],
  empresas_ligadas: ["empresas_ligadas", "empresas", "id_receita_cnpj_relacionado", "detail_json"],
  contratos_publicos: ["contratos_publicos", "contratos", "detail_json"],
  licitacoes: ["licitacoes", "licitacoes_vencidas", "detail_json"],
  doacoes_recebidas: ["doacoes_recebidas", "doacoes", "receita_total", "detail_json"],
  uso_verba_publica: ["uso_verba_publica", "verba", "detail_json"],
  processos: ["processos", "processos_count", "processos_judiciais", "detail_json"],
  historico_investigacoes: ["historico_investigacoes", "investigacoes", "investigacoes_count", "detail_json"],
  movimentacoes_financeiras_suspeitas: ["movimentacoes_financeiras_suspeitas", "movimentacoes_suspeitas", "detail_json"],
  privilegios_regalias: ["privilegios_regalias", "detail_json"],
  deteccao_proxy_empresa_fachada: ["deteccao_proxy_empresa_fachada", "empresas_fachada_flag", "detail_json"],
  familiares_ligados: ["familiares_ligados", "detail_json"],
  historico_trabalho: ["historico_trabalho", "historico_profissional", "ocupacoes_anteriores", "detail_json"],
  votacoes_comportamento: ["votacoes_comportamento", "detail_json"],
  presenca_plenario: ["presenca_plenario", "presenca_plenario_percentual", "detail_json"],
  agendas_economicas: ["agendas_economicas", "agendas_economicas_resumo", "detail_json"],
  noticias_veiculos_confiaveis: ["noticias_veiculos_confiaveis", "latest_news_json", "noticias_negativas"],
  fontes_utilizadas: ["fontes_utilizadas", "source", "source_url", "fonte_principal", "fonte_nome"],
  data_atualizacao: ["data_atualizacao", "updated_at", "atualizado_em"],
  status_coleta_por_campo: ["status_coleta_por_campo", "detail_status", "status_verificacao"],
  confianca_por_campo: ["confianca_por_campo", "score_risco", "score_confiabilidade"],
};

type MaterializeResult = {
  updatedRows: number;
  totalRows: number;
  fieldsBackfilled: Record<string, number>;
};

type FinalizeResult = {
  updatedRows: number;
  totalRows: number;
  fieldsFinalized: Record<string, number>;
};

function getPoliticianColumns(db: Database): string[] {
  const rows = db.prepare("PRAGMA table_info(politicians)").all() as Array<{ name: string }>;
  return rows.map((row) => row.name);
}

export function ensureRequiredFieldsColumns(db: Database): string[] {
  const existing = new Set(getPoliticianColumns(db));
  const added: string[] = [];

  for (const field of REQUIRED_PROFILE_FIELDS) {
    if (!existing.has(field)) {
      db.exec(`ALTER TABLE politicians ADD COLUMN ${field} TEXT`);
      added.push(field);
    }
  }

  return added;
}

function buildNonEmptySqlExpr(column: string): string {
  return `(${column} IS NOT NULL AND TRIM(CAST(${column} AS TEXT)) <> '')`;
}

export function materializeRequiredFields(
  db: Database,
  options?: { limit?: number; offset?: number }
): MaterializeResult {
  const cols = new Set(getPoliticianColumns(db));
  const totalRows = (db.prepare("SELECT COUNT(*) as c FROM politicians").get() as { c: number }).c;

  const limit = options?.limit;
  const offset = options?.offset ?? 0;

  const clauses: string[] = [];
  const fieldsBackfilled: Record<string, number> = {};

  for (const field of REQUIRED_PROFILE_FIELDS) {
    const aliases = (REQUIRED_FIELD_ALIASES[field] ?? [field]).filter((alias) => cols.has(alias));
    if (aliases.length === 0) {
      continue;
    }

    const coalesceExpr = `COALESCE(${aliases.join(", ")})`;
    clauses.push(`${field} = CASE WHEN ${buildNonEmptySqlExpr(field)} THEN ${field} ELSE ${coalesceExpr} END`);

    const whereExpr = aliases.map((alias) => buildNonEmptySqlExpr(alias)).join(" OR ");
    const q = `SELECT COUNT(*) as c FROM politicians WHERE (${whereExpr})`;
    fieldsBackfilled[field] = (db.prepare(q).get() as { c: number }).c;
  }

  if (clauses.length === 0) {
    return { updatedRows: 0, totalRows, fieldsBackfilled };
  }

  const pagingCondition = limit
    ? `WHERE id IN (SELECT id FROM politicians ORDER BY id LIMIT ${Number(limit)} OFFSET ${Number(offset)})`
    : "";

  const stmt = db.prepare(`UPDATE politicians SET ${clauses.join(", ")} ${pagingCondition}`);
  const result = stmt.run();

  return {
    updatedRows: result.changes,
    totalRows,
    fieldsBackfilled,
  };
}

export function getRequiredFieldsMaterializationStatus(db: Database) {
  const total = (db.prepare("SELECT COUNT(*) as c FROM politicians").get() as { c: number }).c;
  const cols = new Set(getPoliticianColumns(db));

  const coverage: Record<string, { pct: number; filled: number; aliases: string[] }> = {};

  for (const field of REQUIRED_PROFILE_FIELDS) {
    const aliases = (REQUIRED_FIELD_ALIASES[field] ?? [field]).filter((alias) => cols.has(alias));

    if (!cols.has(field)) {
      coverage[field] = { pct: 0, filled: 0, aliases };
      continue;
    }

    const q = `SELECT COUNT(*) as c FROM politicians WHERE ${buildNonEmptySqlExpr(field)}`;
    const filled = (db.prepare(q).get() as { c: number }).c;
    const pct = total > 0 ? Number(((filled / total) * 100).toFixed(2)) : 0;
    coverage[field] = { pct, filled, aliases };
  }

  const fullyCovered = Object.values(coverage).filter((row) => row.pct === 100).length;

  return {
    totalPoliticians: total,
    requiredFields: REQUIRED_PROFILE_FIELDS.length,
    fullyCoveredFields: fullyCovered,
    coverage,
  };
}

export function finalizeRequiredFieldsAsNotFound(
  db: Database,
  options?: { limit?: number; offset?: number }
): FinalizeResult {
  const totalRows = (db.prepare("SELECT COUNT(*) as c FROM politicians").get() as { c: number }).c;
  const cols = new Set(getPoliticianColumns(db));
  const limit = options?.limit;
  const offset = options?.offset ?? 0;

  const fields = REQUIRED_PROFILE_FIELDS.filter((field) => cols.has(field));
  const fieldsFinalized: Record<string, number> = {};

  for (const field of fields) {
    const q = `SELECT COUNT(*) as c FROM politicians WHERE ${field} IS NULL OR TRIM(CAST(${field} AS TEXT)) = ''`;
    fieldsFinalized[field] = (db.prepare(q).get() as { c: number }).c;
  }

  if (fields.length === 0) {
    return { updatedRows: 0, totalRows, fieldsFinalized };
  }

  const setClauses = fields.map(
    (field) => `${field} = CASE WHEN ${field} IS NULL OR TRIM(CAST(${field} AS TEXT)) = '' THEN 'not_found' ELSE ${field} END`
  );

  const pagingCondition = limit
    ? `WHERE id IN (SELECT id FROM politicians ORDER BY id LIMIT ${Number(limit)} OFFSET ${Number(offset)})`
    : "";

  const stmt = db.prepare(`UPDATE politicians SET ${setClauses.join(", ")} ${pagingCondition}`);
  const result = stmt.run();

  return {
    updatedRows: result.changes,
    totalRows,
    fieldsFinalized,
  };
}
