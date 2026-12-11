/**
 * Teto remuneratório do funcionalismo (art. 37, XI, da Constituição).
 *
 * Valor de referência: subsídio mensal bruto dos Ministros do STF, R$ 46.366,19,
 * conforme notícias do STF e cartilha CNJ/CNMP consultadas em 2026. Confirme no
 * Diário Oficial antes de publicar qualquer conclusão e atualize esta constante
 * quando houver reajuste.
 */
export const CEILING_CENTS = 4_636_619;
export const CEILING_REFERENCE = "Subsídio dos Ministros do STF (art. 37, XI, CF/88), R$ 46.366,19";

export type RemunerationStatus = "dentro_do_teto" | "acima_do_teto";

export interface RemunerationEvaluation {
  grossCents: number;
  indemnityCents: number;
  totalCents: number;
  ceilingCents: number;
  excessCents: number;
  status: RemunerationStatus;
  caveat: string;
}

export const TRIAGE_CAVEAT =
  "Alerta de triagem. Se uma verba entra ou não no teto depende de regra legal específica. Antes de concluir, verifique a base legal de cada verba e o vínculo do cargo.";

/** Compara a remuneração total (bruta + indenizações informadas) com o teto. Valores em centavos. */
export function evaluateRemuneration(input: { grossCents: number; indemnityCents?: number }, ceilingCents = CEILING_CENTS): RemunerationEvaluation {
  const gross = requireNonNegativeInteger(input.grossCents, "grossCents");
  const indemnity = requireNonNegativeInteger(input.indemnityCents ?? 0, "indemnityCents");
  const total = gross + indemnity;
  const excess = Math.max(0, total - ceilingCents);
  return {
    grossCents: gross,
    indemnityCents: indemnity,
    totalCents: total,
    ceilingCents,
    excessCents: excess,
    status: excess > 0 ? "acima_do_teto" : "dentro_do_teto",
    caveat: TRIAGE_CAVEAT,
  };
}

function requireNonNegativeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} deve ser um inteiro não negativo em centavos.`);
  return value;
}
