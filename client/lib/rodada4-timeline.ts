/**
 * Item 16 — Linha do tempo da pessoa (núcleo puro, sem DOM e sem rede).
 *
 * Regras editoriais embutidas no código:
 * - Fato só entra com fonte identificada (nome da fonte obrigatório).
 * - Notícia é camada separada e rotulada (`layer: "noticia"`); nunca vira fato.
 * - Evento sem data válida NÃO é datado por estimativa: vai para `semData`
 *   (lacuna explícita), fora da cronologia ordenada.
 * - Deduplicação por chave estável (tipo + data + título normalizado + fonte),
 *   mantendo a ocorrência com mais detalhe (descrição/url).
 * - Nada aqui busca dado: quem chama injeta registros já coletados das fontes
 *   oficiais (TSE/Câmara/Senado/DataJud) e da camada de notícias.
 */

export type TimelineEventKind =
  | "cargo"
  | "eleicao"
  | "voto"
  | "processo"
  | "noticia"
  | "outro";

export type TimelineLayer = "oficial" | "noticia";

export interface TimelineSource {
  /** Nome da fonte, ex.: "TSE", "Câmara dos Deputados", nome do veículo. */
  name: string;
  url?: string;
  /** Data de coleta/publicação na fonte, quando conhecida (ISO). */
  retrievedAt?: string;
}

export interface TimelineEventInput {
  id?: string;
  kind: TimelineEventKind;
  /** Título factual curto, como consta na fonte. */
  title: string;
  description?: string;
  /** Data do evento (ISO yyyy-mm-dd ou datetime). Ausente/inválida = sem data. */
  date?: string | null;
  /** Fim de período (ex.: mandato), opcional. */
  endDate?: string | null;
  source: TimelineSource;
  /** Status editorial quando aplicável (ex.: monitoramento/julgamento). */
  status?: string;
}

export interface TimelineEvent extends Required<Pick<TimelineEventInput, "kind" | "title" | "source">> {
  id: string;
  layer: TimelineLayer;
  description?: string;
  /** Data normalizada yyyy-mm-dd, ou null quando a fonte não informa. */
  date: string | null;
  endDate: string | null;
  status?: string;
  /** Rótulo pronto para exibição acessível, ex.: "12 de março de 2024". */
  dateLabel: string;
}

export interface TimelineResult {
  /** Eventos com data, ordenados (padrão: mais recente primeiro). */
  events: TimelineEvent[];
  /** Eventos sem data válida na fonte — lacuna explícita, nunca estimados. */
  semData: TimelineEvent[];
  /** Entradas rejeitadas (sem título ou sem fonte) com o motivo. */
  rejected: { input: TimelineEventInput; reason: string }[];
  /** Quantos duplicados foram removidos na deduplicação. */
  duplicatesRemoved: number;
  counts: Record<TimelineLayer, number>;
}

const KIND_LAYER: Record<TimelineEventKind, TimelineLayer> = {
  cargo: "oficial",
  eleicao: "oficial",
  voto: "oficial",
  processo: "oficial",
  noticia: "noticia",
  outro: "oficial",
};

export const TIMELINE_KIND_LABEL: Record<TimelineEventKind, string> = {
  cargo: "Cargo",
  eleicao: "Eleição",
  voto: "Voto",
  processo: "Processo",
  noticia: "Notícia (camada separada)",
  outro: "Registro",
};

/** Normaliza para yyyy-mm-dd apenas se for data real; senão null. */
export function normalizeTimelineDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(m) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

const DATE_FMT = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function timelineDateLabel(date: string | null, endDate?: string | null): string {
  if (!date) return "Data não informada pela fonte";
  const start = DATE_FMT.format(new Date(`${date}T00:00:00Z`));
  if (endDate && endDate !== date) {
    return `${start} a ${DATE_FMT.format(new Date(`${endDate}T00:00:00Z`))}`;
  }
  return start;
}

function normalizeKeyPart(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function timelineDedupeKey(event: {
  kind: TimelineEventKind;
  date: string | null;
  title: string;
  source: TimelineSource;
}): string {
  return [
    event.kind,
    event.date ?? "sem-data",
    normalizeKeyPart(event.title),
    normalizeKeyPart(event.source.name),
  ].join("|");
}

function detailScore(event: TimelineEvent): number {
  return (event.description ? 2 : 0) + (event.source.url ? 1 : 0) + (event.endDate ? 1 : 0);
}

export interface BuildTimelineOptions {
  order?: "desc" | "asc";
  /** Se false, notícias ficam fora de `events` (continuam contadas). Padrão true. */
  includeNews?: boolean;
}

export function buildTimeline(
  inputs: TimelineEventInput[],
  options: BuildTimelineOptions = {},
): TimelineResult {
  const order = options.order ?? "desc";
  const includeNews = options.includeNews ?? true;
  const rejected: TimelineResult["rejected"] = [];
  const byKey = new Map<string, TimelineEvent>();
  let duplicatesRemoved = 0;

  for (const input of inputs) {
    const title = input.title?.trim();
    const sourceName = input.source?.name?.trim();
    if (!title) {
      rejected.push({ input, reason: "sem título" });
      continue;
    }
    if (!sourceName) {
      rejected.push({ input, reason: "sem fonte identificada — fato sem fonte não entra" });
      continue;
    }
    const date = normalizeTimelineDate(input.date);
    const endDate = normalizeTimelineDate(input.endDate);
    const event: TimelineEvent = {
      id: input.id?.trim() || timelineDedupeKey({ kind: input.kind, date, title, source: input.source }),
      kind: input.kind,
      layer: KIND_LAYER[input.kind],
      title,
      description: input.description?.trim() || undefined,
      date,
      endDate: endDate && date && endDate >= date ? endDate : null,
      status: input.status?.trim() || undefined,
      source: { ...input.source, name: sourceName },
      dateLabel: timelineDateLabel(date, endDate && date && endDate >= date ? endDate : null),
    };
    const key = timelineDedupeKey(event);
    const existing = byKey.get(key);
    if (existing) {
      duplicatesRemoved += 1;
      if (detailScore(event) > detailScore(existing)) byKey.set(key, event);
    } else {
      byKey.set(key, event);
    }
  }

  const all = [...byKey.values()];
  const counts: Record<TimelineLayer, number> = {
    oficial: all.filter((e) => e.layer === "oficial").length,
    noticia: all.filter((e) => e.layer === "noticia").length,
  };
  const visible = includeNews ? all : all.filter((e) => e.layer !== "noticia");
  const direction = order === "desc" ? -1 : 1;
  const events = visible
    .filter((e) => e.date !== null)
    .sort((a, b) => {
      const byDate = direction * (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : 0);
      if (byDate !== 0) return byDate;
      // Desempate estável e determinístico: oficial antes de notícia, depois título.
      if (a.layer !== b.layer) return a.layer === "oficial" ? -1 : 1;
      return a.title.localeCompare(b.title, "pt-BR");
    });
  const semData = visible
    .filter((e) => e.date === null)
    .sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));

  return { events, semData, rejected, duplicatesRemoved, counts };
}
