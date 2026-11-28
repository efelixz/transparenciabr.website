// Compatibility exports for existing jobs and the home page.
import { refreshEconomy } from "./economy/data";
import { scheduleEconomicWorker } from "./economy/worker";
export const refreshIndicatorsIfNeeded = refreshEconomy;
export const atualizarIndicadoresExternos = refreshEconomy;
export const scheduleIndicatorRefresh = scheduleEconomicWorker;
