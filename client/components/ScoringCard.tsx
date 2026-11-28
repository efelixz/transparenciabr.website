/**
 * ScoringCard - Componente React para exibir o score de legitimidade de um político
 */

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

interface ProfileScore {
  slug: string;
  score_final: number;
  score_final_bruto: number;
  coverage_score: number;
  source_quality_score: number;
  evidence_score: number;
  integrity_risk_score: number;
  score_confidence: number;
  score_band: "baixa" | "media" | "alta";
  confidence_band: "baixa" | "media" | "alta";
  score_label: string;
  critical_missing_count: number;
  partial_count: number;
  calculation_version: string;
  calculated_at: string;
  last_calculation: string;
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
  };
  source_quality_breakdown: {
    score: number;
    weak_source_ratio: number;
    penalty_applied: number;
  };
  evidence_breakdown: {
    score: number;
    cross_confirmed_count: number;
    official_confirmed_count: number;
  };
  integrity_risk_breakdown: {
    score: number;
    alert_count: number;
    alert_density: number;
  };
  score_result: {
    score_final: number;
    score_confidence: number;
    fields_total: number;
    fields_with_data: number;
  };
}

interface ScoringCardProps {
  slug: string;
  onRefresh?: () => void;
}

const SCORE_BANDS = {
  baixa: {
    label: "Baixa Legitimidade",
    color: "bg-red-100 border-red-300",
    textColor: "text-red-900",
    badge: "bg-red-500",
  },
  media: {
    label: "Legitimidade Parcial",
    color: "bg-yellow-100 border-yellow-300",
    textColor: "text-yellow-900",
    badge: "bg-yellow-500",
  },
  alta: {
    label: "Alta Legitimidade",
    color: "bg-green-100 border-green-300",
    textColor: "text-green-900",
    badge: "bg-green-500",
  },
};

const CONFIDENCE_BANDS = {
  baixa: { label: "Confiança Baixa", icon: "⚠️", color: "text-red-600" },
  media: { label: "Confiança Média", icon: "⏳", color: "text-yellow-600" },
  alta: { label: "Confiança Alta", icon: "✓", color: "text-green-600" },
};

