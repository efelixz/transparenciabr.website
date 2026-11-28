import type { RequestHandler } from "express";
import { readEconomySeries } from "../economy/data";
import { readDailyReport, reportEditions } from "../economy/report";
import { runEconomicWorker } from "../economy/worker";
import { economicInputHash, brazilDate } from "../economy/policies";
import { readEconomyNews } from "../economy/news";
import { readMarketDollar } from "../economy/market";
export const getEconomy: RequestHandler = async (req, res, next) => {
  const edition =
    typeof req.query.edition === "string" ? req.query.edition : undefined;
  if (
    req.query.edition !== undefined &&
    (!edition ||
      !/^\d{4}-\d{2}-\d{2}$/.test(edition) ||
      Number.isNaN(Date.parse(`${edition}T12:00:00Z`)) ||
      new Date(`${edition}T12:00:00Z`).toISOString().slice(0, 10) !== edition ||
      edition > brazilDate())
  ) {
    res.status(400).json({ error: "Data de edição inválida." });
    return;
  }
  try {
    const [series, report, editionDates] = await Promise.all([
      readEconomySeries(),
      readDailyReport(edition),
      reportEditions(),
    ]);
    void runEconomicWorker().catch((error) =>
      console.error("[economia] atualização indisponível:", error.message),
    );
    const checks = series
      .flatMap((item) => (item.checkedAt ? [Date.parse(item.checkedAt)] : []))
      .filter(Number.isFinite);
    const lastCheck = checks.length ? Math.min(...checks) : null;
    res.setHeader("Cache-Control", "no-cache");
    res.json({
      series,
      editionDates,
      report,
      reportInputsChanged: Boolean(
        report && report.inputHash !== economicInputHash(series),
      ),
      refreshing: Boolean(globalThis.__economyWorkerRun),
      nextCheck: lastCheck
        ? new Date(Math.max(Date.now(), lastCheck + 3 * 3600000)).toISOString()
        : null,
    });
  } catch (error) {
    next(error);
  }
};

export const getEconomyNews: RequestHandler = async (_req, res, next) => {
  try {
    const items = await readEconomyNews();
    res.setHeader("Cache-Control", "public, max-age=900");
    res.json({ items, source: "GDELT Document API", disclaimer: "Notícias são contexto; indicadores vêm de fontes oficiais." });
  } catch (error) {
    console.error("[economia] contexto jornalístico indisponível", error instanceof Error ? error.message : error);
    res.json({ items: [], source: "GDELT/Google Notícias", disclaimer: "Contexto jornalístico indisponível no momento." });
  }
};

export const getEconomyMarket: RequestHandler = async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json({ quote: await readMarketDollar(), disclaimer: "Cotação indicativa de mercado, sujeita a atraso; não substitui a série oficial do BCB." });
  } catch (error) { next(error); }
};
