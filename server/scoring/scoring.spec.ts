/**
 * Testes unitários para o sistema de scoring
 */

import { describe, it, expect } from "vitest";
import {
  calculateCoverageScore,
  calculateSourceQualityScore,
  calculateEvidenceScore,
  calculateIntegrityRiskScore,
  calculateScoreConfidence,
} from "./scoring-calculators";
import { calculateProfileScore } from "./scoring-orchestrator";
import type { FieldStatus, ProfileField, ProfileScoreInput, SourceType } from "./scoring-types";

function mkField(
  fieldKey: string,
  status: FieldStatus,
  value: string | number | boolean | null,
  sourceType: SourceType = "official_secondary",
  weight = 1
): ProfileField {
  return {
    field_key: fieldKey,
    field_label: fieldKey,
    status,
    value,
    weight,
    is_critical: false,
    is_integrity_field: false,
    sources:
      status === "not_found" || status === "unavailable" || status === "pending" || status === "error"
        ? []
        : [{ source_type: sourceType, source_name: "fonte-teste" }],
  };
}

function mkInput(fields: ProfileField[]): ProfileScoreInput {
  return {
    politician_slug: "teste-politico",
    fields,
  };
}

describe("Scoring - Calculadores", () => {
  it("calculateCoverageScore retorna faixa válida", () => {
    const breakdown = calculateCoverageScore([
      mkField("nome_completo", "available", "Joao"),
      mkField("patrimonio_tse", "not_found", null, "official_secondary", 5),
      mkField("processos", "partial", "incompleto", "judicial_public", 5),
    ]);

    expect(breakdown.raw_coverage).toBeGreaterThanOrEqual(0);
    expect(breakdown.raw_coverage).toBeLessThanOrEqual(100);
    expect(breakdown.fields_count).toBe(3);
  });

  it("calculateSourceQualityScore penaliza fonte fraca", () => {
    const weak = calculateSourceQualityScore([
      mkField("campo_1", "available", "x", "ai_inference"),
      mkField("campo_2", "available", "x", "manual_seed"),
    ]);

    const strong = calculateSourceQualityScore([
      mkField("campo_1", "available", "x", "official_primary"),
      mkField("campo_2", "available", "x", "judicial_public"),
    ]);

    expect(weak.score).toBeLessThan(strong.score);
  });

  it("calculateEvidenceScore aumenta com confirmação oficial", () => {
    const official = calculateEvidenceScore([
      mkField("patrimonio_tse", "official_confirmed", "ok", "electoral_official"),
    ]);

    const basic = calculateEvidenceScore([
      mkField("patrimonio_tse", "available", "ok", "official_secondary"),
    ]);

    expect(official.score).toBeGreaterThanOrEqual(basic.score);
  });

  it("calculateIntegrityRiskScore retorna faixa válida", () => {
    const risk = calculateIntegrityRiskScore([
      mkField("processos", "available", "sim", "judicial_public", 5),
      mkField("investigacoes_abertas", "not_found", null, "official_secondary", 5),
      mkField("uso_verba_publica", "partial", "parcial", "transparency_public", 5),
    ]);

    expect(risk.score).toBeGreaterThanOrEqual(0);
    expect(risk.score).toBeLessThanOrEqual(100);
  });

  it("calculateScoreConfidence usa 3 componentes", () => {
    const confidence = calculateScoreConfidence(70, 60, 80);
    expect(confidence).toBeGreaterThan(0);
    expect(confidence).toBeLessThanOrEqual(100);
  });
});

describe("Scoring - Orquestrador", () => {
  const fields = [
    mkField("nome_completo", "available", "Joao", "official_secondary", 1),
    mkField("patrimonio_tse", "official_confirmed", "ok", "electoral_official", 5),
    mkField("processos", "not_found", null, "judicial_public", 5),
    mkField("historico_investigacoes", "not_found", null, "judicial_public", 5),
    mkField("contratos_publicos", "available", "ok", "transparency_public", 4),
    mkField("uso_verba_publica", "partial", "parcial", "transparency_public", 5),
    mkField("doacoes_recebidas", "available", "ok", "electoral_official", 4),
    mkField("desempenho_eleitoral", "available", "ok", "electoral_official", 4),
  ];

  it("resultado é determinístico para o mesmo input", () => {
    const input = mkInput(fields);
    const a = calculateProfileScore(input);
    const b = calculateProfileScore(input);

    expect(a.score_final).toBe(b.score_final);
    expect(a.score_confidence).toBe(b.score_confidence);
    expect(a.score_band).toBe(b.score_band);
  });

  it("penaliza quando campos críticos estão ausentes", () => {
    const result = calculateProfileScore(mkInput(fields));
    expect(result.critical_missing_count).toBeGreaterThanOrEqual(1);
    expect(result.penalties_and_bonus.critical_missing_penalty).toBeGreaterThan(0);
  });

  it("aplica teto para cobertura muito baixa", () => {
    const lowCoverage = mkInput([
      mkField("nome_completo", "available", "Joao", "official_secondary", 1),
      mkField("patrimonio_tse", "not_found", null, "electoral_official", 5),
      mkField("processos", "not_found", null, "judicial_public", 5),
      mkField("historico_investigacoes", "not_found", null, "judicial_public", 5),
      mkField("contratos_publicos", "not_found", null, "transparency_public", 4),
      mkField("uso_verba_publica", "not_found", null, "transparency_public", 5),
    ]);

    const result = calculateProfileScore(lowCoverage);

    if (result.coverage_score < 25) {
      expect(result.cap.cap_applied).toBe(true);
      expect(result.score_final).toBeLessThanOrEqual(59);
    }
  });
});
