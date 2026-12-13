import type { EconomySeries } from "../../shared/economy";
import { economyChange, formatEconomyValue } from "../../shared/economy";
import { getPgPool } from "../postgres/client";
import { bumpCacheNamespaceVersion } from "../cache/redis";
import { officialRequest } from "../postgres/officialRequest";
import {
  DEFINITIONS,
  parseOfficialPoints,
  REFRESH_MS,
  sourceUrlFor,
  observedPoints,
} from "./sources";
declare global {
  var __economyDataRefresh: Promise<EconomyRefreshSummary> | undefined;
}

/** Contagens reais da rodada (para import_reports); nunca estimadas. */
export type EconomyRefreshSummary = {
  /** Séries cuja fonte foi consultada nesta rodada. */
  seriesChecked: number;
  /** Séries gravadas com ponto novo da fonte oficial. */
  seriesUpdated: number;
  /** Séries cuja fonte falhou (valor anterior preservado, erro registrado). */
  seriesFailed: number;
  /** true quando nada foi consultado: tudo dentro da janela de frescor. */
  skippedFresh: boolean;
};
export async function readEconomySeries(): Promise<EconomySeries[]> {
  const result = await getPgPool().query(
    "SELECT label,metadata_json FROM indicadores_economicos",
  );
  const rows = new Map(
    result.rows.map((row) => [row.label, row.metadata_json]),
  );
  return DEFINITIONS.map((def) => {
    const { legacy, kind, ...definition } = def;
    const stored = rows.get(legacy) as Partial<EconomySeries> | undefined;
    const valid = stored?.id === def.id;
    return {
      ...definition,
      source: valid && stored.source ? stored.source : definition.source,
      points:
        valid && Array.isArray(stored.points)
          ? observedPoints(def, stored.points)
          : [],
      collectedAt: valid ? stored.collectedAt || null : null,
      checkedAt: valid ? stored.checkedAt || null : null,
      lastError: valid ? stored.lastError || null : null,
      publicationDate: null,
      isStale:
        !valid ||
        !stored.collectedAt ||
        !Number.isFinite(Date.parse(stored.collectedAt)) ||
        Date.now() - Date.parse(stored.collectedAt) >
          def.staleAfterHours * 3600000,
    };
  });
}
async function refresh(force = false): Promise<EconomyRefreshSummary> {
  const current = await readEconomySeries();
  if (
    !force &&
    current.every(
      (series) =>
        series.checkedAt &&
        Date.now() - Date.parse(series.checkedAt) < REFRESH_MS,
    )
  )
    return { seriesChecked: 0, seriesUpdated: 0, seriesFailed: 0, skippedFresh: true };
  let seriesUpdated = 0;
  let seriesFailed = 0;
  await Promise.all(
    DEFINITIONS.map(async (def) => {
      const old = current.find((series) => series.id === def.id)!;
      const checkedAt = new Date().toISOString();
      try {
        const sourceUrl = sourceUrlFor(def);
        const response = await officialRequest(sourceUrl, {
          signal: AbortSignal.timeout(15000),
          headers: { Accept: "application/json" },
        }, { attempts: 1, maxBytes: 5 * 1024 * 1024 });
        if (!response.ok) throw new Error(`Fonte HTTP ${response.status}`);
        const points = parseOfficialPoints(def, await response.json());
        const { legacy, kind, ...definition } = def;
        const series: EconomySeries = {
          ...definition,
          source: { ...definition.source, url: sourceUrl },
          points,
          collectedAt: checkedAt,
          checkedAt,
          lastError: null,
          isStale: false,
          publicationDate: null,
        };
        const last = points[points.length - 1];
        const change = economyChange(series);
        const variation = change
          ? `${change.value > 0 ? "+" : ""}${change.value.toLocaleString("pt-BR", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} ${change.unit}`
          : null;
        await getPgPool().query(
          `INSERT INTO indicadores_economicos(label,atual,ano,cinco,variacao,grafico,explicacao,impacto,previsao,previsao_detalhada,alerta,fonte_nome,fonte_link,fonte_calculo,fonte_tratamento,detalhe,atualizado_em,metadata_json) VALUES($1,$2,NULL,NULL,$3,$4,$5,$6,$7,$8,NULL,$9,$10,$11,$12,$13,$14,$15::jsonb) ON CONFLICT(label) DO UPDATE SET atual=excluded.atual,ano=NULL,cinco=NULL,variacao=excluded.variacao,grafico=excluded.grafico,explicacao=excluded.explicacao,impacto=excluded.impacto,previsao=excluded.previsao,previsao_detalhada=excluded.previsao_detalhada,alerta=NULL,fonte_nome=excluded.fonte_nome,fonte_link=excluded.fonte_link,fonte_calculo=excluded.fonte_calculo,fonte_tratamento=excluded.fonte_tratamento,detalhe=excluded.detalhe,atualizado_em=excluded.atualizado_em,metadata_json=excluded.metadata_json`,
          [
            legacy,
            formatEconomyValue(last.value, def.unit),
            variation,
            JSON.stringify(points.map((point) => point.value)),
            def.description,
            def.impact,
            "Observação oficial; sem previsão automática",
            `Período: ${last.label}. ${def.limits}`,
            def.source.name,
            sourceUrl,
            def.source.method,
            def.comparison,
            def.limits,
            checkedAt,
            JSON.stringify(series),
          ],
        );
        seriesUpdated += 1;
      } catch (error) {
        seriesFailed += 1;
        const failure = {
          ...old,
          checkedAt,
          lastError:
            error instanceof Error ? error.message : "Fonte indisponível",
        };
        await getPgPool().query(
          `INSERT INTO indicadores_economicos(label,metadata_json) VALUES($1,$2::jsonb) ON CONFLICT(label) DO UPDATE SET metadata_json=excluded.metadata_json`,
          [def.legacy, JSON.stringify(failure)],
        );
      }
    }),
  );
  await bumpCacheNamespaceVersion("indicadores");
  return {
    seriesChecked: seriesUpdated + seriesFailed,
    seriesUpdated,
    seriesFailed,
    skippedFresh: false,
  };
}
export function refreshEconomy(force = false) {
  if (!globalThis.__economyDataRefresh)
    globalThis.__economyDataRefresh = refresh(force).finally(() => {
      globalThis.__economyDataRefresh = undefined;
    });
  return globalThis.__economyDataRefresh;
}
