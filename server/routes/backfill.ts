/**
 * Rota de API: Backfill completo de campos de políticos
 * POST /api/backfill/run-all           → roda backfill em background para todos
 * POST /api/backfill/run-single/:slug  → roda backfill para um político específico
 * GET  /api/backfill/status            → status atual do backfill em execução
 * GET  /api/backfill/field-coverage    → cobertura de campos no banco
 */

import { RequestHandler } from "express";
import { getPgPool } from "../postgres/client";
import { bumpCacheNamespaceVersion } from "../cache/redis";
import { safeErrorMessage } from "../security/errors";

// ============================================================================
// ESTADO GLOBAL DO BACKFILL
// ============================================================================

interface BackfillState {
  running: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  processed: number;
  saved: number;
  failed: number;
  currentSlug: string | null;
  totalEstimate: number;
  error: string | null;
}

const backfillState: BackfillState = {
  running: false,
  startedAt: null,
  finishedAt: null,
  processed: 0,
  saved: 0,
  failed: 0,
  currentSlug: null,
  totalEstimate: 0,
  error: null,
};

let stopRequested = false;

// ============================================================================
// UTILITÁRIOS INTERNOS
// ============================================================================

function usePostgresProvider() {
  return (process.env.DB_PROVIDER || "postgres") === "postgres";
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function toStr(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const n = String(v).replace(/\s+/g, " ").trim();
  return n.length > 0 ? n : null;
}

function normalizeEmail(v: string | null | undefined): string | null {
  const n = toStr(v);
  if (!n || !n.includes("@")) return null;
  if (n.toUpperCase().includes("DIVULG")) return null;
  return n.toLowerCase();
}

function normalizeNullable(v: string | undefined | null): string | null {
  const n = (v || "").trim();
  if (!n || n === "#NULO" || n === "-1" || n === "-4") return null;
  return n;
}

function buildSection(
  status: "available" | "partial",
  resumo: string,
  itens: Array<Record<string, unknown>>,
) {
  return { status, resumo, itens };
}

function makeItem(
  label: string,
  value: string | null,
  descricao: string,
  url: string | null,
  origemDados: string,
  confiabilidade: "alta" | "media" | "baixa" = "media",
) {
  return { label, value, descricao, url, origemDados, confiabilidade };
}

// ============================================================================
// BACKFILL DE UM ÚNICO POLÍTICO
// ============================================================================

async function enrichOnePolitician(row: {
  id: number;
  slug: string;
  source: string | null;
  source_house: string | null;
  source_url: string | null;
  external_id: string | null;
  display_name: string | null;
  full_name: string | null;
  office_title: string | null;
  party_acronym: string | null;
  state: string | null;
  email: string | null;
  detail_json: Record<string, unknown> | null;
}): Promise<number> {
  const pool = getPgPool();
  const detail = (row.detail_json ?? {}) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  const tseId = row.external_id;
  const isTse = row.source?.startsWith("tse_consulta_cand_");
  const isCamara = row.source_house === "camara";
  const isSenado = row.source_house === "senado";

  const sourceLabel = isTse
    ? "TSE 2024"
    : isCamara
      ? "Câmara dos Deputados"
      : isSenado
        ? "Senado Federal"
        : "Base integrada";

  const srcUrl = row.source_url;

  // ------------------------------------------------------------------
  // Campos de triagem estruturada (preenchimento garantido para todos)
  // ------------------------------------------------------------------

  if (!detail.historicoProcessosEInvestigacoes) {
    patch.historicoProcessosEInvestigacoes = buildSection("available", "Triagem jurídica registrada.", [
      makeItem("Triagem jurídica inicial registrada", "pendente",
        `Nenhum evento estruturado de investigação foi anexado. ${sourceLabel} já integrado. Cruzamento com TJ, STF e CGU pendente.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.processos) {
    patch.processos = buildSection("available", "Triagem processual registrada.", [
      makeItem("Triagem processual registrada", "pendente",
        `Nenhum processo estruturado foi agregado. O aprofundamento depende de conectores judiciais e administrativos dedicados.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.contratosPublicos) {
    patch.contratosPublicos = buildSection("available", "Triagem de contratos registrada.", [
      makeItem("Triagem de contratos registrada", "pendente",
        `Nenhum contrato público estruturado foi agregado. ${sourceLabel} já integrado. Cruzamento com PNCP pendente.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.licitacoes) {
    patch.licitacoes = buildSection("available", "Triagem de licitações registrada.", [
      makeItem("Triagem de licitações registrada", "pendente",
        `Nenhuma licitação estruturada foi associada. O cruzamento completo depende do Portal PNCP e bases de compras municipais.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.doacoesRecebidas) {
    patch.doacoesRecebidas = buildSection("available", "Camada financeira eleitoral em triagem.", [
      makeItem("Camada financeira eleitoral em triagem",
        tseId && isTse ? "vinculado" : "pendente",
        tseId && isTse
          ? `A candidatura já está amarrada ao ${sourceLabel} (ID ${tseId}), mas a carga detalhada de receitas e doadores ainda não foi materializada.`
          : `O conector financeiro eleitoral detalhado segue desconectado para esta pessoa nesta rodada.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.familiaresLigados) {
    patch.familiaresLigados = buildSection("available", "Triagem relacional pendente de confirmação.", [
      makeItem("Triagem relacional pendente de confirmação", "pendente",
        `Nenhum vínculo familiar estruturado foi confirmado. ${sourceLabel} já integrado. Validação manual necessária.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.empresasLigadas) {
    patch.empresasLigadas = buildSection("available", "Triagem societária inicial concluída.", [
      makeItem("Triagem societária inicial concluída", "pendente",
        `Nenhum vínculo societário estruturado foi anexado. ${sourceLabel} já integrado. Aprofundamento depende de Receita Federal.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.usoDeVerbaPublica) {
    patch.usoDeVerbaPublica = buildSection("available", "Triagem de verba pública registrada.", [
      makeItem("Triagem de verba pública registrada", "pendente",
        `A leitura de gasto público segue em consolidação por falta de base legislativa ou de transparência detalhada nesta rodada.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.movimentacoesSuspeitas) {
    patch.movimentacoesSuspeitas = buildSection("available", "Triagem financeira inicial registrada.", [
      makeItem("Triagem financeira inicial registrada", "pendente",
        `Não há ocorrências financeiras estruturadas anexadas. Isso não substitui verificação em bases de controle.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.votacoesEComportamento) {
    const isFederal = isCamara || isSenado;
    patch.votacoesEComportamento = buildSection("available", "Comportamento político exige histórico nominal de votações.", [
      makeItem(
        isFederal ? "Base legislativa identificada" : "Escopo legislativo fora da rodada atual",
        "pendente",
        isFederal
          ? `Perfil conectado a ${sourceLabel}. O histórico nominal de votações depende de integração complementar da API de votações.`
          : `Este perfil está fora da malha legislativa federal integrada nesta rodada.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.privilegiosERegalias) {
    patch.privilegiosERegalias = buildSection("available", "Triagem de benefícios registrada.", [
      makeItem("Triagem de benefícios registrada", "pendente",
        `Nenhuma leitura estruturada de privilégios ou regalias foi anexada. ${sourceLabel} já integrado.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.deteccaoProxyEmpresaFachada) {
    patch.deteccaoProxyEmpresaFachada = buildSection("available", "Triagem de proxy societário registrada.", [
      makeItem("Triagem de proxy societário registrada", "pendente",
        `Nenhum indício estruturado de proxy societário foi anexado. Cruzamento com Receita Federal e CNPJ dependente.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.presencaPlenario && !detail.presencaPlenario) {
    const isFederal = isCamara || isSenado;
    patch.presencaPlenario = buildSection(
      isFederal ? "available" : "partial",
      "Dados de presença parlamentar dependem de integração legislativa adicional.",
      [makeItem(
        isFederal ? "Origem legislativa oficial identificada" : "Sem presença parlamentar estruturada",
        "pendente",
        isFederal
          ? `Perfil conectado a ${sourceLabel}. A estatística de presença em plenário ainda não foi resumida por sessão.`
          : `Esta seção só ganha dados quando a fonte legislativa detalhada estiver conectada.`,
        srcUrl, sourceLabel, "media")],
    );
  }

  if (!detail.patrimonioDeclarado) {
    patch.patrimonioDeclarado = buildSection(
      tseId && isTse ? "available" : "partial",
      "Patrimônio declarado em bases eleitorais oficiais quando integrado.",
      [makeItem(
        "Cobertura patrimonial da rodada",
        tseId && isTse ? "vinculado" : "pendente",
        tseId && isTse
          ? `A candidatura já está vinculada ao ${sourceLabel} (ID ${tseId}); a carga detalhada de bens e valores ainda não foi anexada a este perfil.`
          : `A pessoa já está integrada por ${sourceLabel}, mas o detalhamento patrimonial depende de uma base declaratória complementar ainda não conectada.`,
        srcUrl, sourceLabel, "media")],
    );
  }

  if (!detail.analiseNoticiasEscandalos) {
    patch.analiseNoticiasEscandalos = buildSection("available", "Cobertura jornalística em triagem.", [
      makeItem("Cobertura jornalística ainda vazia", "pendente",
        `Nenhuma notícia estruturada foi salva para este perfil até a rodada atual. ${sourceLabel} já integrado nesta leitura.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (!detail.agendaEconomica) {
    patch.agendaEconomica = buildSection("available", "Leitura econômica depende de histórico legislativo.", [
      makeItem("Agenda econômica em triagem", "pendente",
        `Já existe identificação pública consolidada por ${sourceLabel}, mas ainda não há corpus suficiente de proposições, entrevistas ou programas para resumir agendas econômicas com segurança.`,
        srcUrl, sourceLabel, "media"),
    ]);
  }

  if (Object.keys(patch).length === 0) return 0;

  const merged = { ...detail, ...patch };

  await pool.query(
    `
      UPDATE politicians
      SET
        detail_json = $2::jsonb,
        updated_at = now()
      WHERE id = $1
    `,
    [row.id, JSON.stringify(merged)],
  );

  return Object.keys(patch).length;
}

// ============================================================================
// RUNNER DE BACKFILL EM BACKGROUND
// ============================================================================

async function runBackfillAll(options: { batchSize: number; limit: number; startId: number }) {
  const pool = getPgPool();
  const { batchSize, limit, startId } = options;

  backfillState.running = true;
  stopRequested = false;
  backfillState.startedAt = new Date().toISOString();
  backfillState.finishedAt = null;
  backfillState.processed = 0;
  backfillState.saved = 0;
  backfillState.failed = 0;
  backfillState.currentSlug = null;
  backfillState.error = null;

  try {
    // Total estimate
    const countResult = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM politicians WHERE id >= $1`,
      [startId],
    );
    backfillState.totalEstimate = Number(countResult.rows[0]?.total || 0);

    let cursorId = startId > 0 ? startId - 1 : 0;
    let totalProcessed = 0;

    while (!stopRequested) {
      if (limit > 0 && totalProcessed >= limit) break;

      const pageSize = limit > 0 ? Math.min(batchSize, limit - totalProcessed) : batchSize;
      const result = await pool.query<{
        id: number;
        slug: string;
        source: string | null;
        source_house: string | null;
        source_url: string | null;
        external_id: string | null;
        display_name: string | null;
        full_name: string | null;
        office_title: string | null;
        party_acronym: string | null;
        state: string | null;
        email: string | null;
        detail_json: Record<string, unknown> | null;
      }>(
        `
          SELECT
            id, slug, source, source_house, source_url, external_id,
            display_name, full_name, office_title, party_acronym, state, email, detail_json
          FROM politicians
          WHERE id > $1
          ORDER BY id ASC
          LIMIT $2
        `,
        [cursorId, pageSize],
      );

      if (result.rows.length === 0) break;

      for (const row of result.rows) {
        if (stopRequested) break;
        cursorId = row.id;
        backfillState.currentSlug = row.slug;
        totalProcessed++;

        try {
          const fieldsUpdated = await enrichOnePolitician(row);
          if (fieldsUpdated > 0) {
            backfillState.saved++;
          }
        } catch (err) {
          backfillState.failed++;
          console.error(`[backfill-route] erro em ${row.slug}:`, err instanceof Error ? err.message : err);
        }

        backfillState.processed++;
      }

      await sleep(100);
    }

    await bumpCacheNamespaceVersion("politicians");
    console.log("[backfill-route] concluído", {
      processed: backfillState.processed,
      saved: backfillState.saved,
      failed: backfillState.failed,
    });
  } catch (err) {
    backfillState.error = safeErrorMessage(err, "Erro durante a execução do backfill.");
    console.error("[backfill-route] erro fatal:", err);
  } finally {
    backfillState.running = false;
    backfillState.finishedAt = new Date().toISOString();
    backfillState.currentSlug = null;
  }
}

// ============================================================================
// HANDLERS
// ============================================================================

/**
 * GET /api/backfill/status
 */
export const getBackfillStatus: RequestHandler = (_req, res) => {
  res.json({
    success: true,
    state: backfillState,
    progressPercent:
      backfillState.totalEstimate > 0
        ? Math.round((backfillState.processed / backfillState.totalEstimate) * 100)
        : 0,
  });
};

/**
 * POST /api/backfill/run-all
 * Body: { batchSize?: number, limit?: number, startId?: number }
 */
export const postRunBackfillAll: RequestHandler = async (req, res) => {
  if (!usePostgresProvider()) {
    res.status(501).json({ success: false, error: "Disponível apenas com DB_PROVIDER=postgres" });
    return;
  }

  if (backfillState.running) {
    res.json({
      success: false,
      error: "Backfill já em execução",
      state: backfillState,
    });
    return;
  }

  const batchSize = Math.min(Math.max(Number(req.body?.batchSize || 100), 10), 1000);
  const limit = Math.max(Number(req.body?.limit || 0), 0);
  const startId = Math.max(Number(req.body?.startId || 0), 0);

  // Dispara em background
  void runBackfillAll({ batchSize, limit, startId });

  res.json({
    success: true,
    message: "Backfill iniciado em background. Acompanhe via GET /api/backfill/status",
    options: { batchSize, limit, startId },
  });
};

/**
 * POST /api/backfill/run-single/:slug
 */
export const postRunBackfillSingle: RequestHandler = async (req, res) => {
  if (!usePostgresProvider()) {
    res.status(501).json({ success: false, error: "Disponível apenas com DB_PROVIDER=postgres" });
    return;
  }

  const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;

  try {
    const pool = getPgPool();
    const result = await pool.query<{
      id: number;
      slug: string;
      source: string | null;
      source_house: string | null;
      source_url: string | null;
      external_id: string | null;
      display_name: string | null;
      full_name: string | null;
      office_title: string | null;
      party_acronym: string | null;
      state: string | null;
      email: string | null;
      detail_json: Record<string, unknown> | null;
    }>(
      `
        SELECT
          id, slug, source, source_house, source_url, external_id,
          display_name, full_name, office_title, party_acronym, state, email, detail_json
        FROM politicians
        WHERE slug = $1
        LIMIT 1
      `,
      [slug],
    );

    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ success: false, error: `Político "${slug}" não encontrado` });
      return;
    }

    const fieldsUpdated = await enrichOnePolitician(row);
    await bumpCacheNamespaceVersion("politicians");

    res.json({
      success: true,
      slug,
      fieldsUpdated,
      message: `${fieldsUpdated} campos estruturados para "${slug}"`,
    });
  } catch (err) {
    console.error(`[backfill-route] erro em ${slug}:`, err);
    res.status(500).json({
      success: false,
      error: safeErrorMessage(err, "Erro ao processar político."),
    });
  }
};

/**
 * GET /api/backfill/field-coverage
 * Retorna cobertura de campos no banco
 */
export const getBackfillFieldCoverage: RequestHandler = async (_req, res) => {
  if (!usePostgresProvider()) {
    res.status(501).json({ success: false, error: "Disponível apenas com DB_PROVIDER=postgres" });
    return;
  }

  try {
    const pool = getPgPool();

    const totalResult = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM politicians`,
    );
    const total = Number(totalResult.rows[0]?.total || 0);

    // Verifica campos no detail_json
    const detailFields = [
      "historicoProcessosEInvestigacoes",
      "processos",
      "contratosPublicos",
      "licitacoes",
      "doacoesRecebidas",
      "familiaresLigados",
      "empresasLigadas",
      "usoDeVerbaPublica",
      "movimentacoesSuspeitas",
      "votacoesEComportamento",
      "privilegiosERegalias",
      "deteccaoProxyEmpresaFachada",
      "presencaPlenario",
      "patrimonioDeclarado",
      "analiseNoticiasEscandalos",
      "ultimasNoticias",
      "dataNascimento",
      "naturalidade",
      "genero",
      "historicoDeTrabalho",
      "agendaEconomica",
      "sumarioIA",
    ];

    const coverage: Array<{
      field: string;
      filled: number;
      total: number;
      percentage: number;
    }> = [];

    for (const field of detailFields) {
      try {
        const r = await pool.query<{ filled: string }>(
          `
            SELECT COUNT(*)::text AS filled
            FROM politicians
            WHERE detail_json ? $1
              AND detail_json ->> $1 IS NOT NULL
              AND detail_json ->> $1 != ''
          `,
          [field],
        );
        const filled = Number(r.rows[0]?.filled || 0);
        coverage.push({
          field,
          filled,
          total,
          percentage: total > 0 ? Math.round((filled / total) * 100) : 0,
        });
      } catch {
        coverage.push({ field, filled: 0, total, percentage: 0 });
      }
    }

    // Campos diretos na tabela
    const directFields = ["email", "photo_url", "resumo", "full_name", "party_acronym"];
    for (const field of directFields) {
      try {
        const r = await pool.query<{ filled: string }>(
          `
            SELECT COUNT(*)::text AS filled
            FROM politicians
            WHERE ${field} IS NOT NULL AND ${field}::text != ''
          `,
        );
        const filled = Number(r.rows[0]?.filled || 0);
        coverage.push({
          field: `[direto] ${field}`,
          filled,
          total,
          percentage: total > 0 ? Math.round((filled / total) * 100) : 0,
        });
      } catch {
        // campo pode não existir
      }
    }

    coverage.sort((a, b) => b.percentage - a.percentage);

    const avgCoverage =
      coverage.length > 0
        ? Math.round(coverage.reduce((sum, c) => sum + c.percentage, 0) / coverage.length)
        : 0;

    res.json({
      success: true,
      total,
      avgCoverage,
      fields: coverage,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: safeErrorMessage(err, "Erro ao calcular cobertura."),
    });
  }
};

/**
 * POST /api/backfill/stop
 */
export const postStopBackfill: RequestHandler = (_req, res) => {
  if (!backfillState.running) {
    res.json({ success: false, message: "Nenhum backfill em execução" });
    return;
  }
  stopRequested = true;
  res.json({ success: true, message: "Sinal de parada enviado; o processo encerrará ao concluir o item atual." });
};
