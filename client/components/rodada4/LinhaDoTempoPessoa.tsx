import { safeHref } from "@shared/safe-url";
import { useMemo, useState } from "react";
import {
  TIMELINE_KIND_LABEL,
  type TimelineEvent,
  type TimelineLayer,
} from "@/lib/rodada4-timeline";
import { FOCUS_VISIBLE_CLASS } from "@/lib/rodada4-a11y";

/**
 * Item 16 — Linha do tempo acessível.
 * - Lista ordenada (<ol>) com <time dateTime>, fonte por evento e filtro por
 *   camada com aria-pressed. Notícia é rotulada como camada separada.
 * - Eventos sem data ficam em seção própria de lacuna, fora da cronologia.
 */
export interface LinhaDoTempoPessoaProps {
  events: TimelineEvent[];
  semData?: TimelineEvent[];
  gaps?: string[];
  title?: string;
}

type Filter = "tudo" | TimelineLayer;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "tudo", label: "Tudo" },
  { id: "oficial", label: "Só fontes oficiais" },
  { id: "noticia", label: "Só notícias" },
];

function EventItem({ event }: { event: TimelineEvent }) {
  return (
    <li className="relative border-l border-border pl-6 pb-6 last:pb-0">
      <span
        aria-hidden
        className={`absolute -left-1.5 top-1.5 h-3 w-3 rounded-full ${
          event.layer === "noticia" ? "bg-muted-foreground" : "bg-primary"
        }`}
      />
      <p className="text-sm text-muted-foreground">
        {event.date ? (
          <time dateTime={event.date}>{event.dateLabel}</time>
        ) : (
          event.dateLabel
        )}{" "}
        · {TIMELINE_KIND_LABEL[event.kind]}
        {event.status ? ` · Status na fonte: ${event.status}` : ""}
      </p>
      <p className="mt-1 font-medium text-foreground">{event.title}</p>
      {event.description ? (
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{event.description}</p>
      ) : null}
      <p className="mt-1 text-sm text-muted-foreground">
        Fonte:{" "}
        {event.source.url ? (
          <a
            href={safeHref(event.source.url)}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex min-h-11 items-center rounded-md text-primary underline ${FOCUS_VISIBLE_CLASS}`}
          >
            {event.source.name}
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        ) : (
          event.source.name
        )}
      </p>
    </li>
  );
}

export default function LinhaDoTempoPessoa({
  events,
  semData = [],
  gaps = [],
  title = "Linha do tempo",
}: LinhaDoTempoPessoaProps) {
  const [filter, setFilter] = useState<Filter>("tudo");
  const visible = useMemo(
    () => (filter === "tudo" ? events : events.filter((e) => e.layer === filter)),
    [events, filter],
  );
  const visibleSemData = filter === "tudo" ? semData : semData.filter((e) => e.layer === filter);

  return (
    <section aria-labelledby="linha-do-tempo-heading" className="rounded-2xl border border-border/60 p-6">
      <h2 id="linha-do-tempo-heading" className="text-xl font-semibold">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Cargos, eleições, votos e processos vêm de fontes oficiais. Notícias são uma camada
        separada e rotulada — reportagem não é fato confirmado.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar linha do tempo por camada">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium ${FOCUS_VISIBLE_CLASS} ${
              filter === item.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length > 0 ? (
        <ol className="mt-6" aria-label="Eventos em ordem cronológica, do mais recente ao mais antigo">
          {visible.map((event) => (
            <EventItem key={event.id} event={event} />
          ))}
        </ol>
      ) : (
        <p role="status" className="mt-6 text-sm text-muted-foreground">
          Nenhum evento com data nesta camada nas fontes coletadas até agora. Isso é lacuna de
          coleta, não prova de que nada aconteceu.
        </p>
      )}

      {visibleSemData.length > 0 ? (
        <div className="mt-8">
          <h3 className="font-semibold">Sem data informada pela fonte</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Estes registros existem na fonte, mas sem data — por isso ficam fora da cronologia,
            sem data estimada.
          </p>
          <ul className="mt-4">
            {visibleSemData.map((event) => (
              <EventItem key={event.id} event={event} />
            ))}
          </ul>
        </div>
      ) : null}

      {gaps.length > 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          Ainda sem registros coletados nesta ficha: {gaps.join(", ")}.
        </p>
      ) : null}
    </section>
  );
}
