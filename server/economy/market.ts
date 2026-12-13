import { officialRequest } from "../postgres/officialRequest";

export type MarketQuote = {
  symbol: string;
  value: number;
  currency: "BRL";
  observedAt: string;
  source: "Yahoo Finance";
  delayed: boolean;
};

export async function readMarketDollar(): Promise<MarketQuote> {
  const response = await officialRequest("https://query1.finance.yahoo.com/v8/finance/chart/USDBRL=X?range=1d&interval=1m", {
    headers: { Accept: "application/json", "User-Agent": "TransparenciaBR/1.0" },
    signal: AbortSignal.timeout(12000),
  }, { attempts: 1, maxBytes: 1024 * 1024 });
  if (!response.ok) throw new Error(`Cotação de mercado indisponível (HTTP ${response.status})`);
  const data = (await response.json()) as any;
  const meta = data.chart?.result?.[0]?.meta;
  const value = Number(meta?.regularMarketPrice ?? meta?.previousClose);
  const timestamp = Number(meta?.regularMarketTime) * 1000;
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(timestamp)) throw new Error("Cotação de mercado inválida");
  return { symbol: "USD/BRL", value, currency: "BRL", observedAt: new Date(timestamp).toISOString(), source: "Yahoo Finance", delayed: true };
}
