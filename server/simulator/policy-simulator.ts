/**
 * Simulador de recuperação de desvios. É uma projeção aritmética com premissas
 * informadas pelo usuário. Não é previsão, não tem base estatística e não avalia
 * a probabilidade de um desvio ser recuperado.
 */
export interface SimulationInput {
  annualDeviationBrl: number;
  recoveryRatePct: number;
  implementationCostBrl: number;
  years: number;
  annualGrowthPct: number;
  /** Contraindicação: parcela da taxa perdida por resistência institucional (0 a 100). */
  institutionalResistancePct?: number;
  /** Contraindicação: custo operacional anual de manter a medida (R$). */
  annualComplianceCostBrl?: number;
}

export interface SimulationYear {
  year: number;
  recoveredBrl: number;
  cumulativeRecoveredBrl: number;
  netBrl: number;
}

export interface SimulationScenario {
  label: string;
  recoveryRatePct: number;
  paybackYear: number | null;
  totalNetBrl: number;
  years: SimulationYear[];
}

export interface SimulationResult {
  scenarios: SimulationScenario[];
  disclaimer: string;
}

export const SIMULATION_DISCLAIMER =
  "Projeção aritmética com as premissas informadas. Os cenários variam a taxa de recuperação e não representam probabilidades. Não é uma previsão de resultado.";

export function simulatePolicy(input: SimulationInput): SimulationResult {
  assertFinite(input.annualDeviationBrl, "annualDeviationBrl", 0, 1e12);
  assertFinite(input.recoveryRatePct, "recoveryRatePct", 0, 100);
  assertFinite(input.implementationCostBrl, "implementationCostBrl", 0, 1e12);
  assertFinite(input.years, "years", 1, 10);
  assertFinite(input.annualGrowthPct, "annualGrowthPct", -50, 100);
  const resistance = input.institutionalResistancePct ?? 0;
  const complianceCost = input.annualComplianceCostBrl ?? 0;
  assertFinite(resistance, "institutionalResistancePct", 0, 100);
  assertFinite(complianceCost, "annualComplianceCostBrl", 0, 1e12);

  const sensitivity: Array<{ label: string; factor: number }> = [
    { label: "Conservador", factor: 0.5 },
    { label: "Base", factor: 1 },
    { label: "Otimista", factor: 1.25 },
  ];

  const scenarios = sensitivity.map(({ label, factor }) => {
    const rate = Math.min(100, input.recoveryRatePct * factor) * (1 - resistance / 100);
    let cumulative = 0;
    let paybackYear: number | null = null;
    const years: SimulationYear[] = [];
    for (let year = 1; year <= Math.round(input.years); year += 1) {
      const recovered = input.annualDeviationBrl * (rate / 100) * Math.pow(1 + input.annualGrowthPct / 100, year - 1);
      cumulative += recovered - complianceCost;
      const net = cumulative - input.implementationCostBrl;
      if (paybackYear === null && net >= 0) paybackYear = year;
      years.push({
        year,
        recoveredBrl: round2(recovered),
        cumulativeRecoveredBrl: round2(cumulative),
        netBrl: round2(net),
      });
    }
    const last = years[years.length - 1];
    return { label, recoveryRatePct: round2(rate), paybackYear, totalNetBrl: last.netBrl, years };
  });

  return { scenarios, disclaimer: SIMULATION_DISCLAIMER };
}

function assertFinite(value: number, name: string, min: number, max: number) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} deve estar entre ${min} e ${max}.`);
  }
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}
