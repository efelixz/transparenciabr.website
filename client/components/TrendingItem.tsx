import { TrendingUp, Zap } from "lucide-react";

interface TrendingItemProps {
  rank: number;
  title: string;
  subtitle: string;
  type: "político" | "votação" | "region";
  region?: string;
  badge?: "Subindo" | "Explodindo";
}

export default function TrendingItem({
  rank,
  title,
  subtitle,
  type,
  region,
  badge,
}: TrendingItemProps) {
  const typeEmoji = {
    político: "👤",
    votação: "🗳️",
    region: "📍",
  };

  return (
    <div className="group cursor-pointer py-4 border-b border-border/30 hover:bg-secondary/50 px-4 md:px-0 rounded-lg transition-colors">
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap sm:gap-4">
        {/* Ranking Number */}
        <div className="text-3xl font-bold text-muted-foreground flex-shrink-0">
          {String(rank).padStart(2, "0")}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-foreground text-sm md:text-base group-hover:text-primary transition">
            {title}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs md:text-sm text-muted-foreground">
            <span>{typeEmoji[type]}</span>
            <span>{subtitle}</span>
            {region && (
              <>
                <span>•</span>
                <span>{region}</span>
              </>
            )}
          </div>
        </div>

        {/* Badge */}
        {badge && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {badge === "Subindo" ? (
              <div className="flex items-center gap-1 text-status-positive bg-status-positive/20 px-3 py-1 rounded-full">
                <TrendingUp className="h-3 w-3" />
                <span className="text-xs font-medium">{badge}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-orange-400 bg-orange-500/20 px-3 py-1 rounded-full">
                <Zap className="h-3 w-3" />
                <span className="text-xs font-medium">{badge}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
