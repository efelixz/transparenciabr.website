/**
 * Teste do smoke pós-deploy com mock (item 20) — nenhuma rede, nenhuma
 * produção:  node scripts/lib/smoke-checks.check.mjs
 */
import assert from "node:assert/strict";
import { evaluateSmoke, formatSmokeReport } from "./smoke-checks.mjs";

const healthy = {
  status: 200,
  contentType: "application/json",
  json: {
    status: "ok", application: "ok", database: "ok", redis: "ok", redisRequired: true,
    checks: {
      database: { status: "ok", latencyMs: 2 },
      redis: { status: "ok", required: true, enabled: true },
      worker: { status: "ok", ageSeconds: 20 },
      data: { status: "ok", ageSeconds: 3600 },
    },
    degradedReasons: [],
  },
};
const allGood = {
  ping: { status: 200, contentType: "application/json", json: { message: "ping" } },
  health: healthy,
  "demo-404": { status: 404, contentType: "application/json", json: { error: "não encontrado" } },
  "auth-anonima": { status: 401, contentType: "application/json", json: {} },
  "admin-anonimo": { status: 401, contentType: "application/json", json: {} },
  "api-404-json": { status: 404, contentType: "application/json; charset=utf-8", json: {} },
};

let report = evaluateSmoke(allGood, { producao: true });
assert.equal(report.veredito, "aprovado");
assert.equal(report.falhas, 0);

// Degradado mas no ar (worker parado): aviso, não reprova o lançamento.
report = evaluateSmoke({
  ...allGood,
  health: {
    ...healthy,
    json: { ...healthy.json, status: "degraded", degradedReasons: ["worker sem heartbeat há 3600s"] },
  },
}, { producao: true });
assert.equal(report.veredito, "aprovado-com-avisos");
assert.equal(report.avisos, 1);

// Banco fora (503): reprova.
report = evaluateSmoke({
  ...allGood,
  health: { status: 503, contentType: "application/json", json: { status: "degraded", degradedReasons: ["banco indisponível"] } },
}, { producao: true });
assert.equal(report.veredito, "reprovado");

// Deploy antigo: health sem checks e rota admin 404 reprovam com diagnóstico.
report = evaluateSmoke({
  ...allGood,
  health: { status: 200, contentType: "application/json", json: { status: "ok", database: "ok" } },
  "admin-anonimo": { status: 404, contentType: "application/json", json: {} },
}, { producao: true });
assert.equal(report.veredito, "reprovado");
assert.ok(report.resultados.find((r) => r.id === "health").detalhe.includes("deploy antigo"));
assert.ok(report.resultados.find((r) => r.id === "admin-anonimo").detalhe.includes("deploy antigo"));

// /api/demo aberto em produção reprova; fora de produção o check nem roda.
report = evaluateSmoke({ ...allGood, "demo-404": { status: 200, contentType: "application/json", json: {} } }, { producao: true });
assert.equal(report.veredito, "reprovado");
report = evaluateSmoke({ ...allGood, "demo-404": { status: 200 } }, { producao: false });
assert.equal(report.veredito, "aprovado");
assert.ok(!report.resultados.some((r) => r.id === "demo-404"));

// Auth anônima aceita (200) reprova; rede fora reprova sem inventar detalhe.
report = evaluateSmoke({ ...allGood, "auth-anonima": { status: 200, json: {} } }, { producao: true });
assert.equal(report.veredito, "reprovado");
report = evaluateSmoke({ ...allGood, ping: { erro: "falha de rede (ECONNREFUSED)" } }, { producao: true });
assert.equal(report.veredito, "reprovado");

const text = formatSmokeReport(evaluateSmoke(allGood, { producao: true }), "https://exemplo.invalid");
assert.ok(text.includes("veredito: aprovado"));

console.log("[smoke-check] OK: avaliação do smoke aprovada com mock (nenhuma rede/produção tocada).");
