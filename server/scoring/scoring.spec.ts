/**
 * Testes unitários do scoring v2: completude e confirmação separados,
 * integridade fora da nota, teto por último e sem bônus.
 */

import { describe, it, expect } from "vitest";
import {
  calculateCoverageScore,
  calculateSourceQualityScore,
  calculateEvidenceScore,
  calculateConfirmationScore,
  buildIntegrityRecords,
  buildBehaviorIndicators,
  calculateScoreConfidence,
} from "./scoring-calculators";
import { calculateProfileScore } from "./scoring-orchestrator";
import { DEFAULT_SCORE_CONFIG, getFieldWeight } from "./scoring-config";
import type { FieldStatus, ProfileField, ProfileScoreInput, SourceType } from "./scoring-types";

function mkField(
  fieldKey: string,
  status: FieldStatus,
  value: string | number | boolean | null,
  sourceType: SourceType = "official_secondary",
  weight = 1,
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
  return { politician_slug: "teste-politico", fields };
}

describe("Scoring v2 - calculadores", () => {
  it("getFieldWeight respeita peso 0 configurado", () => {
    const config = { ...DEFAULT_SCORE_CONFIG, custom_field_weights: { campo_zero: 0 } };
    expect(getFieldWeight("campo_zero", config)).toBe(0);
    expect(getFieldWeight("campo_sem_config", config)).toBe(1);
    const coverage = calculateCoverageScore(
      [mkField("campo_zero", "available", "x"), mkField("nome_completo", "not_found", null)],
      config,
    );
    expect(coverage.weighted_coverage).toBe(0);
    expect(coverage.missing_fields).toContain("nome_completo");
  });

  it("cada campo conta uma vez: duplicata e várias fontes não inflam", () => {
    const manySources = mkField("nome_completo", "available", "Joao", "official_primary");
    manySources.sources = [
      { source_type: "official_primary", source_name: "A" },
      { source_type: "official_primary", source_name: "B" },
      { source_type: "official_primary", source_name: "C" },
    ];
    const quality = calculateSourceQualityScore([manySources, manySources]);
    expect(quality.score).toBe(100);
    expect(quality.total_fields_covered).toBe(1);
    const coverage = calculateCoverageScore([manySources, manySources]);
    expect(coverage.fields_count).toBe(1);
  });

  it("confirmação usa a melhor fonte e só campos com dado", () => {
    const weak = calculateConfirmationScore([
      mkField("campo_1", "available", "x", "ai_inference"),
      mkField("campo_2", "not_found", null),
    ]);
    const strong = calculateConfirmationScore([
      mkField("campo_1", "available", "x", "official_primary"),
      mkField("campo_2", "not_found", null),
    ]);
    expect(weak.score).not.toBeNull();
    expect(strong.score!).toBeGreaterThan(weak.score!);
    expect(strong.fields_considered).toBe(1);
    // Completude cai com o campo ausente; confirmação não é punida por ele.
    expect(calculateCoverageScore([
      mkField("campo_1", "available", "x", "official_primary"),
      mkField("campo_2", "not_found", null),
    ]).weighted_coverage).toBeLessThan(100);
  });

  it("confirmação sem nenhum campo com dado é null, não zero", () => {
    const confirmation = calculateConfirmationScore([mkField("nome_completo", "not_found", null)]);
    expect(confirmation.score).toBeNull();
    expect(calculateEvidenceScore([mkField("nome_completo", "not_found", null)]).score).toBeNull();
    expect(calculateScoreConfidence(0, null)).toBe(0);
  });

  it("campo com dado e sem fonte reduz a confirmação explicitamente", () => {
    const noSource = mkField("nome_completo", "available", "Joao");
    noSource.sources = [];
    const confirmation = calculateConfirmationScore([noSource]);
    expect(confirmation.fields_without_source).toBe(1);
    expect(confirmation.score).toBeLessThan(50);
  });

  it("integridade vira lista factual sem inferir status jurídico", () => {
    const records = buildIntegrityRecords([
      mkField("processos", "available", "investigação em andamento", "judicial_public", 5),
      mkField("historico_investigacoes", "not_found", null),
    ]);
    expect(records).toHaveLength(1);
    expect(records[0].field_key).toBe("processos");
    expect(records[0].procedural_status).toBeNull();
    expect(records[0].source_name).toBe("fonte-teste");
  });

  it("comportamento só com número real, separado e com período quando registrado", () => {
    const presenca = mkField("presenca_plenario", "available", 87.5, "official_primary", 3);
    presenca.reference_period = "2025";
    const texto = mkField("votacoes_comportamento", "available", "muitas", "official_primary", 4);
    const indicators = buildBehaviorIndicators([presenca, texto]);
    expect(indicators).toHaveLength(1);
    expect(indicators[0]).toMatchObject({ key: "presenca_plenario", value: 87.5, reference_period: "2025" });
  });
});

describe("Scoring v2 - orquestrador", () => {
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

  it("versiona v2.0.0, separa indicadores e zera integridade/bônus", () => {
    const result = calculateProfileScore(mkInput(fields));
    expect(result.calculation_version).toBe("v2.0.0");
    expect(result.completeness_score).toBe(result.coverage_score);
    expect(result.confirmation_score).not.toBeNull();
    expect(result.integrity_risk_score).toBeNull();
    expect(result.penalties_and_bonus.official_bonus).toBe(0);
    expect(result.missing_fields).toContain("processos");
    expect(result.score_final_bruto).toBeGreaterThanOrEqual(result.score_final);
  });

  it("conteúdo de campo de integridade não altera nenhum indicador", () => {
    const semAlerta = calculateProfileScore(mkInput([
      ...fields,
      mkField("movimentacoes_financeiras_suspeitas", "available", "nada", "transparency_public", 5),
    ]));
    const comAlerta = calculateProfileScore(mkInput([
      ...fields,
      mkField("movimentacoes_financeiras_suspeitas", "available", "alerta investigação processo", "transparency_public", 5),
    ]));
    expect(comAlerta.completeness_score).toBe(semAlerta.completeness_score);
    expect(comAlerta.confirmation_score).toBe(semAlerta.confirmation_score);
    expect(comAlerta.score_final).toBe(semAlerta.score_final);
    expect(comAlerta.integrity_records.length).toBeGreaterThan(0);
  });

  it("teto por completude é aplicado por último e nunca é furado", () => {
    const lowCoverage = mkInput([
      mkField("nome_completo", "official_confirmed", "Joao", "official_primary", 1),
      mkField("patrimonio_tse", "not_found", null, "electoral_official", 5),
      mkField("processos", "not_found", null, "judicial_public", 5),
      mkField("historico_investigacoes", "not_found", null, "judicial_public", 5),
      mkField("contratos_publicos", "not_found", null, "transparency_public", 4),
      mkField("uso_verba_publica", "not_found", null, "transparency_public", 5),
    ]);
    const result = calculateProfileScore(lowCoverage);
    expect(result.completeness_score).toBeLessThan(25);
    expect(result.cap.cap_applied).toBe(true);
    expect(result.score_final).toBeLessThanOrEqual(result.cap.cap_value);
    expect(result.penalties_and_bonus.critical_missing_penalty).toBeGreaterThan(0);
  });

  it("resultado é determinístico para o mesmo input", () => {
    const a = calculateProfileScore(mkInput(fields));
    const b = calculateProfileScore(mkInput(fields));
    expect(a.score_final).toBe(b.score_final);
    expect(a.completeness_score).toBe(b.completeness_score);
    expect(a.confirmation_score).toBe(b.confirmation_score);
  });
});
