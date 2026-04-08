import { GoogleGenerativeAI } from "@google/generative-ai";
import { getPgPool } from "../postgres/client";
import {
  buildConnectionsPrompt,
  buildFallbackConnectionsReport,
  buildFallbackPoliticianSummary,
  buildPoliticianSummaryPrompt,
  estimateCostUsd,
  estimateTokenCount,
  extractJsonObject,
  type NarrativeEvent,
  type PoliticianNarrativeContext,
  validateConnectionsReport,
  validateNarrativeSummary,
} from "./narrative-summary";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY || "");

export class AISummarizer {
  private readonly modelName = process.env.AI_SUMMARY_MODEL || "gemini-1.5-flash";

  private hasApiKey(): boolean {
    return Boolean((process.env.GOOGLE_GEMINI_API_KEY || "").trim());
  }

  private async persistDetailJsonPatch(slug: string, patch: Record<string, unknown>) {
    const pool = getPgPool();
    await pool.query(
      `
        UPDATE politicians
        SET detail_json = jsonb_strip_nulls(COALESCE(detail_json, '{}'::jsonb) || $1::jsonb),
            updated_at = NOW()
        WHERE slug = $2
      `,
      [JSON.stringify(patch), slug],
    );
  }

  /**
   * Gera um resumo humano e imparcial para um político baseado em seus dados reais.
   */
  async summarizePolitician(slug: string): Promise<string | null> {
    const pool = getPgPool();
    const startedAt = Date.now();

    // 1. Coletar todos os dados brutos que alimentam a IA
    const politicianResult = await pool.query(`
      SELECT full_name, office_title, party_sigla, state_sigla, biography, 
             (SELECT COUNT(*) FROM politician_legal_events WHERE politician_id = p.id AND event_type = 'PROCESSO') as processos_count,
             (SELECT COUNT(*) FROM politician_legal_events WHERE politician_id = p.id AND event_type = 'CONTRATO') as contratos_count
      FROM politicians p 
      WHERE slug = $1
    `, [slug]);

    const p = politicianResult.rows[0];
    if (!p) return null;

    // 2. Coletar detalhes dos eventos legais para contexto
    const eventsResult = await pool.query(`
      SELECT event_type, summary, court_name, status 
      FROM politician_legal_events 
      WHERE politician_id = (SELECT id FROM politicians WHERE slug = $1)
      LIMIT 10
    `, [slug]);

    const events: NarrativeEvent[] = eventsResult.rows.map((e) => ({
      eventType: String(e.event_type || "OUTROS"),
      summary: String(e.summary || ""),
      courtName: e.court_name || null,
      status: e.status || null,
    }));

    const context: PoliticianNarrativeContext = {
      fullName: p.full_name,
      officeTitle: p.office_title,
      partySigla: p.party_sigla,
      stateSigla: p.state_sigla,
      biography: p.biography || null,
      processCount: Number(p.processos_count || 0),
      contractCount: Number(p.contratos_count || 0),
      events,
    };

    const prompt = buildPoliticianSummaryPrompt(context);
    const fallbackSummary = buildFallbackPoliticianSummary(context);

    let outputText = fallbackSummary;
    let provider = "fallback";
    let validation = validateNarrativeSummary(outputText, context);
    let generationError: string | null = null;

    try {
      if (this.hasApiKey()) {
        const model = genAI.getGenerativeModel({ model: this.modelName });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const rawText = response.text() || "";
        const payload = extractJsonObject(rawText);
        const candidate = typeof payload?.summary === "string" ? payload.summary : rawText;
        const candidateValidation = validateNarrativeSummary(candidate, context);

        if (candidateValidation.isValid) {
          outputText = candidateValidation.normalizedText;
          validation = candidateValidation;
          provider = this.modelName;
        } else {
          generationError = `Resumo IA invalido: ${candidateValidation.reasons.join(" | ")}`;
        }
      } else {
        generationError = "GOOGLE_GEMINI_API_KEY ausente.";
      }
    } catch (error) {
      generationError = error instanceof Error ? error.message : String(error);
    }

    const endedAt = Date.now();
    const inputTokensEstimate = estimateTokenCount(prompt);
    const outputTokensEstimate = estimateTokenCount(outputText);
    const costUsdEstimate = estimateCostUsd(inputTokensEstimate, outputTokensEstimate);

    await this.persistDetailJsonPatch(slug, {
      ai_summary: outputText,
      ai_summary_meta: {
        provider,
        model: provider === "fallback" ? null : this.modelName,
        promptVersion: "v2-json-validation",
        generatedAt: new Date(endedAt).toISOString(),
        latencyMs: endedAt - startedAt,
        inputTokensEstimate,
        outputTokensEstimate,
        costUsdEstimate,
        qualityScore: validation.qualityScore,
        validation: {
          isValid: validation.isValid,
          reasons: validation.reasons,
          checks: validation.checks,
        },
        fallbackUsed: provider === "fallback",
        error: generationError,
      },
    });

    if (generationError) {
      console.warn("[ai-summarizer] summarizePolitician fallback aplicado:", generationError);
    }

    return outputText;
  }