export const ScoringCard: React.FC<ScoringCardProps> = ({ slug, onRefresh }) => {
  const [score, setScore] = useState<ProfileScore | null>(null);
  const [audit, setAudit] = useState<ScoreAudit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRecalculating, setIsRecalculating] = useState(false);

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
          // Score não existe, carrega padrão
          const defaultScore: ProfileScore = {
            slug,
            score_final: 0,
            score_final_bruto: 0,
            coverage_score: 0,
            source_quality_score: 0,
            evidence_score: 0,
            integrity_risk_score: 0,
            score_confidence: 0,
            score_band: "baixa",
            confidence_band: "baixa",
            score_label: "nao_calculado",
            critical_missing_count: 0,
            partial_count: 0,
            calculation_version: "v1.0.0",
            calculated_at: new Date().toISOString(),
            last_calculation: "nunca",
          };
          setScore(defaultScore);
          setError(null);
        } else {
          setError("Erro ao carregar score");
        }
        return;
      }

      const data = await res.json();
      setScore(data.data);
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
        setError("Erro ao recalcular score");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro desconhecido");
    } finally {
      setIsRecalculating(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-gray-200 rounded w-1/3"></div>
            <div className="h-4 bg-gray-200 rounded w-2/3"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!score) {
    return (
      <Card>
        <CardContent className="pt-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error || "Score não disponível"}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  const band = SCORE_BANDS[score.score_band];
  const confidenceBand = CONFIDENCE_BANDS[score.confidence_band];
  const isPreliminary = score.coverage_score < 25 || score.score_confidence < 40;

  return (
    <Card className="border-2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Índice de Legitimidade</CardTitle>
            <CardDescription>Score de confiabilidade dos dados do político</CardDescription>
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
        {/* Score Principal */}
        <div
          className={cn("rounded-lg border-2 p-6", band.color)}
        >
          <div className="flex items-end justify-between mb-4">
            <div>
              <p className={cn("text-sm font-medium opacity-75", band.textColor)}>
                {band.label}
              </p>
              <div className={cn("text-5xl font-bold", band.textColor)}>
                {Math.round(score.score_final)}
              </div>
            </div>
            <div className="text-right">
              <Badge className={`${band.badge} text-white`}>
                {confidenceBand.icon} {confidenceBand.label}
              </Badge>
              {isPreliminary && (
                <Badge className="bg-orange-500 text-white ml-2">
                  ⚠️ Preliminar
                </Badge>
              )}
            </div>
          </div>

          <div className="text-sm space-y-1">
            <p className={band.textColor}>
              Confiança do cálculo: {Math.round(score.score_confidence)}%
            </p>
            <p className={`text-xs ${band.textColor} opacity-75`}>
              Calculado em: {new Date(score.calculated_at).toLocaleDateString("pt-BR")}
            </p>
          </div>
        </div>

        {/* Disclaimner se preliminar */}
        {isPreliminary && (
          <Alert className="bg-orange-50 border-orange-200">
            <AlertCircle className="h-4 w-4 text-orange-600" />
            <AlertDescription className="text-orange-800">
              ⚠️ <strong>Aviso:</strong> Este score é preliminar pois alguns dados
              críticos ainda estão sendo coletados. O índice será atualizado
              automaticamente conforme novos dados forem disponibilizados.
            </AlertDescription>
          </Alert>
        )}

        {/* Componentes do Score */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
            <p className="text-xs text-blue-600 font-semibold mb-2">COBERTURA</p>
            <p className="text-2xl font-bold text-blue-900">
              {Math.round(score.coverage_score)}%
            </p>
            <p className="text-xs text-blue-700 mt-1">Dados preenchidos</p>
          </div>

          <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
            <p className="text-xs text-purple-600 font-semibold mb-2">QUALIDADE FONTE</p>
            <p className="text-2xl font-bold text-purple-900">
              {Math.round(score.source_quality_score)}
            </p>
            <p className="text-xs text-purple-700 mt-1">Credibilidade</p>
          </div>

          <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-200">
            <p className="text-xs text-emerald-600 font-semibold mb-2">EVIDÊNCIA</p>
            <p className="text-2xl font-bold text-emerald-900">
              {Math.round(score.evidence_score)}
            </p>
            <p className="text-xs text-emerald-700 mt-1">Confirmações</p>
          </div>

          <div className="bg-red-50 p-4 rounded-lg border border-red-200">
            <p className="text-xs text-red-600 font-semibold mb-2">RISCO</p>
            <p className="text-2xl font-bold text-red-900">
              {Math.round(score.integrity_risk_score)}
            </p>
            <p className="text-xs text-red-700 mt-1">Anomalias detectadas</p>
          </div>
        </div>

        {/* Dados adicionais */}
        <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-2">
          <p className="text-xs text-gray-600 font-semibold uppercase">Resumo</p>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-600">Campos críticos faltantes: </span>
              <span className="font-semibold text-gray-900">{score.critical_missing_count}</span>
            </div>
            <div>
              <span className="text-gray-600">Campos parciais: </span>
              <span className="font-semibold text-gray-900">{score.partial_count}</span>
            </div>
          </div>
        </div>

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
                  Detalhes completos do cálculo do índice de legitimidade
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
                  <h4 className="font-semibold mb-2">Qualidade de Fonte</h4>
                  <dl className="space-y-1 ml-4">
                    <div>
                      <dt className="text-gray-600">Score:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.source_quality_breakdown.score.toFixed(0)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Taxa de fontes fracas:</dt>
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
                        {audit.evidence_breakdown.score.toFixed(0)}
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
                  <h4 className="font-semibold mb-2">Risco de Integridade</h4>
                  <dl className="space-y-1 ml-4">
                    <div>
                      <dt className="text-gray-600">Score:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.integrity_risk_breakdown.score.toFixed(0)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Alertas detectados:</dt>
                      <dd className="font-mono text-gray-900">
                        {audit.integrity_risk_breakdown.alert_count}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-600">Densidade de alerta:</dt>
                      <dd className="font-mono text-gray-900">
                        {(audit.integrity_risk_breakdown.alert_density * 100).toFixed(1)}%
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="border-t pt-4">
                  <h4 className="font-semibold mb-2">Resultado Final</h4>
                  <dl className="space-y-1 ml-4">
                    <div>
                      <dt className="text-gray-600">Score final:</dt>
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
            ℹ️ Os dados e scores apresentados são fornecidos "como estão" para fins
            informativos apenas. Não constituem garantia de precisão ou completude.
            Consulte fontes oficiais para informações críticas.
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
