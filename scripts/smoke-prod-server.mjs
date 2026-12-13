import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import net from "node:net";
import path from "node:path";

const serverEntry = path.join(process.cwd(), "dist", "server", "node-build.mjs");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function assertFailClosedWithoutSecret() {
  const port = await getFreePort();
  const child = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      DATABASE_URL: "postgres://user:pass@127.0.0.1:5432/testdb",
      CPF_HASH_SECRET: "",
      ECONOMY_WORKER_ENABLED: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const code = await new Promise((resolve) => {
    child.on("exit", (exitCode) => resolve(exitCode));
  });
  assert.notEqual(code, 0, "Servidor em produção deveria recusar startup sem CPF_HASH_SECRET");
  console.log("[smoke-prod] OK: fail-closed sem CPF_HASH_SECRET confirmado");
}


async function assertFailClosedWithoutRedis() {
  const port = await getFreePort();
  const secret = crypto.randomBytes(32).toString("hex");
  const child = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      DATABASE_URL: "postgresql://user:pass@127.0.0.1:1/db",
      CPF_HASH_SECRET: secret,
      ECONOMY_WORKER_ENABLED: "false",
      REDIS_ENABLED: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const code = await new Promise((resolve) => child.on("exit", resolve));
  assert.notEqual(code, 0, "Servidor em produção deveria recusar startup sem Redis");
  console.log("[smoke-prod] OK: fail-closed sem Redis confirmado");
}

async function waitForServer(url, child, getStderr, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Servidor encerrou antes de responder (exit ${child.exitCode}). stderr:\n${getStderr()}`);
    }
    try {
      const res = await fetch(url);
      if (res.status > 0) return;
    } catch {
      // Ainda inicializando
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Servidor não respondeu em ${url} dentro de ${timeoutMs}ms. stderr:\n${getStderr()}`);
}

async function runLiveProdChecks() {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const secret = crypto.randomBytes(32).toString("hex");
  let stderr = "";

  const child = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      DB_PROVIDER: "postgres",
      DATABASE_URL: "postgres://user:pass@127.0.0.1:1/testdb",
      CPF_HASH_SECRET: secret,
      CORS_ORIGINS: "https://app.exemplo.herokuapp.com",
      // O redirect http->https só usa host da allowlist (anti open
      // redirect): o host local do smoke entra explicitamente, como o
      // domínio real entra em produção via SITE_URL/CORS_ORIGINS.
      TRUSTED_HOSTS: "127.0.0.1",
      ECONOMY_WORKER_ENABLED: "false",
      ENRICHMENT_WORKER_ENABLED: "false",
      OPENSEARCH_ENABLED: "false",
      NEO4J_ENABLED: "false",
      REDIS_ENABLED: "true",
      REDIS_URL: process.env.REDIS_URL || "redis://127.0.0.1:6379",
      REDIS_ALLOW_NO_AUTH: process.env.REDIS_ALLOW_NO_AUTH || "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer(`${baseUrl}/api/ping`, child, () => stderr);

    // 1. /api/ping + headers Helmet/CSP + ausência de X-Powered-By
    const ping = await fetch(`${baseUrl}/api/ping`, {
      headers: { "X-Forwarded-Proto": "https" },
    });
    assert.equal(ping.status, 200);
    assert.equal(ping.headers.get("x-powered-by"), null, "X-Powered-By deve estar desabilitado");
    assert.equal(ping.headers.get("x-content-type-options"), "nosniff");
    assert.ok(ping.headers.get("content-security-policy"), "CSP deve estar ativo em produção");
    console.log("[smoke-prod] OK: /api/ping + headers de segurança");

    // 2. /api/demo desabilitado em produção
    const demo = await fetch(`${baseUrl}/api/demo`, {
      headers: { "X-Forwarded-Proto": "https" },
    });
    assert.equal(demo.status, 404, "/api/demo deve retornar 404 em produção");
    console.log("[smoke-prod] OK: /api/demo bloqueado (404) em produção");

    // 3. Redirecionamento HTTP -> HTTPS via X-Forwarded-Proto
    const httpRedirect = await fetch(`${baseUrl}/politicos`, {
      redirect: "manual",
      headers: {
        "X-Forwarded-Proto": "http",
      },
    });
    assert.equal(httpRedirect.status, 301, "HTTP em produção deve redirecionar com 301");
    assert.equal(httpRedirect.headers.get("location"), `https://127.0.0.1:${port}/politicos`);
    console.log("[smoke-prod] OK: redirecionamento HTTP -> HTTPS (301)");

    // 4. Fallback SPA em rotas de frontend
    const spa = await fetch(`${baseUrl}/politicos`, {
      headers: { "X-Forwarded-Proto": "https" },
    });
    assert.equal(spa.status, 200);
    assert.ok((spa.headers.get("content-type") || "").includes("text/html"));
    console.log("[smoke-prod] OK: SPA fallback servindo index.html");

    // 5. Rota API inexistente devolve JSON 404 (nunca HTML)
    const missingApi = await fetch(`${baseUrl}/api/rota-inexistente`, {
      headers: { "X-Forwarded-Proto": "https" },
    });
    assert.equal(missingApi.status, 404);
    assert.ok((missingApi.headers.get("content-type") || "").includes("application/json"));
    console.log("[smoke-prod] OK: API 404 em JSON");

    // 6. /api/auth/me sem sessão retorna 401 + Cache-Control: no-store
    const me = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { "X-Forwarded-Proto": "https" },
    });
    assert.equal(me.status, 401);
    assert.equal(me.headers.get("cache-control"), "no-store");
    console.log("[smoke-prod] OK: /api/auth/me anônimo retorna 401 no-store");

    // 7. Proteção CSRF bloqueia POST cross-origin com cookie de sessão
    const csrf = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        "X-Forwarded-Proto": "https",
        Origin: "https://ataque.invalido.example",
        Cookie: `transparencia_session=${"a".repeat(64)}`,
      },
    });
    assert.equal(csrf.status, 403, "POST cross-origin com sessão deve retornar 403");
    console.log("[smoke-prod] OK: bloqueio CSRF cross-origin (403)");

    // 8. /api/health não vaza detalhes de conexão quando DB está indisponível
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 503);
    const healthJson = await health.json();
    assert.equal(healthJson.database, "unavailable");
    assert.ok(!JSON.stringify(healthJson).includes("pass"), "Health não deve vazar credenciais");
    console.log("[smoke-prod] OK: /api/health degradado sem vazar detalhes");
  } finally {
    child.kill("SIGTERM");
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        resolve();
      }, 5000);
      child.on("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  if (stderr.includes("ERR_MODULE_NOT_FOUND")) {
    throw new Error(`Erro de módulo ausente em runtime: ${stderr}`);
  }
}

await assertFailClosedWithoutSecret();
await assertFailClosedWithoutRedis();
await runLiveProdChecks();
console.log("[smoke-prod] Todos os cenários de produção passaram.");
