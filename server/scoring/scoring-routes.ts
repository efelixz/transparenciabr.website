/**
 * Rotas de API para o sistema de scoring
 */

import { RequestHandler } from "express";
import { openDb } from "../db";
import { validateProfileScoreInput, calculateProfileScoreWithAudit } from "./scoring-orchestrator";
import {
  saveProfileScore,
  getProfileScore,
  getProfileScoreHistory,
  getScoreAudit,
  getScoringStatistics,
} from "./scoring-persistence";
import {
  ensureRequiredFieldsColumns,
  finalizeRequiredFieldsAsNotFound,
  materializeRequiredFields,
  getRequiredFieldsMaterializationStatus,
} from "./required-fields-materializer";
import {
  CRITICAL_FIELDS,
  FIELD_WEIGHTS,
  INTEGRITY_FIELDS,
  REQUIRED_FIELD_GROUPS,
  REQUIRED_PROFILE_FIELDS,
} from "./scoring-config";
import { FieldStatus, ProfileField, SourceType } from "./scoring-types";

function toStatus(value: unknown, preferOfficial = false): FieldStatus {
  if (value === null || value === undefined) {
    return "not_found";
  }
  if (typeof value === "string" && value.trim() === "") {
    return "not_found";
  }
  if (Array.isArray(value) && value.length === 0) {
    return "not_found";
  }
  if (typeof value === "string") {
    const normalized = value.toLowerCase();
    if (normalized.includes("parcial") || normalized.includes("incompleto")) {
      return "partial";
    }
  }
  return preferOfficial ? "official_confirmed" : "available";
}

function detectSourceType(fieldKey: string): SourceType {
  if (
    fieldKey === "patrimonio_tse" ||
    fieldKey === "processos_judiciais" ||
    fieldKey === "investigacoes_abertas" ||
    fieldKey === "doacoes_recebidas"
  ) {
    return "electoral_official";
  }

  if (fieldKey === "contratos_publicos" || fieldKey === "uso_verba_publica") {
    return "transparency_public";
  }

  return "official_secondary";
}

function makeField(
  fieldKey: string,
  value: unknown,
  fieldLabel: string,
  sourceName: string,
  preferOfficial = false
): ProfileField {
  const status = toStatus(value, preferOfficial);
  const sourceType = detectSourceType(fieldKey);

  return {
    field_key: fieldKey,
    field_label: fieldLabel,
    status,
    value: value === undefined ? null : (value as string | number | boolean | null),
    weight: FIELD_WEIGHTS[fieldKey] ?? 1,
    is_critical: CRITICAL_FIELDS.includes(fieldKey),
    is_integrity_field: INTEGRITY_FIELDS.includes(fieldKey),
    sources:
      status === "not_found"
        ? []
        : [
            {
              source_type: sourceType,
              source_name: sourceName,
            },
          ],
  };
}

function firstDefined(...values: unknown[]): unknown {
  for (const value of values) {
    if (value === null || value === undefined) {
      continue;
    }
    if (typeof value === "string" && value.trim() === "") {
      continue;
    }
    if (Array.isArray(value) && value.length === 0) {
      continue;
    }
    return value;
  }
  return null;
}

