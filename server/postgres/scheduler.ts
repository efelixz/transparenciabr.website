import "dotenv/config";
import cron from "node-cron";
import { exec } from "child_process";
import { promisify } from "util";
import { getPgPool } from "./client";

const execAsync = promisify(exec);

/**
 * Orquestrador de Jobs Automáticos (Fase 1 - Roadmap)
 * Mantém os dados de Políticos, Patrimônio e Doações atualizados.
 */

async function runJob(name: string, command: string) {
  console.log(`[JOB] [${new Date().toISOString()}] Iniciando: ${name}...`);
  try {
    const { stdout, stderr } = await execAsync(command);
    if (stdout) console.log(`[JOB] [${name}] STDOUT: ${stdout}`);
    if (stderr) console.error(`[JOB] [${name}] STDERR: ${stderr}`);
    console.log(`[JOB] [${name}] Finalizado com sucesso.`);
  } catch (error) {
    console.error(`[JOB] [${name}] FALHA CRÍTICA:`, error);
  }
}

// 1. TSE Patrimônio (Diário às 02:00)
cron.schedule("0 2 * * *", () => {
  runJob("TSE_ASSETS", "npx tsx server/postgres/importTseAssets.ts 2024");
});

// 2. TSE Doações (Diário às 03:00)
cron.schedule("0 3 * * *", () => {
  runJob("TSE_DONATIONS", "npx tsx server/postgres/importTseDonations.ts 2024");
});

// 3. CGU Sanções (Semanal - Domingo às 04:00)
cron.schedule("0 4 * * 0", () => {
  runJob("CGU_SANCTIONS", "npx tsx server/postgres/importCguData.ts");
});

// 4. Legislativo Federal (A cada 12 horas)
cron.schedule("0 */12 * * *", () => {
  runJob("FED_LEGISLATION", "npx tsx server/postgres/importFederalLegislative.ts");
});

// 5. PNCP Contratos (Diário às 05:00)
cron.schedule("0 5 * * *", () => {
  runJob("PNCP_CONTRACTS", "npx tsx server/postgres/importPncpData.ts");
});

// 6. DataJud CNJ Judicial (Semanal - Sábados às 01:00)
cron.schedule("0 1 * * 6", () => {
  runJob("DATAJUD_CNJ", "npx tsx server/postgres/importDataJud.ts");
});

// 7. News/Noticias (A cada 6 horas)
cron.schedule("0 */6 * * *", () => {
  runJob("NEWS_MONITOR", "npx tsx server/postgres/importNewsData.ts");
});

// 8. Empresas/QSAs (Semanal - Segundas às 04:00)
cron.schedule("0 4 * * 1", () => {
  runJob("COMPANY_QSA", "npx tsx server/postgres/importCompanyData.ts");
});

// 9. Escândalos/Dossiês (A cada 8 horas)
cron.schedule("0 */8 * * *", () => {
  runJob("SCANDAL_INGESTION", "npx tsx server/pipeline/runScandalIngestion.ts");
});

console.log("[SCHEDULER] Orquestrador de jobs TransBrasil iniciado.");

// Teste inicial (opcional - rodar em dev)
if (process.env.NODE_ENV === "development") {
  console.log("[SCHEDULER] Rodando job de sanções CGU em modo dev...");
  // runJob("CGU_SANCTIONS_DEV", "npx tsx server/postgres/importCguData.ts");
}
