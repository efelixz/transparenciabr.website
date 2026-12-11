import "dotenv/config";
import { runEconomicWorker } from "./worker";
import { readEconomySeries } from "./data";
import { readDailyReport } from "./report";
import { closePgPool } from "../postgres/client";
import fs from "node:fs/promises";
runEconomicWorker(true, process.argv.includes("--force-ai"))
  .then(async () => {
    const series = await readEconomySeries();
    const report = await readDailyReport();
    const result = {
      series: series.map((item) => ({
        id: item.id,
        points: item.points.length,
        latest: item.points[item.points.length - 1],
        error: item.lastError,
      })),
      report: report
        ? {
            date: report.date,
            mode: report.mode,
            status: report.providerStatus,
            model: report.model,
          }
        : null,
    };
    if (process.env.NODE_ENV !== "production") {
      await fs.mkdir("reports", { recursive: true });
      await fs.writeFile(
        "reports/economia-coleta.json",
        JSON.stringify(result, null, 2),
      );
    }
    console.log(JSON.stringify(result));
  })
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(closePgPool);
