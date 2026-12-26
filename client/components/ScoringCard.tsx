/**
 * ScoringCard - completude da coleta e confirmação dos dados (v2).
 * Integridade é lista factual fora da nota; comportamento é indicador à parte.
 */

import { safeHref } from "@shared/safe-url";
import { formatDateTimeBR } from "@/lib/format";
import {
  SCORE_CAPS,
  SCORE_LIMITATIONS,
  isScoreCalculated,
  scoreBandLabel,
  scoreContributions,
} from "@/lib/score-explanation";
import React, { useState, useEffect } from "react";
import { AlertCircle, CheckCircle2, Info, TrendingUp, ZoomIn } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface IntegrityRecord {
  field_key: string;
  field_label: string;
  collection_status: string;
  procedural_status: string | null;
  source_name: string | null;
  source_url: string | null;
  collected_at: string | null;
}

interface BehaviorIndicator {
  key: string;
  label: string;
  value: number;
  unit: string;
  source_name: string | null;
  source_url: string | null;
  reference_period: string | null;
  collected_at: string | null;
}

interface ProfileScore {
  slug: string;
  completeness_score?: number;
  confirmation_score?: number | null;
  score_final: number;
  score_final_bruto: number;
  coverage_score: number;
  source_quality_score: number | null;
  evidence_score: number | null;
  integrity_risk_score: number | null;
  score_confidence: number;
  score_band: "baixa" | "media" | "alta";
  confidence_band: "baixa" | "media" | "alta";
  score_label: string;
  critical_missing_count: number;
  partial_count: number;
  calculation_version: string;
  calculated_at: string;
  last_calculation: string;
  missing_fields?: string[];
  partial_fields?: string[];
  integrity_records?: IntegrityRecord[];
  behavior_indicators?: BehaviorIndicator[];
  collection_period?: {
    earliest_collected_at: string | null;
    latest_collected_at: string | null;
    note: string;
  };
  cap?: { cap_applied: boolean; cap_reason: string | null; cap_value: number };
  penalties_and_bonus?: {
    critical_missing_penalty: number;
    partial_penalty: number;
    official_bonus: number;
    total_adjustments: number;
  };
  required_fields_audit?: {
    total_required_fields: number;
    filled_required_fields_count: number;
    partial_required_fields_count: number;
    missing_required_fields_count: number;
    missing_required_fields: string[];
    partial_required_fields: string[];
    groups: Array<{
      group: string;
      priority: "critico_maximo" | "critico" | "medio" | "base";
      total: number;
      filled: number;
      partial: number;
      missing: number;
      missing_fields: string[];
      partial_fields: string[];
    }>;
  };
}

interface ScoreAudit {
  coverage_breakdown: {
    raw_coverage: number;
    weighted_coverage: number;
    total_weight: number;
    filled_weight: number;
    missing_fields?: string[];
  };
  confirmation_breakdown?: {
    score: number | null;
    fields_considered: number;
    fields_without_source: number;
  };
  source_quality_breakdown: {
    score: number | null;
    weak_source_ratio: number;
    penalty_applied: number;
  };
  evidence_breakdown: {
    score: number | null;
    cross_confirmed_count: number;
    official_confirmed_count: number;
  };
  integrity_records?: IntegrityRecord[];
  behavior_indicators?: BehaviorIndicator[];
  score_result: {
    completeness_score?: number;
    confirmation_score?: number | null;
    score_final: number;
    score_confidence: number;
    fields_total: number;
    fields_with_data: number;
    calculation_version?: string;
  };
}

interface ScoringCardProps {
  slug: string;
  onRefresh?: () => void;
}

const SCORE_BANDS = {
  baixa: {
    label: "Coleta inicial dos dados",
    color: "bg-red-100 border-red-300",
    textColor: "text-red-900",
    badge: "bg-red-500",
  },
  media: {
    label: "Coleta parcial dos dados",
    color: "bg-yellow-100 border-yellow-300",
    textColor: "text-yellow-900",
    badge: "bg-yellow-500",
  },
  alta: {
    label: "Coleta mais completa dos dados",
    color: "bg-green-100 border-green-300",
    textColor: "text-green-900",
    badge: "bg-green-500",
  },
};

const CONFIDENCE_BANDS = {
  baixa: { label: "Confiança baixa na leitura", color: "text-red-600" },
  media: { label: "Confiança média na leitura", color: "text-yellow-600" },
  alta: { label: "Confiança alta na leitura", color: "text-green-600" },
};

