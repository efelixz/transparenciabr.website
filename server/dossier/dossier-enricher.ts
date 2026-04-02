/**
 * Enriquecedor Agressivo Principal
 * Orquestra todas as estratégias de coleta, validação e persistência
 */

import { createHash } from "crypto";
import { openDb } from "../db";
import {
  FieldResolutionAttempt,
  FieldResolver,
  ConsolidatedField,
} from "./dossier-field-resolver";
import {
  OfficialBrazilianSources,
  StructuredDataSources,
  WebSearchSources,
  SourceAttempt,
} from "./dossier-sources";
import {
  FieldValidator,
  IntegrityScoreCalculator,
  FieldValidation,
  RecordIntegrityScore,
} from "./dossier-validation";

// ============================================================================
// TIPOS
// ============================================================================

export interface EnrichmentLog {
  politicianSlug: string;
  field: string;
  originalValue: string | null;
  newValue: string | null;
  confidence: number;
  method: string;
  sourceAttempts: SourceAttempt[];
  fieldAttempts: FieldResolutionAttempt[];
  validation: FieldValidation;
  timestamp: string;
  success: boolean;
}

export interface EnrichmentResult {
  slug: string;
  fieldsEnriched: number;
  fieldsTotal: number;
  completionBefore: number;
  completionAfter: number;
  logs: EnrichmentLog[];
  integrityScoreBefore: RecordIntegrityScore;
  integrityScoreAfter: RecordIntegrityScore;
  duration: number; // ms
  timestamp: string;
}

export interface EnrichmentStats {
  totalPoliticians: number;
  enrichedCount: number;
  failedCount: number;
  averageCompletionGain: number;
  averageIntegrityGain: number;
  totalFieldsEnriched: number;
  topImprovedFields: Array<{
    field: string;
    timesEnriched: number;
  }>;
  timestamp: string;
}

// ============================================================================
// CAMPOS OBRIGATÓRIOS PARA ENRIQUECIMENTO
// ============================================================================

const REQUIRED_FIELDS = [
  // Identificação
  "full_name",
  "email",
  "website",

  // Dados pessoais
  "data_nascimento", // birth date
  "naturalidade_municipio", // birthplace municipality
  "naturalidade_estado", // birthplace state
  "sexo_genero", // gender
  "estado_civil", // marital status

  // Dados públicos
  "id_wikidata",
  "id_camara",
  "id_senado",
] as const;

// ============================================================================
// ENRIQUECEDOR PRINCIPAL
// ============================================================================

export class PoliticianDossierEnricher {
  private db = openDb();
  private fieldResolver = new FieldResolver();