function getFieldCandidate(politician: any, fieldKey: string): unknown {
  switch (fieldKey) {
    case "nome_completo":
    case "full_name":
      return firstDefined(politician.nome_completo, politician.full_name, politician.display_name);
    case "id_publico":
      return firstDefined(politician.id_publico, politician.id, politician.slug);
    case "cargo_principal":
      return firstDefined(politician.cargo_principal, politician.cargo_em_exercicio, politician.cargo);
    case "situacao_atual":
      return firstDefined(politician.situacao_atual, politician.status_mandato, politician.status_dossie);
    case "partido":
      return firstDefined(politician.partido, politician.partido_sigla, politician.partido_nome);
    case "regiao":
      return politician.regiao;
    case "filiacao":
      return firstDefined(politician.filiacao, politician.filiacao_atual_sigla, politician.filiacao_atual_nome);
    case "cargos_politicos":
      return firstDefined(politician.cargos_politicos, politician.cargo_principal);
    case "historico":
      return firstDefined(politician.historico, politician.carreira_politica_resumo, politician.historico_profissional);
    case "base_eleitoral":
      return politician.base_eleitoral_resumo;
    case "desempenho_eleitoral":
      return firstDefined(politician.desempenho_eleitoral, politician.desempenho, politician.total_votos);
    case "numero_candidatura":
      return firstDefined(politician.numero_candidatura, politician.numero_urna);
    case "id_tse":
      return firstDefined(politician.id_tse, politician.tse_id);
    case "situacao_eleitoral":
      return firstDefined(politician.situacao_eleitoral, politician.situacao_candidatura, politician.situacao_turno);
    case "patrimonio_tse":
      return firstDefined(politician.patrimonio_tse, politician.patrimonio_total_declarado);
    case "empresas_ligadas":
      return firstDefined(politician.empresas_ligadas, politician.empresas, politician.id_receita_cnpj_relacionado);
    case "contratos_publicos":
      return firstDefined(politician.contratos_publicos, politician.contratos);
    case "licitacoes":
      return firstDefined(politician.licitacoes, politician.licitacoes_vencidas);
    case "doacoes_recebidas":
      return firstDefined(politician.doacoes_recebidas, politician.doacoes, politician.receita_total);
    case "uso_verba_publica":
      return firstDefined(politician.uso_verba_publica, politician.verba);
    case "processos":
      return firstDefined(politician.processos, politician.processos_count, politician.processos_judiciais);
    case "historico_investigacoes":
      return firstDefined(politician.historico_investigacoes, politician.investigacoes, politician.investigacoes_count);
    case "movimentacoes_financeiras_suspeitas":
      return firstDefined(politician.movimentacoes_financeiras_suspeitas, politician.movimentacoes_suspeitas);
    case "privilegios_regalias":
      return firstDefined(politician.privilegios_regalias, politician["privilégios_regalias"]);
    case "deteccao_proxy_empresa_fachada":
      return firstDefined(politician.deteccao_proxy_empresa_fachada, politician.empresas_fachada_flag);
    case "familiares_ligados":
      return politician.familiares_ligados;
    case "historico_trabalho":
      return firstDefined(politician.historico_trabalho, politician.historico_profissional, politician.ocupacoes_anteriores);
    case "votacoes_comportamento":
      return politician.votacoes_comportamento;
    case "presenca_plenario":
      return firstDefined(politician.presenca_plenario, politician.presenca_plenario_percentual);
    case "agendas_economicas":
      return firstDefined(politician.agendas_economicas, politician.agendas_economicas_resumo);
    case "noticias_veiculos_confiaveis":
      return firstDefined(politician.noticias_veiculos_confiaveis, politician.noticias_negativas);
    case "fontes_utilizadas":
      return firstDefined(politician.fontes_utilizadas, politician.fonte_principal, politician.fonte_nome);
    case "data_atualizacao":
      return firstDefined(politician.data_atualizacao, politician.atualizado_em, politician.updated_at);
    case "status_coleta_por_campo":
      return firstDefined(politician.status_coleta_por_campo, politician.status_verificacao, "pendente");
    case "confianca_por_campo":
      return firstDefined(politician.confianca_por_campo, politician.score_confiabilidade);
    default:
      return politician[fieldKey];
  }
}

function sourceNameForField(fieldKey: string): string {
  if (["patrimonio_tse", "numero_candidatura", "id_tse", "situacao_eleitoral", "desempenho_eleitoral"].includes(fieldKey)) {
    return "TSE";
  }
  if (["contratos_publicos", "licitacoes", "uso_verba_publica"].includes(fieldKey)) {
    return "Portal da Transparência";
  }
  if (["processos", "historico_investigacoes"].includes(fieldKey)) {
    return "Bases judiciais";
  }
  return "Base consolidada";
}

function buildProfileFields(politician: any): ProfileField[] {
  return REQUIRED_PROFILE_FIELDS.map((fieldKey) => {
    const value = getFieldCandidate(politician, fieldKey);
    const label = fieldKey.replace(/_/g, " ");
    const sourceName = sourceNameForField(fieldKey);
    const preferOfficial = ["nome_completo", "patrimonio_tse", "id_tse", "numero_candidatura"].includes(fieldKey);
    return makeField(fieldKey, value, label, sourceName, preferOfficial);
  });
}

