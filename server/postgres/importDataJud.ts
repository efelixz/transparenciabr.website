import "dotenv/config";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { getPgPool, closePgPool } from "./client";
import { parseVerifiedCaseReference, normalizeDataJudCase } from "./dataJud";
import { bumpCacheNamespaceVersion, closeRedisClient } from "../cache/redis";
import { officialRequest, type OfficialRequestOptions } from "./officialRequest";

/**
 * Costura de teste explícita: só transporte/DNS injetáveis, repassados
 * ao officialRequest. A validação https público roda sempre; produção
 * (rota/worker/CLI) não passa opções.
 */
export type DataJudRequestOptions = Pick<OfficialRequestOptions, "fetchImpl" | "lookupImpl">;

export class DataJudNotReadyError extends Error {}
export async function getDataJudTargets() {
  const result = await getPgPool().query<{ politician_id: string; field_value_json: unknown; source_url: string }>(`SELECT politician_id, field_value_json, source_url FROM politician_field_values WHERE field_key='processo_cnj_verificado' AND is_verified=true AND source_type='official' ORDER BY id`);
  if (!result.rows.length) throw new DataJudNotReadyError("Nenhum vínculo de processo verificado. Cadastre uma referência oficial com número CNJ e tribunal; busca nominal não é aceita.");
  if (result.rows.length > 500) throw new DataJudNotReadyError("A carga tem mais de 500 referências; divida a seleção antes de executar.");
  return result.rows.map((row) => ({ politicianId: row.politician_id, reference: parseVerifiedCaseReference(row.field_value_json, row.source_url) }));
}
export async function assertDataJudReady() {
  if (!process.env.DATAJUD_API_KEY?.trim()) throw new DataJudNotReadyError("Configure DATAJUD_API_KEY no ambiente do servidor com a chave disponibilizada pelo CNJ.");
  return getDataJudTargets();
}
export async function importDataJudEvents(requestOptions: DataJudRequestOptions = {}) {
  const targets = await assertDataJudReady();
  const results: Array<ReturnType<typeof normalizeDataJudCase> & { politicianId: any; evidenceUrl: any; partyRole: any }> = [];
  const fetched = new Map<string, ReturnType<typeof normalizeDataJudCase>>();
  for (const target of targets) {
    const { reference } = target;
    const key = `${reference.tribunalAlias}:${reference.numeroProcesso}`;
    let normalized = fetched.get(key);
    if (!normalized) {
      const response = await officialRequest(`https://api-publica.datajud.cnj.jus.br/${reference.tribunalAlias}/_search`, {
        method: "POST", headers: { Authorization: `APIKey ${process.env.DATAJUD_API_KEY!.trim().replace(/^APIKey\s+/i, "")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ size: 20, query: { match: { numeroProcesso: reference.numeroProcesso } } }), signal: AbortSignal.timeout(30000),
      }, { attempts: 1, maxBytes: 10 * 1024 * 1024, ...requestOptions });
      if (!response.ok) throw new Error(`DataJud respondeu HTTP ${response.status}; snapshot anterior preservado`);
      const payload = await response.json();
      if (!Array.isArray(payload.hits?.hits)) throw new Error("Resposta DataJud sem lista de resultados");
      if (!payload.hits.hits.length) throw new Error("Referência verificada não foi localizada na API; ausência de resultado não significa inexistência de processo");
      const documents = payload.hits.hits.map((hit: { _source: unknown }) => normalizeDataJudCase(hit._source, reference));
      documents.sort((a: ReturnType<typeof normalizeDataJudCase>, b: ReturnType<typeof normalizeDataJudCase>) => Date.parse(b.occurredAt || "1970-01-01") - Date.parse(a.occurredAt || "1970-01-01"));
      normalized = documents[0];
      fetched.set(key, normalized!);
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    results.push({ ...normalized!, politicianId: target.politicianId, evidenceUrl: reference.evidenceUrl, partyRole: reference.papel });
  }
  const client = await getPgPool().connect();
  const report = { status: "ok", source: "Conselho Nacional de Justiça — DataJud", collectedAt: new Date().toISOString(), verifiedReferences: targets.length, processes: fetched.size, linkedMetadata: results.length };
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('datajud-cases'))");
    for (const item of results) {
      await client.query(`INSERT INTO politician_legal_events (politician_id, case_number, court_name, event_type, status, summary, severity_score, source_name, source_url, occurred_at, metadata_json, updated_at)
        VALUES ($1,$2,$3,'PROCESSO','metadados publicados',$4,0,'Conselho Nacional de Justiça — DataJud',$5,$6,$7::jsonb,now())
        ON CONFLICT (politician_id,case_number) DO UPDATE SET court_name=EXCLUDED.court_name, summary=EXCLUDED.summary, severity_score=0, source_name=EXCLUDED.source_name, source_url=EXCLUDED.source_url, occurred_at=EXCLUDED.occurred_at, metadata_json=EXCLUDED.metadata_json, updated_at=now()`,
        [item.politicianId, item.number, item.court, item.summary, item.evidenceUrl, item.occurredAt, JSON.stringify({ relationshipVerified: true, partyRole: item.partyRole, evidenceUrl: item.evidenceUrl, classification: 'process_metadata_only' })]);
    }
    await client.query("INSERT INTO sync_state (key,value) VALUES ('datajud:cases',$1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()", [JSON.stringify(report)]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  await bumpCacheNamespaceVersion("politicians");
  await mkdir("reports", { recursive: true });
  await writeFile("reports/datajud-cases.json", JSON.stringify(report,null,2));
  return report;
}
if (process.argv[1]?.endsWith("importDataJud.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  importDataJudEvents().then((report) => console.log(JSON.stringify(report,null,2))).catch((error) => { console.error("[DataJud]",error.message); process.exitCode=1; }).finally(async () => { await closePgPool(); await closeRedisClient(); });
}