  /**
   * Analisa e resume as conexões entre um político, empresas e escândalos.
   */
  async summarizeConnections(slug: string): Promise<string | null> {
    const pool = getPgPool();
    const startedAt = Date.now();
    
    // Buscar político e seus eventos de risco (DataJud/PNCP)
    const dataResult = await pool.query(`
      SELECT p.full_name, p.party_sigla,
             (SELECT jsonb_agg(le.*) FROM politician_legal_events le WHERE le.politician_id = p.id) as events
      FROM politicians p 
      WHERE slug = $1
    `, [slug]);

    const p = dataResult.rows[0];
    if (!p) return null;

    const events = (p.events || []) as Array<Record<string, unknown>>;
    const normalizedEvents: NarrativeEvent[] = events.map((event) => ({
      eventType: String(event.event_type || "OUTROS"),
      summary: String(event.summary || ""),
      courtName: (event.court_name as string | null) || null,
      status: (event.status as string | null) || null,
    }));

    const prompt = buildConnectionsPrompt(p.full_name, p.party_sigla, normalizedEvents);
    let outputText = buildFallbackConnectionsReport(p.full_name, normalizedEvents);
    let provider = "fallback";
    let validation = validateConnectionsReport(outputText);
    let generationError: string | null = null;

    try {
      if (this.hasApiKey()) {
        const model = genAI.getGenerativeModel({ model: this.modelName });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const rawText = response.text() || "";
        const payload = extractJsonObject(rawText);
        const candidate = typeof payload?.report === "string" ? payload.report : rawText;
        const candidateValidation = validateConnectionsReport(candidate);

        if (candidateValidation.isValid) {
          outputText = candidateValidation.normalizedText;
          validation = candidateValidation;
          provider = this.modelName;
        } else {
          generationError = `Relatorio IA invalido: ${candidateValidation.reasons.join(" | ")}`;
        }
      } else {
        generationError = "GOOGLE_GEMINI_API_KEY ausente.";
      }
    } catch (error) {
      generationError = error instanceof Error ? error.message : String(error);
    }

    const endedAt = Date.now();
    const inputTokensEstimate = estimateTokenCount(prompt);
    const outputTokensEstimate = estimateTokenCount(outputText);
    const costUsdEstimate = estimateCostUsd(inputTokensEstimate, outputTokensEstimate);

    await this.persistDetailJsonPatch(slug, {
      ai_connections_report: outputText,
      ai_connections_report_meta: {
        provider,
        model: provider === "fallback" ? null : this.modelName,
        promptVersion: "v2-json-validation",
        generatedAt: new Date(endedAt).toISOString(),
        latencyMs: endedAt - startedAt,
        inputTokensEstimate,
        outputTokensEstimate,
        costUsdEstimate,
        validation: {
          isValid: validation.isValid,
          reasons: validation.reasons,
        },
        fallbackUsed: provider === "fallback",
        error: generationError,
      },
    });

    if (generationError) {
      console.warn("[ai-summarizer] summarizeConnections fallback aplicado:", generationError);
    }

    return outputText;
  }
}

export const aiSummarizer = new AISummarizer();
