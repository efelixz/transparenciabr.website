import "dotenv/config";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { closePgPool } from "./client";
import { saveAssemblySnapshot } from "./assemblyPersistence";
import { importAleam } from "./saplAssembly";
import { ALMG_BASE, normalizeAlmgDeputy, parseAlmgList } from "./almg";
import { closeRedisClient } from "../cache/redis";
import { officialRequest } from "./officialRequest";

async function getOfficialJson(url: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await officialRequest(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) }, { attempts: 1, maxBytes: 10 * 1024 * 1024 });
      if (!response.ok) {
        if ((response.status === 429 || response.status >= 500) && attempt < 2) { await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1))); continue; }
        throw new Error(`ALMG respondeu HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) { if (attempt >= 2) throw error; await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1))); }
  }
}

export async function importAlmg() {
  const sourceUrl = `${ALMG_BASE}/deputados/em_exercicio?formato=json`;
  const members = parseAlmgList(await getOfficialJson(sourceUrl));
  const normalized: Array<ReturnType<typeof normalizeAlmgDeputy>> = [];
  for (const member of members) {
    normalized.push(normalizeAlmgDeputy(await getOfficialJson(`${ALMG_BASE}/deputados/${member.id}?formato=json`), member.id));
    if (normalized.length % 10 === 0) console.log(`[ALMG] ${normalized.length}/${members.length} detalhes validados`);
    await new Promise((resolve) => setTimeout(resolve, 1100));
  }
  return saveAssemblySnapshot({ state: "MG", stateName: "Minas Gerais", region: "Sudeste", source: "almg_api", sourceName: "Assembleia Legislativa de Minas Gerais", sourceUrl }, normalized);

}

async function run() {
  const requested = (process.argv[2] || "MG").toUpperCase();
  if (!["MG", "AM"].includes(requested)) throw new Error(`Coletor de ${requested} não implementado. Nenhuma atualização foi marcada como concluída.`);
  const report = requested === "MG" ? await importAlmg() : await importAleam();
  await mkdir("reports", { recursive: true });
  await writeFile(`reports/assembly-${requested}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
if (process.argv[1]?.endsWith("importStateAssemblyData.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((error) => { console.error("[assembleias]", error.message); process.exitCode = 1; }).finally(async () => { await closePgPool(); await closeRedisClient(); });
}
