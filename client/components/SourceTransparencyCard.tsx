import { safeHref } from "@shared/safe-url";
import { formatDateTimeBR } from "@/lib/format";
import { LegislativeSourceReference } from "@shared/api";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export default function SourceTransparencyCard({
  title = "Transparência da origem",
  source,
  missingFields,
  links,
}: {
  title?: string;
  source: LegislativeSourceReference;
  missingFields?: string[];
  links?: Array<{ label: string; url: string }>;
}) {
  return (
    <Card className="border-border/70 bg-card/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">{title}</div>
          <div className="mt-1 break-words text-sm font-semibold">{source.nome}</div>
        </div>
        <Badge variant="outline">
          {source.origem === "cache" ? `Cache ${source.idadeCacheSegundos}s` : "Origem direta"}
        </Badge>
      </div>

      <div className="space-y-2 text-sm text-muted-foreground">
        <div className="break-all">Endpoint: {source.endpoint}</div>
        <div>Coletado em: {formatDateTimeBR(source.coletadoEm)}</div>
        <div>
          Última atualização na origem:{" "}
          {source.atualizadoEm ? formatDateTimeBR(source.atualizadoEm) : "indisponível"}
        </div>
      </div>

      {missingFields && missingFields.length > 0 ? (
        <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">
          Campos ausentes na fonte oficial: {missingFields.join(", ")}.
        </div>
      ) : null}

      {links && links.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {links.map((link) => (
            <a
              key={link.url}
              href={safeHref(link.url)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-full border border-border px-3.5 py-2 text-xs font-medium text-foreground transition hover:border-primary hover:text-primary"
            >
              {link.label}
            </a>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
