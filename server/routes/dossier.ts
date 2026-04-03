/**
 * Rotas de API para Enriquecimento de Dossiês de Políticos
 */

import { RequestHandler } from "express";
import { PoliticianDossierEnricher } from "../dossier/dossier-enricher";
import { getPgPool } from "../postgres/client";

const enricher = new PoliticianDossierEnricher();

function usePostgresProvider() {
  return (process.env.DB_PROVIDER || "sqlite") === "postgres";
}

function usePostgresOnlyMode() {
  return usePostgresProvider() && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

/**
 * POST /api/dossier/enrich/:slug
 * Enriquece um político específico
 */
export const enrichSinglePolitician: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;

    const result = await enricher.enrichPolitician(slug);

    res.json({
      success: true,
      data: result,
      message: `Enriquecimento concluído para ${slug}`,
    });
  } catch (error) {
    console.error("Erro ao enriquecer político:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao enriquecer político",
    });
  }
};

/**
 * POST /api/dossier/enrich-batch
 * Enriquece múltiplos políticos
 */
export const enrichBatchPoliticians: RequestHandler = async (req, res) => {
  try {
    const { slugs, concurrent } = req.body as {
      slugs: string[];
      concurrent?: number;
    };

    if (!Array.isArray(slugs) || slugs.length === 0) {
      res.status(400).json({
        success: false,
        error: "slugs deve ser um array não vazio",
      });
      return;
    }

    const results = await enricher.enrichBatch(slugs, concurrent || 3);

    const stats = {
      totalProcessed: results.length,
      enrichedCount: results.filter((r) => r.fieldsEnriched > 0).length,
      totalFieldsEnriched: results.reduce((sum, r) => sum + r.fieldsEnriched, 0),
      averageCompletionGain:
        results.reduce((sum, r) => sum + (r.completionAfter - r.completionBefore), 0) /
        results.length,
      averageIntegrityGain:
        results.reduce(
          (sum, r) =>
            sum +
            (r.integrityScoreAfter.overallScore -
              r.integrityScoreBefore.overallScore),
          0
        ) / results.length,
      totalDuration: results.reduce((sum, r) => sum + r.duration, 0),
    };

    res.json({
      success: true,
      stats,
      results: results.map((r) => ({
        slug: r.slug,
        fieldsEnriched: r.fieldsEnriched,
        completionBefore: r.completionBefore,
        completionAfter: r.completionAfter,
        integrityGain:
          r.integrityScoreAfter.overallScore - r.integrityScoreBefore.overallScore,
        duration: r.duration,
      })),
    });
  } catch (error) {
    console.error("Erro ao enriquecer lote:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao enriquecer lote",
    });
  }
};

/**
 * POST /api/dossier/enrich-all
 * Enriquece todos os políticos
 */
export const enrichAllPoliticians: RequestHandler = async (req, res) => {
  try {
    // Retorna imediatamente e processa em background
    res.json({
      success: true,
      message: "Enriquecimento em andamento. Verifique /api/dossier/enrich-status",
    });

    // Processa em segundo plano
    enricher.enrichAll().then((stats) => {
      console.log("Enriquecimento completo:", stats);
      // Aqui você poderia enviar uma notificação ou realizar ações adicionais
    });
  } catch (error) {
    console.error("Erro ao iniciar enriquecimento geral:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido",
    });
  }
};

/**
 * GET /api/dossier/field-status
 * Mostra status de preenchimento dos campos
 */
export const getFieldFillingStatus: RequestHandler = async (req, res) => {
  try {
    if (!usePostgresProvider()) {
      res.status(501).json({
        success: false,
        error: "Endpoint disponível apenas em DB_PROVIDER=postgres.",
      });
      return;
    }

    const fields = [
      "full_name",
      "email",
      "website",
      "data_nascimento",
      "naturalidade_municipio",
      "naturalidade_estado",
      "sexo_genero",
      "estado_civil",
      "id_wikidata",
      "id_camara",
      "id_senado",
      "instagram_url",
      "facebook_url",
      "x_twitter_url",
      "youtube_url",
      "tiktok_url",
    ];

    const status = [];

    const pool = getPgPool();

    for (const field of fields) {
      try {
        const result = (
          await pool.query<{
            total: string;
            filled: string;
          }>(
            `
              SELECT
                COUNT(*)::text as total,
                SUM(CASE WHEN ${field} IS NOT NULL AND ${field}::text <> '' THEN 1 ELSE 0 END)::text as filled
              FROM politicians
            `,
          )
        ).rows[0];

        const total = Number(result?.total || 0);
        const filled = Number(result?.filled || 0);
        const percentage = total > 0 ? ((filled / total) * 100).toFixed(2) : "0.00";

        status.push({
          field,
          total,
          filled,
          percentage: parseFloat(percentage),
        });
      } catch (error) {
        // Campo não existe
        status.push({
          field,
          total: 0,
          filled: 0,
          percentage: 0,
          error: "Campo não existe",
        });
      }
    }

    res.json({
      success: true,
      data: status,
      summary: {
        totalFields: status.length,
        completedFields: status.filter((f) => f.percentage === 100).length,
        averageCompletion: (
          status.reduce((sum, f) => sum + f.percentage, 0) / status.length
        ).toFixed(2),
      },
    });
  } catch (error) {
    console.error("Erro ao obter status de campos:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido",
    });
  }
};

/**
 * GET /api/dossier/attempts/:slug
 * Mostra tentativas de preenchimento para um político
 */
export const getEnrichmentAttempts: RequestHandler = async (req, res) => {
  try {
    if (!usePostgresProvider()) {
      res.status(501).json({
        success: false,
        error: "Endpoint disponível apenas em DB_PROVIDER=postgres.",
      });
      return;
    }

    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;

    const pool = getPgPool();
    const result = await pool.query(
      `
        SELECT
          p.slug as politician_slug,
          pfa.field_key,
          null::text as query_text,
          pfa.source_name,
          pfa.source_url,
          null::text as method,
          pfa.attempt_status as result_status,
          pfa.error_message as detail,
          0::double precision as confidence,
          pfa.attempted_at as collected_at
        FROM politician_field_attempts pfa
        JOIN politicians p ON p.id = pfa.politician_id
        WHERE p.slug = $1
        ORDER BY pfa.attempted_at DESC
      `,
      [slug],
    );
    const attempts = result.rows as any[];

    res.json({
      success: true,
      slug,
      attempts,
      summary: {
        totalAttempts: attempts.length,
        successCount: (attempts as any[]).filter((a) => a.result_status === "preenchido")
          .length,
        errorCount: (attempts as any[]).filter((a) => a.result_status === "erro").length,
        averageConfidence:
          (attempts as any[]).reduce((sum, a) => sum + a.confidence, 0) /
          (attempts.length || 1),
      },
    });
  } catch (error) {
    console.error("Erro ao obter tentativas:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido",
    });
  }
};
