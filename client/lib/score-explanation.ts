/**
 * Explicação pública dos indicadores v2.0.0 (server/scoring).
 * Este módulo NÃO calcula os indicadores oficiais: expõe fórmula, pesos e
 * limitações para exibição. Mudança aqui sem mudança correspondente em
 * server/scoring torna a tela mentirosa.
 *
 * v2: dois indicadores separados — completude da coleta e confirmação.
 * Integridade fora da nota (lista factual). `score_final` é composto legado
 * de compatibilidade, não o destaque público.
 */

export interface ScoreComponents {
  completeness_score: number;
  confirmation_score: number | null;
}

/** Pesos do composto legado score_final (somam 1). Não somam os indicadores na tela. */
export const SCORE_WEIGHTS = [
  { key: "completeness_score", label: "Completude da coleta", weight: 0.5 },
  { key: "confirmation_score", label: "Confirmação do que foi coletado", weight: 0.5 },
] as const;

export const SCORE_CAPS = [
  { condition: "Completude abaixo de 25%", cap: 59 },
  { condition: "Completude abaixo de 40%", cap: 69 },
  { condition: "Completude abaixo de 60%", cap: 79 },
] as const;

export function scoreContributions(components: ScoreComponents) {
  return SCORE_WEIGHTS.map((item) => {
    const value = components[item.key];
    return {
      ...item,
      value,
      points: value === null ? null : Math.round(value * item.weight * 10) / 10,
    };
  });
}

/** Score ausente/não calculado nunca deve virar zero com faixa "baixa". */
export function isScoreCalculated(score: {
  score_label?: string | null;
  last_calculation?: string | null;
  calculated_at?: string | null;
} | null | undefined): boolean {
  if (!score) return false;
  if (score.score_label === "nao_calculado") return false;
  if (score.last_calculation === "nunca") return false;
  return Boolean(score.calculated_at);
}

/** Faixa descreve a completude da coleta, não a pessoa. */
export function scoreBandLabel(band: string | null | undefined): string {
  switch (band) {
    case "alta": return "Coleta mais completa (70–100)";
    case "media": return "Coleta parcial (40–69)";
    case "baixa": return "Coleta inicial (0–39)";
    default: return "Faixa não informada";
  }
}

export const SCORE_LIMITATIONS = [
  "Completude e confirmação medem a coleta de dados sobre o perfil — não medem caráter, legitimidade, culpa ou inocência, e não são recomendação de voto.",
  "Integridade não entra em nenhum indicador: registros relacionados são listados de forma factual, com fonte e data quando registradas. Monitoramento, investigação e condenação são situações distintas; ausência de registro não prova integridade.",
  "A confirmação considera só os campos com dado coletado, cada um uma vez, pela melhor fonte registrada. Campo com dado e sem fonte registrada reduz a confirmação; campo não coletado reduz a completude, não a confirmação.",
  "Os pesos dos campos (ex.: patrimônio e contratos pesam mais que redes sociais) são uma escolha editorial publicada na metodologia, não uma medida objetiva de importância.",
  "Indicadores de comportamento (presença, votações, gastos), quando exibidos, são separados, valem só para o período e a fonte indicados e nunca são somados à completude ou à confirmação.",
  "Sem janela fixa de coleta: é um retrato dos campos coletados até a data do cálculo. Campo não coletado não significa que o fato não exista.",
] as const;