  /**
   * Enriquece um político individual
   */
  async enrichPolitician(slug: string): Promise<EnrichmentResult> {
    const startTime = Date.now();

    // 1. Busca dados atuais
    const politician = this.db
      .prepare("SELECT * FROM politicians WHERE slug = ?")
      .get(slug) as any;

    if (!politician) {
      throw new Error(`Político não encontrado: ${slug}`);
    }

    // Calcula completude antes
    const integrityBefore = IntegrityScoreCalculator.calculateScore(politician);
    const completionBefore = integrityBefore.completionPercentage;

    const enrichmentLogs: EnrichmentLog[] = [];
    const enrichedData = { ...politician };

    // 2. Enquanto houver campos vazios, tenta enriquecer
    for (const field of REQUIRED_FIELDS) {
      if (!enrichedData[field] || enrichedData[field] === "") {
        const log = await this.enrichField(slug, field, politician);
        enrichmentLogs.push(log);

        if (log.success) {
          enrichedData[field] = log.newValue;
        }
      }
    }

    // 3. Tenta campos adicionais baseado em padrões
    const additionalFields = [
      "instagram_url",
      "facebook_url",
      "x_twitter_url",
      "youtube_url",
      "tiktok_url",
      "biography",
    ];

    for (const field of additionalFields) {
      if (!enrichedData[field] || enrichedData[field] === "") {
        const log = await this.enrichField(slug, field, politician);
        if (log.success) {
          enrichmentLogs.push(log);
          enrichedData[field] = log.newValue;
        }
      }
    }

    // 4. Persiste os dados enriquecidos
    const updatedCount = this.persistEnrichment(slug, enrichedData, enrichmentLogs);

    // 5. Calcula completude após
    const integrityAfter = IntegrityScoreCalculator.calculateScore(enrichedData);
    const completionAfter = integrityAfter.completionPercentage;

    const duration = Date.now() - startTime;

    return {
      slug,
      fieldsEnriched: enrichmentLogs.filter((l) => l.success).length,
      fieldsTotal: enrichmentLogs.length,
      completionBefore,
      completionAfter,
      logs: enrichmentLogs,
      integrityScoreBefore: integrityBefore,
      integrityScoreAfter: integrityAfter,
      duration,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Enriquece um campo específico com múltiplas estratégias
   */
  private async enrichField(
    slug: string,
    field: string,
    politician: any
  ): Promise<EnrichmentLog> {
    const currentValue = politician[field] || null;

    const log: EnrichmentLog = {
      politicianSlug: slug,
      field,
      originalValue: currentValue,
      newValue: null,
      confidence: 0,
      method: "unknown",
      sourceAttempts: [],
      fieldAttempts: [],
      validation: FieldValidator.validate(field, currentValue),
      timestamp: new Date().toISOString(),
      success: false,
    };

    try {
      // Fase 1: Resolve o campo através de múltiplas estratégias
      const consolidated = await this.fieldResolver.resolveField(
        field,
        currentValue,
        politician
      );

      if (consolidated?.value) {
        log.newValue = consolidated.value;
        log.confidence = consolidated.confidence;
        log.method = consolidated.method;
        log.fieldAttempts = consolidated.attempts;
      }

      // Fase 2: Se não encontrou localmente, tenta fontes externas
      if (!log.newValue || log.confidence < 0.7) {
        log.sourceAttempts = await this.searchExternalSources(
          field,
          politician
        );

        // Pega melhor resultado
        const best = log.sourceAttempts
          .filter((a) => a.found && a.value)
          .sort((a, b) => b.confidence - a.confidence)[0];

        if (best && best.confidence > (log.confidence || 0)) {
          log.newValue = best.value;
          log.confidence = best.confidence;
          log.method = best.method;
        }
      }

      // Fase 3: Valida o novo valor
      if (log.newValue) {
        log.validation = FieldValidator.validate(field, log.newValue, politician);
        log.success = log.validation.isValid || log.confidence > 0.65;
      }

      // Log no banco de tentativas
      this.logFieldAttempt(slug, field, log);
    } catch (error) {
      console.error(`Erro ao enriquecer ${slug}.${field}:`, error);
      log.validation.rules.push({
        isValid: false,
        confidence: 0,
        error: error instanceof Error ? error.message : "Unknown error",
      } as any);
    }

    return log;
  }

  /**
   * Busca em fontes externas
   */
  private async searchExternalSources(
    field: string,
    politician: any
  ): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    const displayName = politician.display_name || politician.full_name || "";
    const cpf = politician.cpf || null;

    try {
      // Busca em Câmara
      if (field.includes("email") || field.includes("website")) {
        const camaraAttempts = await OfficialBrazilianSources.searchCamara(
          displayName
        );
        attempts.push(
          ...camaraAttempts.filter((a) => a.field === field || field.includes(a.field))
        );
      }

      // Busca no Senado
      if (field.includes("email") || field.includes("genero")) {
        const senadoAttempts = await OfficialBrazilianSources.searchSenado(
          displayName
        );
        attempts.push(
          ...senadoAttempts.filter((a) => a.field === field || field.includes(a.field))
        );
      }

      // Busca no TSE
      if (field.includes("nascimento") || field.includes("ocupacao")) {
        const tseAttempts = await OfficialBrazilianSources.searchTSE(
          cpf,
          displayName
        );
        attempts.push(
          ...tseAttempts.filter((a) => a.field === field || field.includes(a.field))
        );
      }

      // Busca em Wikidata
      if (
        field.includes("nascimento") ||
        field.includes("naturalidade") ||
        field.includes("id_wikidata")
      ) {
        const wikidataAttempts = await StructuredDataSources.searchWikidata(
          displayName
        );
        attempts.push(
          ...wikidataAttempts.filter((a) => a.field === field || field.includes(a.field))
        );
      }

      // Busca em Wikipedia
      if (field.includes("nascimento") || field.includes("naturalidade")) {
        const wikipediaAttempts = await StructuredDataSources.searchWikipedia(
          displayName
        );
        attempts.push(
          ...wikipediaAttempts.filter((a) => a.field === field || field.includes(a.field))
        );
      }

      // Busca em redes sociais
      if (field.includes("facebook") || field.includes("instagram") || field.includes("twitter") || field.includes("youtube")) {
        const socialAttempts = await WebSearchSources.searchSocialMediaDomains(
          displayName
        );
        attempts.push(...socialAttempts.filter((a) => a.field === field));
      }
    } catch (error) {
      console.error(`Erro na busca externa para ${field}:`, error);
    }

    return attempts;
  }

  /**
   * Persiste enriquecimento no banco
   */
  private persistEnrichment(
    slug: string,
    data: any,
    logs: EnrichmentLog[]
  ): number {
    let updated = 0;

    // Atualiza registro principal
    const fields = Object.keys(data);
    const placeholders = fields.map(() => "?").join(",");
    const setClauses = fields.map((f) => `${f} = ?`).join(",");

    const stmt = this.db.prepare(
      `UPDATE politicians SET ${setClauses}, updated_at = CURRENT_TIMESTAMP WHERE slug = ?`
    );

    const values = fields.map((f) => data[f]);
    values.push(slug);

    stmt.run(...values);
    updated += 1;

    // Log cada campo tentado
    for (const log of logs) {
      try {
        this.db.prepare(`
          INSERT INTO politician_field_attempts (
            politician_slug, field_key, query_text, source_name,
            source_url, method, result_status, detail, confidence, collected_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          slug,
          log.field,
          log.field,
          log.method || "unknown",
          log.sourceAttempts[0]?.sourceUrl || null,
          log.method || "unknown",
          log.success ? "preenchido" : "vazio",
          log.newValue || log.validation.rules[0]?.error || "",
          log.confidence || 0,
          log.timestamp
        );
      } catch (error) {
        console.error(`Erro ao logar tentativa: ${log.field}`, error);
      }
    }

    return updated;
  }

  /**
   * Log de específico de campo
   */
  private logFieldAttempt(slug: string, field: string, log: EnrichmentLog): void {
    try {
      const stmt = this.db.prepare(`
        INSERT INTO politician_field_values (
          politician_slug, field_key, field_label, field_value_json,
          source_name, source_url, source_type, verification_status,
          collected_at, updated_at, value_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const valueHash = createHash("sha256")
        .update(log.newValue || "")
        .digest("hex");

      stmt.run(
        slug,
        field,
        field.replace(/_/g, " "),
        JSON.stringify(log),
        log.method,
        log.sourceAttempts[0]?.sourceUrl || null,
        "automated",
        log.success ? "confirmado" : "nao_verificado",
        log.timestamp,
        new Date().toISOString(),
        valueHash
      );
    } catch (error) {
      // Ignore if table doesn't exist
    }
  }

  /**
   * Enriquece lote de políticos
   */
  async enrichBatch(slugs: string[], concurrent = 3): Promise<EnrichmentResult[]> {
    const results: EnrichmentResult[] = [];

    for (let i = 0; i < slugs.length; i += concurrent) {
      const batch = slugs.slice(i, i + concurrent);
      const batchResults = await Promise.allSettled(
        batch.map((slug) => this.enrichPolitician(slug))
      );

      for (const result of batchResults) {
        if (result.status === "fulfilled") {
          results.push(result.value);
        } else {
          console.error("Erro ao enriquecer político:", result.reason);
        }
      }
    }

    return results;
  }

  /**
   * Enriquece todos os políticos
   */
  async enrichAll(): Promise<EnrichmentStats> {
    const allPoliticians = this.db
      .prepare("SELECT slug FROM politicians")
      .all() as Array<{ slug: string }>;

    const results = await this.enrichBatch(
      allPoliticians.map((p) => p.slug),
      3
    );

    const enrichedCount = results.filter(
      (r) => r.completionAfter > r.completionBefore
    ).length;
    const failedCount = results.length - enrichedCount;

    const totalFieldsEnriched = results.reduce((sum, r) => sum + r.fieldsEnriched, 0);
    const averageCompletionGain =
      results.reduce((sum, r) => sum + (r.completionAfter - r.completionBefore), 0) /
      results.length;
    const averageIntegrityGain =
      results.reduce(
        (sum, r) => sum + (r.integrityScoreAfter.overallScore - r.integrityScoreBefore.overallScore),
        0
      ) / results.length;

    // Top improved fields
    const fieldCounts = new Map<string, number>();
    for (const result of results) {
      for (const log of result.logs) {
        if (log.success) {
          fieldCounts.set(log.field, (fieldCounts.get(log.field) || 0) + 1);
        }
      }
    }

    const topImprovedFields = Array.from(fieldCounts.entries())
      .map(([field, count]) => ({ field, timesEnriched: count }))
      .sort((a, b) => b.timesEnriched - a.timesEnriched)
      .slice(0, 10);

    return {
      totalPoliticians: allPoliticians.length,
      enrichedCount,
      failedCount,
      averageCompletionGain,
      averageIntegrityGain,
      totalFieldsEnriched,
      topImprovedFields,
      timestamp: new Date().toISOString(),
    };
  }
}

// Exporta instância global
export const enricher = new PoliticianDossierEnricher();
