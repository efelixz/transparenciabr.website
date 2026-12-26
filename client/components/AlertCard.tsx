import { AlertCircle, AlertTriangle, Info } from "lucide-react";

export type AlertSeverity = "critical" | "medium" | "info";

interface AlertCardProps {
  id: string;
  title: string;
  description: string;
  region: string;
  time: string;
  severity: AlertSeverity;
}

const severityConfig = {
  critical: {
    bgColor: "bg-red-900/20 hover:bg-red-900/30",
    borderColor: "border-red-500/30",
    textColor: "text-red-400",
    icon: AlertTriangle,
    badge: "🔴 Crítico",
    badgeBg: "bg-red-500/20",
  },
  medium: {
    bgColor: "bg-orange-900/20 hover:bg-orange-900/30",
    borderColor: "border-orange-500/30",
    textColor: "text-orange-400",
    icon: AlertCircle,
    badge: "🟡 Médio",
    badgeBg: "bg-orange-500/20",
  },
  info: {
    bgColor: "bg-blue-900/20 hover:bg-blue-900/30",
    borderColor: "border-blue-500/30",
    textColor: "text-blue-400",
    icon: Info,
    badge: "🔵 Informativo",
    badgeBg: "bg-blue-500/20",
  },
};

export default function AlertCard({
  title,
  description,
  region,
  time,
  severity,
}: AlertCardProps) {
  const config = severityConfig[severity];
  const IconComponent = config.icon;

  return (
    <div
      className={`flex-shrink-0 w-full md:w-80 p-4 rounded-lg border ${config.borderColor} ${config.bgColor} transition-all duration-200 cursor-pointer hover:shadow-lg`}
    >
      <div className="flex items-start gap-3">
        <IconComponent className={`h-5 w-5 mt-1 flex-shrink-0 ${config.textColor}`} />
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-foreground text-sm md:text-base truncate">
            {title}
          </h3>
          <p className="text-muted-foreground text-xs md:text-sm mt-1 line-clamp-1">
            {description}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-muted-foreground">
              <span>{region}</span>
              <span className="mx-2">•</span>
              <span>{time}</span>
            </div>
            <span className={`text-xs px-2 py-1 rounded whitespace-nowrap ${config.badgeBg} ${config.textColor}`}>
              {config.badge}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
