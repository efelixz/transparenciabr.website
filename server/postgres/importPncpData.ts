import "dotenv/config";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { getPgPool, closePgPool } from "./client";
import { normalizePncpContract, pncpPageSchema } from "./pncp";
import { bumpCacheNamespaceVersion, closeRedisClient } from "../cache/redis";
import { officialRequest } from "./officialRequest";

const BASE = "https://pncp.gov.br/api/consulta/v1/contratos";
function validDate(raw: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || new Date(`${raw}T00:00:00Z`).toISOString().slice(0,10) !== raw) throw new Error("Data de consulta inválida");
  return raw;
}
export async function importPncpContracts(options: { start?: string; end?: string } = {}) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const start = validDate(options.start || today); const end = validDate(options.end || today);
  const span = (Date.parse(end) - Date.parse(start)) / 86400000;
  if (span < 0 || span > 30) throw new Error("Consulte no máximo 31 dias por execução");
  const contracts = new Map<string, ReturnType<typeof normalizePncpContract>>();
  const rejected: Array<{ id: string; reason: string }> = [];
  let total = 0; let pages = 0; let sourceRows = 0;
  for (let page = 1; ; page++) {
    if (page > 1000) throw new Error("Paginação excedeu o limite; reduza o período");
    const query = new URLSearchParams({ dataInicial: start.replace(/-/g,""), dataFinal: end.replace(/-/g,""), pagina: String(page), tamanhoPagina: "500" });
    const response = await officialRequest(`${BASE}?${query}`, { headers: { Accept: "application/json" } });
    if (response.status === 204 && page === 1) break;
    if (!response.ok) throw new Error(`Consulta PNCP falhou: HTTP ${response.status}`);
    const payload = pncpPageSchema.parse(await response.json());
    if (payload.numeroPagina !== page) throw new Error("PNCP devolveu uma página diferente da solicitada");
    total = payload.totalRegistros; pages++;
    if (!payload.data.length && page <= payload.totalPaginas) throw new Error("Página PNCP vazia no meio da consulta");
    for (const item of payload.data) {
      sourceRows++;
      try {
        const contract = normalizePncpContract(item);
        if (contract.publicationDate < start || contract.publicationDate > end) throw new Error("Contrato fora do período solicitado");
        if (contracts.has(contract.id)) throw new Error("PNCP repetiu um contrato entre páginas; repetir coleta");
        contracts.set(contract.id, contract);
      } catch (error: any) {
        if (error.message.includes("entre páginas")) throw error;
        const id = typeof item === "object" && item !== null && "numeroControlePNCP" in item ? String(item.numeroControlePNCP) : "não informado";
        rejected.push({ id, reason: error.name === "ZodError" ? "Formato oficial divergente do contrato esperado" : error.message });
      }
    }
    console.log(`[PNCP] página ${page}/${payload.totalPaginas}, ${sourceRows} registros lidos`);
    if (page >= payload.totalPaginas) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (sourceRows !== total) throw new Error("Contagem PNCP mudou durante a paginação; snapshot anterior preservado");
  const client = await getPgPool().connect();
  const report = { status: rejected.length ? "partial" : "ok", start, end, collectedAt: new Date().toISOString(), pages, sourceRows, saved: contracts.size, rejected: rejected.length, rejectionSamples: rejected.slice(0,100), sourceUrl: BASE, associationPolicy: "Nenhum contrato é associado a um político sem vínculo empresarial verificado. Contrato não constitui alerta judicial." };
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('pncp-contracts'))");
    const all = [...contracts.values()];
    for (let offset = 0; offset < all.length; offset += 250) {
      const values: unknown[] = [];
      const tuples = all.slice(offset, offset + 250).map((item) => {
        const index = values.length;
        values.push(item.id, item.orgCnpj, item.organization, item.supplierCnpj, item.supplierName, item.supplierType, item.object, item.initialValue, item.globalValue, item.state, item.city, item.publicationDate, item.signingDate, item.startDate, item.endDate, item.sourceUpdatedAt, item.sourceUrl);
        return `(${Array.from({ length: 17 }, (_, position) => `$${index + position + 1}`).join(",")},now())`;
      });
      await client.query(`INSERT INTO public_contracts (pncp_id, organization_cnpj, organization_name, supplier_cnpj, supplier_name, supplier_type, contract_object, initial_value, global_value, state, city, publication_date, signing_date, start_date, end_date, source_updated_at, source_url, collected_at)
        VALUES ${tuples.join(",")} ON CONFLICT (pncp_id) DO UPDATE SET organization_name=EXCLUDED.organization_name,supplier_type=EXCLUDED.supplier_type,state=EXCLUDED.state,city=EXCLUDED.city,publication_date=EXCLUDED.publication_date,signing_date=EXCLUDED.signing_date,supplier_cnpj = EXCLUDED.supplier_cnpj, supplier_name = EXCLUDED.supplier_name, contract_object = EXCLUDED.contract_object, initial_value = EXCLUDED.initial_value, global_value = EXCLUDED.global_value, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, source_updated_at = EXCLUDED.source_updated_at, source_url = EXCLUDED.source_url, collected_at = now()`, values);
    }
    await client.query("INSERT INTO sync_state (key,value) VALUES ('pncp:contracts',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()", [JSON.stringify(report)]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  await bumpCacheNamespaceVersion("politicians");
  if (process.env.NODE_ENV !== "production") {
    await mkdir("reports", { recursive: true });
    await writeFile("reports/pncp-contracts.json", JSON.stringify(report,null,2));
  }
  console.log(JSON.stringify(report,null,2));
  return report;
}
if (process.argv[1]?.endsWith("importPncpData.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  importPncpContracts({ start: process.argv[2], end: process.argv[3] }).catch((error) => { console.error("[PNCP]", error.message); process.exitCode=1; }).finally(async () => { await closePgPool(); await closeRedisClient(); });
}
