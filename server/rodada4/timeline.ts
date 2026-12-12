/**
 * Item 16 — Adaptador servidor da linha do tempo.
 * O núcleo puro vive em client/lib/rodada4-timeline.ts (uma implementação só,
 * usada pelo componente e por este adaptador). Aqui só mapeamos os blocos que
 * a ficha já coleta para eventos — sem buscar dado novo e sem inventar data.
 * Campo ausente na fonte vira lacuna listada em `gaps`, nunca estimativa.
 */
export * from "../../client/lib/rodada4-timeline";
import {
  buildTimeline,
  type TimelineEventInput,
  type TimelineResult,
} from "../../client/lib/rodada4-timeline";

export interface PersonTimelineBlocks {
  cargos?: { title: string; startDate?: string | null; endDate?: string | null; sourceName: string; sourceUrl?: string }[];
  eleicoes?: { title: string; date?: string | null; sourceName: string; sourceUrl?: string }[];
  votosMarcantes?: { matterLabel: string; vote: string; date?: string | null; sourceName: string; sourceUrl?: string }[];
  processos?: { title: string; date?: string | null; status?: string; sourceName: string; sourceUrl?: string }[];
  noticias?: { title: string; publishedAt?: string | null; vehicle: string; url?: string }[];
}

export interface PersonTimeline extends TimelineResult {
  /** Blocos sem nenhum registro coletado — lacuna explícita para a UI. */
  gaps: string[];
}

export function buildPersonTimeline(blocks: PersonTimelineBlocks): PersonTimeline {
  const inputs: TimelineEventInput[] = [];
  const gaps: string[] = [];

  const push = (
    label: string,
    items: unknown[] | undefined,
    map: () => TimelineEventInput[],
  ) => {
    if (!items?.length) gaps.push(label);
    else inputs.push(...map());
  };

  push("cargos", blocks.cargos, () =>
    blocks.cargos!.map((c) => ({
      kind: "cargo", title: c.title, date: c.startDate, endDate: c.endDate,
      source: { name: c.sourceName, url: c.sourceUrl },
    })),
  );
  push("eleições", blocks.eleicoes, () =>
    blocks.eleicoes!.map((e) => ({
      kind: "eleicao", title: e.title, date: e.date,
      source: { name: e.sourceName, url: e.sourceUrl },
    })),
  );
  push("votos marcantes", blocks.votosMarcantes, () =>
    blocks.votosMarcantes!.map((v) => ({
      kind: "voto", title: `Votou ${v.vote} — ${v.matterLabel}`, date: v.date,
      source: { name: v.sourceName, url: v.sourceUrl },
    })),
  );
  push("processos", blocks.processos, () =>
    blocks.processos!.map((p) => ({
      kind: "processo", title: p.title, date: p.date, status: p.status,
      description: p.status
        ? `Status na fonte: ${p.status}. Monitoramento/investigação não é condenação.`
        : undefined,
      source: { name: p.sourceName, url: p.sourceUrl },
    })),
  );
  push("notícias", blocks.noticias, () =>
    blocks.noticias!.map((n) => ({
      kind: "noticia", title: n.title, date: n.publishedAt,
      source: { name: n.vehicle, url: n.url },
    })),
  );

  return { ...buildTimeline(inputs), gaps };
}