export const ScoringCard: React.FC<ScoringCardProps> = ({ slug, onRefresh }) => {
  const [score, setScore] = useState<ProfileScore | null>(null);
  const [audit, setAudit] = useState<ScoreAudit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [notCalculated, setNotCalculated] = useState(false);

  // Carrega score
  useEffect(() => {
    loadScore();
  }, [slug]);

  const loadScore = async () => {
    try {
      setLoading(true);
      const res = await authenticatedFetch(`/api/politicos/${slug}/score`);

      if (!res.ok) {
        if (res.status === 404) {
          // Sem cálculo registrado: exibir ausência, nunca zero com faixa "baixa".
          setScore(null);
          setNotCalculated(true);
          setError(null);
        } else {
          setError("Não foi possível carregar os indicadores agora.");
        }
        return;
      }

      const data = await res.json();
      setScore(data.data);
      setNotCalculated(!isScoreCalculated(data.data));
      setError(null);
      onRefresh?.();

      // Carrega auditoria também
      loadAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro desconhecido");
    } finally {
      setLoading(false);
    }
  };

  const loadAudit = async () => {
    try {
      const res = await authenticatedFetch(`/api/politicos/${slug}/score/audit`);
      if (res.ok) {
        const data = await res.json();
        setAudit(data.data);
      }
    } catch (err) {
      console.error("Erro ao carregar auditoria:", err);
    }
  };

  const handleRecalculate = async () => {
    try {
      setIsRecalculating(true);
      const res = await authenticatedFetch(`/api/politicos/${slug}/score/recalculate`, {
        method: "POST",
      });

      if (res.ok) {
        const data = await res.json();
        setScore(data.data);
        await loadAudit();
        onRefresh?.();
      } else {
        setError("Erro ao recalcular indicadores");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro desconhecido");
    } finally {
      setIsRecalculating(false);
    }
  };

  if (loading) {
    return (
      <Card aria-busy="true">
        <CardContent className="pt-6">
          <p role="status" className="sr-only">Carregando indicadores de completude e confirmação…</p>
          <div className="animate-pulse space-y-4" aria-hidden>
            <div className="h-8 bg-gray-200 rounded w-1/3"></div>
            <div className="h-4 bg-gray-200 rounded w-2/3"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!score || notCalculated) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Completude e confirmação dos dados do perfil</CardTitle>
          <CardDescription>
            Mede quanto do perfil foi coletado e confirmado em fontes — não mede caráter,
            legitimidade, culpa ou inocência.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <Info className="h-4 w-4" aria-hidden />
            <AlertDescription>
              {error
                ? `${error} A ausência dos indicadores aqui é falha de consulta, não nota zero.`
                : "Indicadores ainda não calculados para este perfil. Sem cálculo não há número: ausência de dado não é zero nem avaliação negativa da pessoa."}
            </AlertDescription>
          </Alert>
          <Button type="button" variant="outline" onClick={() => void loadScore()}>
            {error ? "Tentar novamente" : "Verificar novamente"}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const band = SCORE_BANDS[score.score_band];
  const confidenceBand = CONFIDENCE_BANDS[score.confidence_band];
  const completeness = score.completeness_score ?? score.coverage_score;
  const confirmation = score.confirmation_score ?? null;
  const isV2 = score.calculation_version?.startsWith("v2");
  const isPreliminary = completeness < 25 || score.score_confidence < 40;
  const contributions = scoreContributions({
    completeness_score: completeness,
    confirmation_score: confirmation,
  });

  return (
    <Card className="border-2">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <CardTitle>Completude e confirmação dos dados do perfil</CardTitle>
            <CardDescription>Dois indicadores separados sobre a coleta — não é julgamento da pessoa nem recomendação de voto.</CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRecalculate}
            disabled={isRecalculating}
          >
            {isRecalculating ? "Recalculando..." : "Recalcular"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Indicadores principais v2: separados, não somados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={cn("rounded-lg border-2 p-4 sm:p-6", band.color)}>
            <p className={cn("text-sm font-medium opacity-75", band.textColor)}>
              Completude da coleta · {band.label}
            </p>
            <div className={cn("text-3xl font-bold sm:text-5xl", band.textColor)}>
              {Math.round(completeness)}%
            </div>
            <p className={cn("text-xs mt-2", band.textColor)}>
              Quanto dos campos avaliados foi coletado (ponderado). Faixa: {scoreBandLabel(score.score_band)}.
            </p>
          </div>
          <div className="rounded-lg border-2 border-purple-300 bg-purple-50 p-4 sm:p-6">
            <p className="text-sm font-medium text-purple-900 opacity-75">
              Confirmação do que foi coletado
            </p>
            <div className="text-3xl font-bold text-purple-900 sm:text-5xl">
              {confirmation === null ? "—" : Math.round(confirmation)}
            </div>
            <p className="text-xs mt-2 text-purple-800">
              {confirmation === null
                ? isV2
                  ? "Sem campo com dado para confirmar: indicador ausente, não zero."
                  : "Cálculo de versão anterior aguardando recálculo para a v2."
                : "Status de confirmação e melhor fonte de cada campo com dado (50/50), cada campo uma vez."}
            </p>
          </div>
        </div>

        <div className="text-sm space-y-1">
          <p>
            <Badge className={`${confidenceBand.color} bg-transparent border border-current`}>
              {confidenceBand.label}
            </Badge>
            {isPreliminary && (
              <Badge className="bg-orange-500 text-white ml-2">Preliminar</Badge>
            )}
            <span className="ml-2 text-gray-700">
              Confiança da leitura: {Math.round(score.score_confidence)}% (o menor entre completude e confirmação)
            </span>
          </p>
          <p className="text-xs text-gray-600">
            Calculado em {formatDateTimeBR(score.calculated_at)} · versão do cálculo {score.calculation_version}
            {!isV2 ? " · versão anterior: recalcule para ver os indicadores v2" : ""}
          </p>
          <p className="text-xs text-gray-600">
            {score.collection_period?.note ??
              "Período: sem janela fixa — retrato dos campos coletados até o cálculo."}
            {score.collection_period?.latest_collected_at
              ? ` Coleta mais recente registrada: ${formatDateTimeBR(score.collection_period.latest_collected_at)}.`
              : ""}
          </p>
        </div>

        {isPreliminary && (
          <Alert className="bg-orange-50 border-orange-200">
            <AlertCircle className="h-4 w-4 text-orange-600" />
            <AlertDescription className="text-orange-800">
              <strong>Aviso:</strong> leitura preliminar — parte relevante dos campos
              ainda não foi coletada ou confirmada. Ausência de coleta não é avaliação
              negativa da pessoa.
            </AlertDescription>
          </Alert>
        )}

        {/* Resumo factual da coleta */}
        <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-2">
          <p className="text-xs text-gray-600 font-semibold uppercase">Resumo da coleta</p>
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 sm:gap-4">
            <div>
              <span className="text-gray-600">Campos críticos ainda não coletados: </span>
              <span className="font-semibold text-gray-900">{score.critical_missing_count}</span>
            </div>
            <div>
              <span className="text-gray-600">Campos parciais: </span>
              <span className="font-semibold text-gray-900">{score.partial_count}</span>
            </div>
          </div>
          {score.missing_fields && score.missing_fields.length > 0 && (
            <p className="text-sm text-gray-700">
              Campos ainda não coletados: {score.missing_fields.join(", ")}. Não coletado
              não significa que o fato não exista.
            </p>
          )}
        </div>

        {/* Integridade: lista factual, fora de qualquer nota */}
        <section aria-labelledby="integrity-records-heading" className="rounded-lg border border-gray-300 bg-white p-4 space-y-2">
          <h3 id="integrity-records-heading" className="text-sm font-semibold text-gray-900">
            Registros relacionados a integridade (lista factual, sem nota)
          </h3>
          <p className="text-sm text-gray-700">
            Estes registros não entram na completude nem na confirmação e não geram
            subscore. Monitoramento, investigação e condenação são situações distintas;
            só o status processual registrado na coleta classifica cada caso. Ausência
            de registro não prova integridade.
          </p>
          {score.integrity_records && score.integrity_records.length > 0 ? (
            <ul className="space-y-2 text-sm text-gray-700">
              {score.integrity_records.map((record) => (
                <li key={record.field_key} className="rounded border border-gray-200 p-3">
                  <strong className="text-gray-900">{record.field_label}</strong>
                  {" · status da coleta: "}{record.collection_status}
                  {" · status processual: "}{record.procedural_status ?? "não classificado na coleta"}
                  {" · fonte: "}
                  {record.source_url ? (
                    <a className="underline" href={safeHref(record.source_url)} target="_blank" rel="noreferrer">
                      {record.source_name ?? record.source_url}
                    </a>
                  ) : (
                    record.source_name ?? "não registrada"
                  )}
                  {" · coletado em: "}
                  {record.collected_at ? formatDateTimeBR(record.collected_at) : "data não registrada"}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-700">
              {isV2
                ? "Nenhum campo de integridade com dado coletado neste cálculo."
                : "Lista factual não retornada neste cálculo de versão anterior."}
            </p>
          )}
        </section>

        {/* Comportamento: separado, só com dado real, fonte e período */}
        {score.behavior_indicators && score.behavior_indicators.length > 0 && (
          <section aria-labelledby="behavior-heading" className="rounded-lg border border-gray-300 bg-white p-4 space-y-2">
            <h3 id="behavior-heading" className="text-sm font-semibold text-gray-900">
              Indicadores de comportamento (separados, não somados)
            </h3>
            <ul className="space-y-2 text-sm text-gray-700">
              {score.behavior_indicators.map((indicator) => (
                <li key={indicator.key}>
                  <strong className="text-gray-900">{indicator.label}:</strong>{" "}
                  {indicator.value.toLocaleString("pt-BR")} {indicator.unit}
                  {" · período: "}{indicator.reference_period ?? "não informado na coleta"}
                  {" · fonte: "}
                  {indicator.source_url ? (
                    <a className="underline" href={safeHref(indicator.source_url)} target="_blank" rel="noreferrer">
                      {indicator.source_name ?? indicator.source_url}
                    </a>
                  ) : (
                    indicator.source_name ?? "não registrada"
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}


        {score.required_fields_audit && (
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-300 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-700 font-semibold uppercase">
                Auditoria de Campos Obrigatórios
              </p>
              <Badge variant="outline">
                {score.required_fields_audit.filled_required_fields_count}/
                {score.required_fields_audit.total_required_fields} preenchidos
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
              <div className="rounded border border-green-200 bg-green-50 p-3">
                <p className="text-xs text-green-700 uppercase">Preenchidos</p>
                <p className="text-xl font-bold text-green-900">
                  {score.required_fields_audit.filled_required_fields_count}
                </p>
              </div>
              <div className="rounded border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs text-amber-700 uppercase">Parciais</p>
                <p className="text-xl font-bold text-amber-900">
                  {score.required_fields_audit.partial_required_fields_count}
                </p>
              </div>
              <div className="rounded border border-red-200 bg-red-50 p-3">
                <p className="text-xs text-red-700 uppercase">Não encontrados</p>
                <p className="text-xl font-bold text-red-900">
                  {score.required_fields_audit.missing_required_fields_count}
                </p>
              </div>
            </div>

            {score.required_fields_audit.missing_required_fields.length > 0 && (
              <div>
                <p className="text-xs text-red-700 font-semibold uppercase mb-2">
                  Campos obrigatórios não encontrados
                </p>
                <div className="flex flex-wrap gap-2">
                  {score.required_fields_audit.missing_required_fields.map((field) => (
                    <Badge key={`missing-${field}`} className="bg-red-100 text-red-900 border border-red-300">
                      {field}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {score.required_fields_audit.partial_required_fields.length > 0 && (
              <div>
                <p className="text-xs text-amber-700 font-semibold uppercase mb-2">
                  Campos obrigatórios parciais
                </p>
                <div className="flex flex-wrap gap-2">
                  {score.required_fields_audit.partial_required_fields.map((field) => (
                    <Badge key={`partial-${field}`} className="bg-amber-100 text-amber-900 border border-amber-300">
                      {field}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Metodologia, pesos e limitações — sempre visíveis */}
        <section aria-labelledby="score-formula-heading" className="rounded-lg border border-gray-300 bg-white p-4 space-y-3">
          <h3 id="score-formula-heading" className="text-sm font-semibold text-gray-900">
            Como os indicadores são calculados (versão {score.calculation_version})
          </h3>
          <p className="text-sm text-gray-700">
            <strong>Completude da coleta</strong> = cobertura ponderada de todos os campos
            avaliados (campo parcial conta 45%; confirmado conta integral; não coletado
            conta zero; pesos por campo publicados na metodologia).{" "}
            <strong>Confirmação</strong> = só sobre os campos com dado, cada um uma vez:
            50% status de confirmação + 50% qualidade da melhor fonte registrada do campo.
            Integridade não entra em nenhum dos dois.
          </p>
          <p className="text-sm text-gray-700">
            Composto legado de compatibilidade (score_final, usado por API e ordenações,
            não é o destaque desta tela) = completude × 50% + confirmação × 50%
            {confirmation === null ? " (confirmação ausente entra como 0 só neste composto)" : ""},
            menos penalidades (−3 por campo crítico não coletado; −0,8 por campo parcial
            relevante, até −20), sem bônus, com teto por completude aplicado por último:
            o composto nunca passa do teto.
          </p>
          <ul className="space-y-1 text-sm text-gray-700">
            {contributions.map((item) => (
              <li key={item.key} className="flex flex-wrap justify-between gap-2">
                <span>
                  {item.label}: {item.value === null ? "sem dado" : Math.round(item.value)} × {Math.round(item.weight * 100)}%
                </span>
                <strong className="text-gray-900">
                  {item.points === null ? "—" : `${item.points.toLocaleString("pt-BR")} pontos`}
                </strong>
              </li>
            ))}
          </ul>
          <p className="text-sm text-gray-700">
            Composto legado antes de penalidades e teto: {Math.round(score.score_final_bruto)}.
            Composto exibido na API: {Math.round(score.score_final)}.
            {score.cap?.cap_applied ? ` Teto aplicado por completude: máximo ${score.cap.cap_value}.` : " Sem teto neste cálculo."}
            {score.penalties_and_bonus
              ? ` Penalidades: −${score.penalties_and_bonus.critical_missing_penalty + score.penalties_and_bonus.partial_penalty}; bônus: nenhum (abolido na v2).`
              : " Penalidades deste cálculo não foram retornadas pela API."}
          </p>
          <p className="text-sm text-gray-700">
            Tetos do composto legado: {SCORE_CAPS.map((cap) => `${cap.condition.toLowerCase()} → máximo ${cap.cap}`).join("; ")}.
            Confiança da leitura = o menor entre completude e confirmação.
            Completude atual: {Math.round(completeness)}%
            {score.required_fields_audit
              ? ` (${score.required_fields_audit.filled_required_fields_count} de ${score.required_fields_audit.total_required_fields} campos obrigatórios preenchidos, ${score.required_fields_audit.missing_required_fields_count} não encontrados).`
              : " (detalhe de campos obrigatórios não retornado pela API)."}
          </p>
          <div>
            <h4 className="text-sm font-semibold text-gray-900">Limitações destes indicadores</h4>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
              {SCORE_LIMITATIONS.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Botão de Auditoria */}
        {audit && (
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" className="w-full" size="sm">
                <ZoomIn className="h-4 w-4 mr-2" />
                Ver auditoria completa
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Auditoria do Score</DialogTitle>
                <DialogDescription>
                  Detalhes completos do cálculo de completude e confirmação dos dados
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div>
                  <h4 className="font-semibold mb-2">Cobertura</h4>
                  <dl className="space-y-1 ml-4">
                    <div>
                      <dt className="text-gray-600">Cobertura bruta:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.coverage_breakdown.raw_coverage.toFixed(1)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Peso total:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.coverage_breakdown.total_weight.toFixed(2)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Peso preenchido:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.coverage_breakdown.filled_weight.toFixed(2)}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <h4 className="font-semibold mb-2">Confirmação — melhor fonte por campo</h4>
                  <dl className="space-y-1 ml-4">
                    <div>
                      <dt className="text-gray-600">Score:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.source_quality_breakdown.score === null ? "sem dado" : audit.source_quality_breakdown.score.toFixed(0)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Campos cuja melhor fonte é fraca:</dt>
                      <dd className="font-mono text-gray-900">
                        {(audit.source_quality_breakdown.weak_source_ratio * 100).toFixed(1)}%
                      </dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <h4 className="font-semibold mb-2">Evidência</h4>
                  <dl className="space-y-1 ml-4">
                    <div>
                      <dt className="text-gray-600">Score:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.evidence_breakdown.score === null ? "sem dado" : audit.evidence_breakdown.score.toFixed(0)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Confirmações cruzadas:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.evidence_breakdown.cross_confirmed_count}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Confirmações oficiais:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.evidence_breakdown.official_confirmed_count}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <h4 className="font-semibold mb-2">Integridade (lista factual, sem subscore)</h4>
                  <p className="ml-4 text-gray-700">
                    {audit.integrity_records
                      ? `${audit.integrity_records.length} registro(s) listado(s) fora da nota.`
                      : "Lista não retornada neste cálculo."}
                  </p>
                </div>

                <div className="border-t pt-4">
                  <h4 className="font-semibold mb-2">Resultado Final</h4>
                  <dl className="space-y-1 ml-4">
                    <div>
                      <dt className="text-gray-600">Composto legado (score_final):</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.score_result.score_final.toFixed(0)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Confiança:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.score_result.score_confidence.toFixed(1)}%
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Disclaimer */}
        <Alert className="bg-gray-50 border-gray-300">
          <Info className="h-4 w-4 text-gray-600" />
          <AlertDescription className="text-xs text-gray-600">
            Estes indicadores resumem a coleta de dados do perfil na data do cálculo.
            Não são condenação, absolvição, prova de integridade nem recomendação de voto.
            Confira as fontes oficiais citadas no perfil antes de concluir qualquer coisa
            sobre a pessoa.
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
};

export default ScoringCard;

function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  return fetch(input, { ...init, headers });
}
