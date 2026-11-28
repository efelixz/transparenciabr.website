export type EconomyPoint = { period: string; label: string; value: number };
export type EconomySeries = {
  id: string;
  label: string;
  shortLabel: string;
  unit: "percent" | "brl" | "million-brl";
  frequency: "daily" | "monthly" | "quarterly" | "rolling-quarter";
  points: EconomyPoint[];
  source: { name: string; url: string; method: string };
  description: string;
  impact: string;
  limits: string;
  comparison: string;
  collectedAt: string | null;
  checkedAt: string | null;
  lastError: string | null;
  isStale: boolean;
  staleAfterHours: number;
  publicationDate: null;
};
export type PolicyProposal = {
  id: string;
  title: string;
  action: string;
  why: string;
  evidenceIds: string[];
  authority: string;
  cost: string;
  risks: string[];
  alternative: string;
  metrics: string[];
  horizon: string;
  distribution: string;
  missingEvidence: string[];
};
export type EconomyReport = {
  date: string;
  generatedAt: string;
  mode: "generative" | "rules";
  model: string | null;
  providerStatus: string;
  methodVersion: string;
  inputHash: string;
  summary: string;
  proposals: PolicyProposal[];
  limitations: string[];
  references: Array<{ title: string; url: string }>;
  inputs: EconomySeries[];
};
export type EconomyResponse = {
  series: EconomySeries[];
  editionDates?: string[];
  report: EconomyReport | null;
  reportInputsChanged: boolean;
  refreshing: boolean;
  nextCheck: string | null;
};
export function formatEconomyValue(value: number, unit: EconomySeries["unit"]) {
  if (!Number.isFinite(value)) return "Não disponível";
  if (unit === "million-brl")
    return `R$ ${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 1000000)} tri`;
  if (unit === "brl")
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    }).format(value);
  return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}%`;
}
export function economyChange(
  series: EconomySeries,
): { value: number; unit: string } | null {
  const points = series.points;
  if (points.length < 2) return null;
  const last = points[points.length - 1].value;
  const prior = points[points.length - 2].value;
  if (series.unit === "percent") return { value: last - prior, unit: "p.p." };
  if (!prior) return null;
  return { value: ((last - prior) / Math.abs(prior)) * 100, unit: "%" };
}
