import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ScoringCard from "./ScoringCard";

afterEach(() => vi.unstubAllGlobals());

it("score ausente (404) não vira zero nem faixa de legitimidade", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }));
  render(<ScoringCard slug="perfil-sem-score" />);
  expect(await screen.findByText(/ainda não calculado/i)).toBeInTheDocument();
  expect(screen.queryByText(/Baixa Legitimidade|Alta Legitimidade|Índice de Legitimidade/)).not.toBeInTheDocument();
  expect(screen.queryByText("0")).not.toBeInTheDocument();
});

it("exibe indicadores separados, registros factuais, comportamento e limitações", async () => {
  const score = {
    slug: "perfil-exemplo",
    completeness_score: 80,
    confirmation_score: 55,
    score_final: 62,
    score_final_bruto: 67.5,
    coverage_score: 80,
    source_quality_score: 60,
    evidence_score: 50,
    integrity_risk_score: null,
    missing_fields: ["processos"],
    integrity_records: [
      {
        field_key: "contratos_publicos",
        field_label: "contratos publicos",
        collection_status: "available",
        procedural_status: null,
        source_name: "Portal da Transparência",
        source_url: null,
        collected_at: null,
      },
    ],
    behavior_indicators: [
      {
        key: "presenca_plenario",
        label: "Presença em plenário registrada",
        value: 87.5,
        unit: "%",
        source_name: "Câmara",
        source_url: null,
        reference_period: "2025",
        collected_at: null,
      },
    ],
    collection_period: { earliest_collected_at: null, latest_collected_at: null, note: "Sem data de coleta registrada nas fontes." },
    score_confidence: 66,
    score_band: "media",
    confidence_band: "media",
    score_label: "parcialmente_confirmada",
    critical_missing_count: 1,
    partial_count: 2,
    calculation_version: "v2.0.0",
    calculated_at: "2026-12-01T12:00:00Z",
    last_calculation: "2026-12-01T12:00:00Z",
    required_fields_audit: {
      total_required_fields: 10,
      filled_required_fields_count: 8,
      partial_required_fields_count: 1,
      missing_required_fields_count: 1,
      missing_required_fields: ["processos"],
      partial_required_fields: [],
      groups: [],
    },
  };
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => (String(url).endsWith("/audit") ? { data: null } : { data: score }),
  })));
  render(<ScoringCard slug="perfil-exemplo" />);
  expect(await screen.findByText(/Como os indicadores são calculados/)).toBeInTheDocument();
  expect(screen.getAllByText(/Completude da coleta/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Confirmação do que foi coletado/).length).toBeGreaterThan(0);
  expect(screen.getByText(/completude × 50% \+ confirmação × 50%/i)).toBeInTheDocument();
  expect(screen.getByText(/8 de 10 campos obrigatórios/)).toBeInTheDocument();
  expect(screen.getByText(/Registros relacionados a integridade/)).toBeInTheDocument();
  expect(screen.getByText(/não classificado na coleta/)).toBeInTheDocument();
  expect(screen.getByText(/Presença em plenário registrada/)).toBeInTheDocument();
  expect(screen.getByText(/Limitações destes indicadores/)).toBeInTheDocument();
  expect(screen.getAllByText(/recomendação de voto/i).length).toBeGreaterThan(0);
  expect(screen.queryByText(/Índice de Legitimidade/)).not.toBeInTheDocument();
});
