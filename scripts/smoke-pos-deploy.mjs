#!/usr/bin/env node
/**
 * Lista 5, item 20 — smoke tests pós-deploy (checklist executável).
 *
 * Uso:
 *   node scripts/smoke-pos-deploy.mjs --base-url https://transparenciabr.website
 *   SMOKE_BASE_URL=http://127.0.0.1:8080 node scripts/smoke-pos-deploy.mjs --sem-producao
 *   node scripts/smoke-pos-deploy.mjs --base-url https://... --json
 *
 * Só GETs anônimos, sem credencial e sem escrita. Exit 0 = aprovado
 * (avisos permitidos: degradado mas no ar), 1 = reprovado.
 * Não foi executado contra produção nesta rodada; a lógica é testada com
 * mock em scripts/lib/smoke-checks.check.mjs.
 */
import { SMOKE_CHECKS, evaluateSmoke, formatSmokeReport } from "./lib/smoke-checks.mjs";

const args = process.argv.slice(2);
const argValue = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const baseUrl = (argValue("--base-url") || process.env.SMOKE_BASE_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
const producao = !args.includes("--sem-producao");
const asJson = args.includes("--json");
const timeoutMs = Number(argValue("--timeout-ms") || 10_000);

async function fetchCheck(check) {
  try {
    const response = await fetch(`${baseUrl}${check.path}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: "application/json" },
    });
    const contentType = response.headers.get("content-type") ?? "";
    let json = null;
    if (contentType.includes("application/json")) {
      json = await response.json().catch(() => null);
    } else {
      await response.text().catch(() => "");
    }
    return { status: response.status, contentType, json };
  } catch (error) {
    // Sem URL/credencial no relatório: só o tipo do erro de rede.
    return { erro: `falha de rede (${error?.cause?.code ?? error?.name ?? "desconhecida"})` };
  }
}

const responses = {};
for (const check of SMOKE_CHECKS) {
  if (check.somenteProducao && !producao) continue;
  responses[check.id] = await fetchCheck(check);
}

const report = evaluateSmoke(responses, { producao });
if (asJson) {
  console.log(JSON.stringify({ baseUrl, producao, ...report }, null, 2));
} else {
  console.log(formatSmokeReport(report, baseUrl));
}
process.exit(report.veredito === "reprovado" ? 1 : 0);