function buildRequiredFieldAudit(fields: ProfileField[]) {
  const byKey = new Map(fields.map((field) => [field.field_key, field]));
  const missingRequiredFields: string[] = [];
  const partialRequiredFields: string[] = [];
  const filledRequiredFields: string[] = [];

  for (const fieldKey of REQUIRED_PROFILE_FIELDS) {
    const field = byKey.get(fieldKey);
    const status = field?.status ?? "not_found";

    if (status === "not_found" || status === "unavailable" || status === "pending" || status === "error") {
      missingRequiredFields.push(fieldKey);
      continue;
    }

    if (status === "partial") {
      partialRequiredFields.push(fieldKey);
      continue;
    }

    filledRequiredFields.push(fieldKey);
  }

  const groups = REQUIRED_FIELD_GROUPS.map((group) => {
    const groupMissing = group.fields.filter((fieldKey) => missingRequiredFields.includes(fieldKey));
    const groupPartial = group.fields.filter((fieldKey) => partialRequiredFields.includes(fieldKey));
    const groupFilled = group.fields.filter((fieldKey) => filledRequiredFields.includes(fieldKey));

    return {
      group: group.group,
      priority: group.priority,
      total: group.fields.length,
      filled: groupFilled.length,
      partial: groupPartial.length,
      missing: groupMissing.length,
      missing_fields: groupMissing,
      partial_fields: groupPartial,
    };
  });

  return {
    total_required_fields: REQUIRED_PROFILE_FIELDS.length,
    filled_required_fields_count: filledRequiredFields.length,
    partial_required_fields_count: partialRequiredFields.length,
    missing_required_fields_count: missingRequiredFields.length,
    missing_required_fields: missingRequiredFields,
    partial_required_fields: partialRequiredFields,
    groups,
  };
}

function resolveSlugParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function parseIsoDateMs(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }

  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return parsed;
}

function shouldRecalculatePersistedScore(
  politician: any,
  score: (ReturnType<typeof getProfileScore> & { calculated_at?: string }) | null,
  requiredFieldsAudit: ReturnType<typeof buildRequiredFieldAudit>,
) {
  if (!score) {
    return true;
  }

  const politicianUpdatedAt = parseIsoDateMs(politician.updated_at);
  const scoreCalculatedAt = parseIsoDateMs(score.calculated_at);

  if (!scoreCalculatedAt) {
    return true;
  }

  if (politicianUpdatedAt && politicianUpdatedAt > scoreCalculatedAt + 1000) {
    return true;
  }

  if (
    score.score_confidence <= 0 &&
    requiredFieldsAudit.filled_required_fields_count > 0
  ) {
    return true;
  }

  return false;
}

function calculateAndPersistScoreForPolitician(
  slug: string,
  profileFields: ProfileField[],
) {
  const input = {
    politician_slug: slug,
    fields: profileFields,
  };

  const validation = validateProfileScoreInput(input);
  if (!validation.valid) {
    return {
      ok: false as const,
      statusCode: 422,
      payload: {
        error: "Score input invalid",
        message: validation.errors.join("; "),
      },
    };
  }

  const scoreResult = calculateProfileScoreWithAudit(input);
  const db = openDb();
  const saveResult = saveProfileScore(db, slug, scoreResult.score_result, scoreResult);
  db.close();

  if (!saveResult.success) {
    return {
      ok: false as const,
      statusCode: 500,
      payload: {
        error: "Failed to save calculated score",
        message: saveResult.error,
      },
    };
  }

  return {
    ok: true as const,
    data: scoreResult,
  };
}

// ============================================================================
// GET /api/politicos/:slug/score
// Recupera o score atual de um político
// ============================================================================

export const getScoreRoute: RequestHandler = (req, res) => {
  const slug = resolveSlugParam(req.params.slug);
  const db = openDb();

  if (!slug) {
    res.status(400).json({ error: "Missing slug parameter" });
    return;
  }

  const getPoliticianStmt = db.prepare("SELECT * FROM politicians WHERE slug = ?");
  const politician = getPoliticianStmt.get(slug) as any;

  if (!politician) {
    res.status(404).json({
      error: "Politician not found",
      message: `Político ${slug} não encontrado`,
    });
    return;
  }

  const profileFields = buildProfileFields(politician);
  const requiredFieldsAudit = buildRequiredFieldAudit(profileFields);
  const score = getProfileScore(db, slug);
  db.close();

  if (shouldRecalculatePersistedScore(politician, score, requiredFieldsAudit)) {
    try {
      const calculated = calculateAndPersistScoreForPolitician(slug, profileFields);
      if (!calculated.ok) {
        res.status(calculated.statusCode).json(calculated.payload);
        return;
      }

      res.json({
        success: true,
        data: {
          ...calculated.data.score_result,
          slug,
          last_calculation: calculated.data.score_result.calculated_at,
          required_fields_audit: requiredFieldsAudit,
        },
      });
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro desconhecido";
      res.status(500).json({
        error: "Failed to calculate score on-demand",
        message,
      });
      return;
    }
  }

  res.json({
    success: true,
    data: {
      ...score,
      required_fields_audit: requiredFieldsAudit,
    },
  });
};

