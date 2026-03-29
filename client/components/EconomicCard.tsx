import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface EconomicCardProps {
  label: string;
  value: string;
  change: number;
  unit?: string;
  icon: React.ReactNode;
}

export default function EconomicCard({
  label,
  value,
  change,
  unit = "%",
  icon,
}: EconomicCardProps) {
  const isPositive = change > 0;
  const isNeutral = change === 0;
  const statusColor = isPositive
    ? "text-status-positive"
    : isNeutral
      ? "text-status-neutral"
      : "text-status-negative";

  return (
    <div className="bg-card border border-border rounded-lg p-4 md:p-6 hover:border-primary/50 transition-colors">
      <div className="flex items-center justify-between mb-3">
        <span className="text-muted-foreground text-xs md:text-sm uppercase tracking-wide">
          {label}
        </span>
        <div className="text-2xl md:text-3xl">{icon}</div>
      </div>

      <div className="flex items-baseline justify-between">
        <h3 className="text-3xl md:text-4xl font-bold text-foreground">
          {value}
          <span className="text-lg md:text-xl text-muted-foreground ml-1">
            {unit}
          </span>
        </h3>
      </div>

      <div className={`flex items-center gap-1 mt-3 ${statusColor}`}>
        {isPositive && <TrendingUp className="h-4 w-4" />}
        {isNeutral && <Minus className="h-4 w-4" />}
        {change < 0 && <TrendingDown className="h-4 w-4" />}
        <span className="text-sm font-semibold">
          {isPositive ? "+" : ""}
          {change}
          {unit}
        </span>
      </div>
    </div>
  );
}
