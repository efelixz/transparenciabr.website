/**
 * Resolvedor de campos com múltiplas estratégias
 * Cascata progressiva de busca: banco local -> aliases -> fuzzy -> oficiais -> web -> scraping -> semântica
 */

import { escapeLikePattern } from "../security/sqlLike";
import axios from "axios";
import { createHash } from "crypto";
import { getPgPool } from "../postgres/client";
import { SourceAttempt } from "./dossier-sources";

// ============================================================================
// UTILITÁRIOS
// ============================================================================

/**
 * Calcula distância de Levenshtein entre duas strings
 */
function levenshteinDistance(a: string, b: string): number {
  const aLower = a.toLowerCase();
  const bLower = b.toLowerCase();
  const aLen = aLower.length;
  const bLen = bLower.length;

  const matrix: number[][] = Array(aLen + 1)
    .fill(null)
    .map(() => Array(bLen + 1).fill(0));

  for (let i = 0; i <= aLen; i++) matrix[i][0] = i;
  for (let j = 0; j <= bLen; j++) matrix[0][j] = j;

  for (let i = 1; i <= aLen; i++) {
    for (let j = 1; j <= bLen; j++) {
      const cost = aLower[i - 1] === bLower[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[aLen][bLen];
}

const ALLOWED_POLITICIAN_COLUMNS = new Set([
  "full_name",
  "display_name",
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
  "biography",
  "party",
  "state",
  "office",
  "photo_url",
]);

export function isAllowedPoliticianColumn(field: string): boolean {
  return ALLOWED_POLITICIAN_COLUMNS.has(field);
}

function usePostgresProvider() {
  return (process.env.DB_PROVIDER || "postgres") === "postgres";
}

function usePostgresOnlyMode() {
  return usePostgresProvider() && (process.env.ALLOW_SQLITE_FALLBACK || "false") !== "true";
}

// ============================================================================
// TIPOS
// ============================================================================

export interface FieldResolutionStrategy {
  method: string;
  priority: number;
  execute: (
    field: string,
    currentValue: string | null,
    politicianData: any
  ) => Promise<FieldResolutionAttempt>;
}

export interface FieldResolutionAttempt {
  field: string;
  method: string;
  found: boolean;
  value: string | null;
  confidence: number;
  source: string;
  sourceUrl: string | null;
  attempts: number;
  error?: string;
  timestamp: string;
}

// ============================================================================
// ESTRATÉGIA 1: BANCO LOCAL
// ============================================================================

export const LocalDatabaseStrategy: FieldResolutionStrategy = {
  method: "banco_local",
  priority: 1,

  async execute(field, current, politicianData) {
    const attempt: FieldResolutionAttempt = {
      field,
      method: "banco_local",
      found: !!current,
      value: current || null,
      confidence: current ? 0.99 : 0,
      source: "sqlite_local",
      sourceUrl: null,
      attempts: 1,
      timestamp: new Date().toISOString(),
    };

    return attempt;
  },
};

// ============================================================================
// ESTRATÉGIA 2: ALIASES E VARIAÇÕES DE NOME
// ============================================================================

export const AliasStrategy: FieldResolutionStrategy = {
  method: "alias",
  priority: 2,

  async execute(field, current, politicianData) {
    const attempt: FieldResolutionAttempt = {
      field,
      method: "alias",
      found: false,
      value: null,
      confidence: 0,
      source: "alias_generation",
      sourceUrl: null,
      attempts: 0,
      timestamp: new Date().toISOString(),
    };

    if (current) return attempt; // Se já tem valor, pula

    const displayName = politicianData.display_name || "";

    if (usePostgresProvider()) {
      try {
        const pool = getPgPool();

        for (const variation of [
          displayName,
          displayName.split(" ")[0],
          displayName.toUpperCase(),
          displayName.toLowerCase(),
          displayName.replace(/[àáâãä]/gi, "a").replace(/[èéêë]/gi, "e"),
        ]) {
          attempt.attempts++;

          if (!isAllowedPoliticianColumn(field)) {
            return attempt;
          }

          try {
            const result = await pool.query<Record<string, unknown>>(
              `
                SELECT DISTINCT ${field} as value
                FROM politicians
                WHERE display_name ILIKE $1 ESCAPE '\\'
                  AND ${field} IS NOT NULL
                LIMIT 1
              `,
              [`%${escapeLikePattern(variation)}%`],
            );

            const value = result.rows[0]?.value;
            if (value !== undefined && value !== null && `${value}` !== "") {
              attempt.found = true;
              attempt.value = `${value}`;
              attempt.confidence = 0.65;
              return attempt;
            }
          } catch (_error) {
            // Coluna pode não existir ou falhar no PostgreSQL; segue tentando.
          }
        }
      } catch (error) {
        attempt.error = error instanceof Error ? error.message : "Unknown error";
        if (usePostgresOnlyMode()) {
          return attempt;
        }
      }
    }

    return attempt;
  },
};

// ============================================================================
// ESTRATÉGIA 3: BUSCA APROXIMADA (FUZZY MATCH)
// ============================================================================

export const FuzzyMatchStrategy: FieldResolutionStrategy = {
  method: "fuzzy",
  priority: 3,

  async execute(field, current, politicianData) {
    const attempt: FieldResolutionAttempt = {
      field,
      method: "fuzzy",
      found: false,
      value: null,
      confidence: 0,
      source: "fuzzy_matching",
      sourceUrl: null,
      attempts: 0,
      timestamp: new Date().toISOString(),
    };

    if (current || !isAllowedPoliticianColumn(field)) return attempt;

    const displayName = politicianData.display_name || "";

    try {
      // Busca registros com nomes similares
      const candidates = (
        await getPgPool().query(
          `
            SELECT DISTINCT slug, display_name, ${field} as field_value
            FROM politicians
            WHERE ${field} IS NOT NULL
            LIMIT 100
          `,
        )
      ).rows.map((row) => ({
        slug: row.slug,
        display_name: row.display_name,
        fieldValue: row.field_value,
      }));

      let bestMatch: { slug: any; display_name: any; fieldValue: any; [key: string]: any } | null = null;
      let bestDistance = 3; // Máximo de edições

      for (const candidate of candidates) {
        attempt.attempts++;

        const candidateFieldValue = candidate.fieldValue;
        const distance = levenshteinDistance(displayName, candidate.display_name);

        if (distance < bestDistance && candidateFieldValue) {
          bestDistance = distance;
          bestMatch = candidate;
        }
      }

      if (bestMatch) {
        attempt.found = true;
        attempt.value = bestMatch.fieldValue ?? bestMatch[field];
        // Confiança inversamente proporcional a distância
        attempt.confidence = Math.max(
          0.4,
          1 - bestDistance / displayName.length
        );
      }
    } catch (error) {
      attempt.error = error instanceof Error ? error.message : "Unknown error";
    }

    return attempt;
  },
};

// ============================================================================
// ESTRATÉGIA 4: EXTRAÇÃO SEMÂNTICA (REGEX + PADRÕES)
// ============================================================================

export const SemanticExtractionStrategy: FieldResolutionStrategy = {
  method: "extracao_semantica",
  priority: 9,

  async execute(field, current, politicianData) {
    const attempt: FieldResolutionAttempt = {
      field,
      method: "extracao_semantica",
      found: false,
      value: null,
      confidence: 0,
      source: "semantic_extraction",
      sourceUrl: null,
      attempts: 1,
      timestamp: new Date().toISOString(),
    };

    if (current) return attempt;

    // Padrões de extração por campo
    const patterns: Record<string, RegExp[]> = {
      email: [
        /[\w\.-]+@[\w\.-]+\.\w+/gi,
        /email[:\s]*[\w\.-]+@[\w\.-]+\.\w+/gi,
      ],
      telefone: [/\(\d{2}\)\s?\d{4,5}-\d{4}/g, /\+55\s?\d{1,2}\s?\d{4,5}-\d{4}/g],
      cpf: [/\d{3}\.\d{3}\.\d{3}-\d{2}/g],
      data: [/\d{1,2}\/\d{1,2}\/\d{4}/g, /\d{4}-\d{2}-\d{2}/g],
      url: [
        /https?:\/\/(?:www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_\+.~#?&//=]*)/gi,
      ],
    };

    const text = Object.values(politicianData).join(" ");
    const fieldPatterns = patterns[field] || [];

    for (const pattern of fieldPatterns) {
      attempt.attempts++;
      const match = text.match(pattern);

      if (match && match[0]) {
        attempt.found = true;
        attempt.value = match[0];
        attempt.confidence = 0.6;
        break;
      }
    }

    return attempt;
  },
};

// ============================================================================
// ESTRATÉGIA 5: CONSOLIDAÇÃO E HARMONIZAÇÃO
// ============================================================================

export interface ConsolidatedField {
  field: string;
  value: string | null;
  confidence: number;
  source: string;
  sourceUrl: string | null;
  method: string;
  attempts: FieldResolutionAttempt[];
  multiSourceConsensus: boolean;
}

export class FieldConsolidator {
  /**
   * Consolida múltiplas tentativas em um valor final
   */
  static consolidate(
    attempts: FieldResolutionAttempt[]
  ): ConsolidatedField | null {
    if (attempts.length === 0) return null;

    // Ordena por confiança
    const sorted = [...attempts].sort((a, b) => b.confidence - a.confidence);
    const topAttempts = sorted.filter((a) => a.found && a.value);

    if (topAttempts.length === 0) return null;

    // Verifica consenso entre múltiplas fontes
    const topValue = topAttempts[0].value;
    const consensusCount = topAttempts.filter(
      (a) => a.value === topValue
    ).length;
    const hasConsensus = consensusCount > 1;

    // Calcula confiança final
    const avgConfidence =
      topAttempts.reduce((sum, a) => sum + a.confidence, 0) /
      topAttempts.length;
    const consensusBoost = hasConsensus ? 0.15 : 0;
    const finalConfidence = Math.min(1, avgConfidence + consensusBoost);

    return {
      field: topAttempts[0].field,
      value: topValue,
      confidence: finalConfidence,
      source: topAttempts[0].source,
      sourceUrl: topAttempts[0].sourceUrl,
      method: topAttempts[0].method,
      attempts,
      multiSourceConsensus: hasConsensus,
    };
  }

  /**
   * Calcula score de qualidade do consolidado
   */
  static calculateQualityScore(consolidated: ConsolidatedField): number {
    let score = consolidated.confidence;

    // Bônus por consenso
    if (consolidated.multiSourceConsensus) score += 0.1;

    // Bônus por múltiplas tentativas
    if (consolidated.attempts.length > 3) score += 0.05;

    return Math.min(1, score);
  }
}

// ============================================================================
// EXECUTOR DE CADEIA DE ESTRATÉGIAS
// ============================================================================

export class FieldResolver {
  private strategies: FieldResolutionStrategy[] = [];

  constructor(customStrategies?: FieldResolutionStrategy[]) {
    this.strategies = customStrategies || [
      LocalDatabaseStrategy,
      AliasStrategy,
      FuzzyMatchStrategy,
      SemanticExtractionStrategy,
    ];

    // Ordena por prioridade
    this.strategies.sort((a, b) => a.priority - b.priority);
  }

  /**
   * Resolve um campo executando todas as estratégias em cascata
   */
  async resolveField(
    field: string,
    currentValue: string | null,
    politicianData: any
  ): Promise<ConsolidatedField | null> {
    const attempts: FieldResolutionAttempt[] = [];

    for (const strategy of this.strategies) {
      try {
        const attempt = await strategy.execute(
          field,
          currentValue,
          politicianData
        );
        attempts.push(attempt);

        // Se encontrou com alta confiança, pode parar
        if (attempt.found && attempt.confidence > 0.8) {
          break;
        }
      } catch (error) {
        console.error(`Erro na estratégia ${strategy.method}:`, error);
      }
    }

    return FieldConsolidator.consolidate(attempts);
  }

  /**
   * Resolve múltiplos campos simultaneamente
   */
  async resolveFields(
    fields: string[],
    politicianData: any
  ): Promise<Map<string, ConsolidatedField | null>> {
    const results = new Map<string, ConsolidatedField | null>();

    for (const field of fields) {
      const currentValue =
        politicianData[field] || politicianData[field.split("_")[0]] || null;

      const consolidated = await this.resolveField(
        field,
        currentValue,
        politicianData
      );
      results.set(field, consolidated);
    }

    return results;
  }
}

// ============================================================================
// EXPORTA INSTÂNCIA GLOBAL
// ============================================================================

export const defaultFieldResolver = new FieldResolver();