// ============================================================================
// POST /api/politicos/:slug/score/recalculate
// Força recalculation do score
// ============================================================================

export const recalculateScoreRoute: RequestHandler = (req, res) => {
  const slug = resolveSlugParam(req.params.slug);
  const db = openDb();

  if (!slug) {
    res.status(400).json({ error: "Missing slug parameter" });
    return;
  }

  try {
    // Recupera dados do político
    const getPoliticianStmt = db.prepare(`
      SELECT * FROM politicians WHERE slug = ?
    `);
    const politician = getPoliticianStmt.get(slug) as any;

    if (!politician) {
      res.status(404).json({ error: `Político ${slug} não encontrado` });
      return;
    }

    // Constrói input do score com todos os campos disponíveis
    const input = {
      politician_slug: slug,
      fields: buildProfileFields(politician),
    };

    const requiredFieldsAudit = buildRequiredFieldAudit(input.fields);
    db.close();

    const calculated = calculateAndPersistScoreForPolitician(slug, input.fields);
    if (!calculated.ok) {
      res.status(calculated.statusCode).json(calculated.payload);
      return;
    }

    res.json({
      success: true,
      data: {
        ...calculated.data.score_result,
        required_fields_audit: requiredFieldsAudit,
      },
      audit_summary: {
        coverage: calculated.data.coverage_breakdown.raw_coverage,
        quality: calculated.data.source_quality_breakdown.score,
        evidence: calculated.data.evidence_breakdown.score,
        integrity: calculated.data.integrity_risk_breakdown.score,
        confidence: calculated.data.score_result.score_confidence,
        cap_applied: calculated.data.score_result.cap.cap_applied,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({
      error: "Failed to recalculate score",
      message,
    });
  }
};

// ============================================================================
// GET /api/politicos/:slug/score/history
// Recupera histórico de scores
// ============================================================================

export const getScoreHistoryRoute: RequestHandler = (req, res) => {
  const slug = resolveSlugParam(req.params.slug);
  const { limit = "10" } = req.query;
  const db = openDb();

  if (!slug) {
    res.status(400).json({ error: "Missing slug parameter" });
    return;
  }

  const limitNum = Math.min(parseInt(limit as string) || 10, 100);
  const history = getProfileScoreHistory(db, slug, limitNum);

  res.json({
    success: true,
    data: history,
    count: history.length,
  });
};

// ============================================================================
// GET /api/politicos/:slug/score/audit
// Recupera auditoria completa
// ============================================================================

export const getScoreAuditRoute: RequestHandler = (req, res) => {
  const slug = resolveSlugParam(req.params.slug);
  const db = openDb();

  if (!slug) {
    res.status(400).json({ error: "Missing slug parameter" });
    return;
  }

  const audit = getScoreAudit(db, slug);

  if (!audit) {
    res.status(404).json({
      error: "Audit not found",
      message: `Nenhuma auditoria disponível para ${slug}`,
    });
    return;
  }

  res.json({
    success: true,
    data: audit,
  });
};

// ============================================================================
// GET /api/scoring/statistics
// Recupera estatísticas globais de scoring
// ============================================================================

export const getScoringStatsRoute: RequestHandler = (req, res) => {
  const db = openDb();

  const stats = getScoringStatistics(db);

  res.json({
    success: true,
    data: stats,
  });
};

// ============================================================================
// POST /api/scoring/batch-recalculate
// Recalcula scores em lote
// ============================================================================

export const batchRecalculateRoute: RequestHandler = (req, res) => {
  const { limit = 50 } = req.body;
  const db = openDb();

  try {
    // Recupera políticos sem score
    const stmt = db.prepare(`
      SELECT slug, display_name 
      FROM politicians
      WHERE score_final IS NULL
      LIMIT ?
    `);
    const politicians = stmt.all(Math.min(limit, 100)) as Array<any>;

    if (politicians.length === 0) {
      res.json({
        success: true,
        message: "Nenhum político sem score para recalcular",
        processed: 0,
        errors: [],
      });
      return;
    }

    const errors: Array<{ slug: string; error: string }> = [];
    let processed = 0;

    for (const politico of politicians) {
      try {
        const getPoliticianStmt = db.prepare("SELECT * FROM politicians WHERE slug = ?");
        const fullRecord = getPoliticianStmt.get(politico.slug) as any;

        const input = {
          politician_slug: politico.slug,
          fields: buildProfileFields(fullRecord),
        };

        const scoreResult = calculateProfileScoreWithAudit(input);
        const saveResult = saveProfileScore(db, politico.slug, scoreResult.score_result, scoreResult);

        if (saveResult.success) {
          processed++;
        } else {
          errors.push({ slug: politico.slug, error: saveResult.error || "Unknown error" });
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        errors.push({ slug: politico.slug, error: msg });
      }
    }

    res.json({
      success: true,
      message: `Processados ${processed} de ${politicians.length}`,
      processed,
      total: politicians.length,
      errors,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({
      error: "Batch calculation failed",
      message,
    });
  }
};

// ============================================================================
// GET /api/scoring/required-fields/status
// Status de cobertura dos campos canônicos obrigatórios
// ============================================================================

export const getRequiredFieldsStatusRoute: RequestHandler = (_req, res) => {
  const db = openDb();

  try {
    const status = getRequiredFieldsMaterializationStatus(db);
    res.json({ success: true, data: status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ error: "Failed to get required fields status", message });
  }
};

// ============================================================================
// POST /api/scoring/required-fields/materialize
// Cria colunas canônicas e faz backfill por aliases
// ============================================================================

export const materializeRequiredFieldsRoute: RequestHandler = (req, res) => {
  const db = openDb();
  const { limit, offset } = (req.body ?? {}) as { limit?: number; offset?: number };

  try {
    const addedColumns = ensureRequiredFieldsColumns(db);
    const result = materializeRequiredFields(db, {
      limit: Number.isFinite(Number(limit)) ? Number(limit) : undefined,
      offset: Number.isFinite(Number(offset)) ? Number(offset) : 0,
    });
    const status = getRequiredFieldsMaterializationStatus(db);

    res.json({
      success: true,
      message: "Materialização dos campos obrigatórios concluída",
      data: {
        added_columns: addedColumns,
        ...result,
        status,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ error: "Failed to materialize required fields", message });
  }
};

// ============================================================================
// POST /api/scoring/required-fields/finalize-not-found
// Marca campos obrigatórios vazios como 'not_found'
// ============================================================================

export const finalizeRequiredFieldsRoute: RequestHandler = (req, res) => {
  const db = openDb();
  const { limit, offset } = (req.body ?? {}) as { limit?: number; offset?: number };

  try {
    const result = finalizeRequiredFieldsAsNotFound(db, {
      limit: Number.isFinite(Number(limit)) ? Number(limit) : undefined,
      offset: Number.isFinite(Number(offset)) ? Number(offset) : 0,
    });
    const status = getRequiredFieldsMaterializationStatus(db);

    res.json({
      success: true,
      message: "Finalização dos campos obrigatórios concluída",
      data: {
        ...result,
        status,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ error: "Failed to finalize required fields", message });
  }
};

// ============================================================================
// Helper: Registra rotas no Express
// ============================================================================

export function registerScoringRoutes(app: any): void {
  // GET score atual
  app.get("/api/politicos/:slug/score", getScoreRoute);

  // POST recalcular score
  app.post("/api/politicos/:slug/score/recalculate", recalculateScoreRoute);

  // GET histórico
  app.get("/api/politicos/:slug/score/history", getScoreHistoryRoute);

  // GET auditoria
  app.get("/api/politicos/:slug/score/audit", getScoreAuditRoute);

  // GET estatísticas
  app.get("/api/scoring/statistics", getScoringStatsRoute);

  // POST batch
  app.post("/api/scoring/batch-recalculate", batchRecalculateRoute);

  // Campos obrigatórios canônicos
  app.get("/api/scoring/required-fields/status", getRequiredFieldsStatusRoute);
  app.post("/api/scoring/required-fields/materialize", materializeRequiredFieldsRoute);
  app.post("/api/scoring/required-fields/finalize-not-found", finalizeRequiredFieldsRoute);
}
