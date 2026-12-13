/**
 * Lista 5, item 20 — checklist de lançamento executável (smoke pós-deploy).
 *
 * Lógica pura: recebe respostas HTTP já coletadas e devolve o relatório.
 * O runner (scripts/smoke-pos-deploy.mjs) só faz GETs sem credencial —
 * smoke nunca autentica, nunca escreve, nunca manda dado pessoal.
 * Testado com mock em scripts/lib/smoke-checks.check.mjs; rodar contra
 * produção é decisão do operador no deploy (base URL parametrizável).
 *
 * Degradado ≠ fora do ar também aqui: /api/health 200 com status
 * "degraded" (worker parado/dado velho) é AVISO, não falha de lançamento;
 * 503 (banco/Redis crítico) é falha.
 */

export const SMOKE_CHECKS = [
  { id: "ping", path: "/api/ping", descricao: "API responde" },
  { id: "health", path: "/api/health", descricao: "health profundo (banco/redis/worker/dado)" },
  { id: "demo-404", path: "/api/demo", descricao: "/api/demo desligado em produção (404)", somenteProducao: true },
  { id: "auth-anonima", path: "/api/auth/me", descricao: "auth anônima recusada (401)" },
  { id: "admin-anonimo", path: "/api/admin/importacoes/relatorios", descricao: "relatórios de importação exigem admin (401 anônimo)" },
  { id: "api-404-json", path: "/api/rota-que-nao-existe-smoke", descricao: "rota API inexistente devolve 404 JSON" },
];

function check(id, ok, detalhe, aviso = false) {
  return { id, resultado: ok ? (aviso ? "aviso" : "ok") : "falha", detalhe };
}

/**
 * responses: Map/object id -> { status, json?, contentType? } | { erro }
 * options: { producao: boolean }
 */
export function evaluateSmoke(responses, { producao = true } = {}) {
  const results = [];
  const get = (id) => responses[id] ?? { erro: "sem resposta coletada" };

  const ping = get("ping");
  results.push(check("ping", ping.status === 200, ping.erro ?? `HTTP ${ping.status}`));

  const health = get("health");
  if (health.erro || !health.json) {
    results.push(check("health", false, health.erro ?? `HTTP ${health.status} sem JSON`));
  } else if (health.status === 503) {
    results.push(check("health", false,
      `HTTP 503 crítico: ${(health.json.degradedReasons ?? []).join("; ") || health.json.status}`));
  } else if (health.status !== 200) {
    results.push(check("health", false, `HTTP ${health.status} inesperado`));
  } else if (!health.json.checks?.database || !health.json.checks?.worker || !health.json.checks?.data) {
    results.push(check("health", false, "health sem bloco checks (deploy antigo? item 16 não subiu)"));
  } else if (health.json.status === "degraded") {
    results.push(check("health", true,
      `degradado mas no ar: ${(health.json.degradedReasons ?? []).join("; ")}`, true));
  } else {
    results.push(check("health", true,
      `ok (banco ${health.json.checks.database.status}, worker ${health.json.checks.worker.status}, dado ${health.json.checks.data.status})`));
  }

  if (producao) {
    const demo = get("demo-404");
    results.push(check("demo-404", demo.status === 404, demo.erro ?? `HTTP ${demo.status} (esperado 404)`));
  }

  const auth = get("auth-anonima");
  results.push(check("auth-anonima", auth.status === 401, auth.erro ?? `HTTP ${auth.status} (esperado 401)`));

  const admin = get("admin-anonimo");
  results.push(check("admin-anonimo", admin.status === 401,
    admin.erro ?? (admin.status === 404
      ? "HTTP 404: rota nova não responde (deploy antigo?)"
      : `HTTP ${admin.status} (esperado 401)`)));

  const missing = get("api-404-json");
  results.push(check("api-404-json",
    missing.status === 404 && (missing.contentType ?? "").includes("application/json"),
    missing.erro ?? `HTTP ${missing.status} ${missing.contentType ?? ""}`));

  const falhas = results.filter((r) => r.resultado === "falha").length;
  const avisos = results.filter((r) => r.resultado === "aviso").length;
  return {
    veredito: falhas > 0 ? "reprovado" : avisos > 0 ? "aprovado-com-avisos" : "aprovado",
    falhas,
    avisos,
    resultados: results,
  };
}

export function formatSmokeReport(report, baseUrl) {
  const icon = { ok: "OK  ", aviso: "AVISO", falha: "FALHA" };
  const lines = [`[smoke] base: ${baseUrl}`];
  for (const result of report.resultados) {
    lines.push(`[smoke] ${icon[result.resultado]} ${result.id}: ${result.detalhe}`);
  }
  lines.push(`[smoke] veredito: ${report.veredito} (${report.falhas} falha(s), ${report.avisos} aviso(s))`);
  return lines.join("\n");
}
