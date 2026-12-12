#!/usr/bin/env node
/**
 * Rodada 1 · item 1 — Staging completo local (PostgreSQL + Redis reais).
 *
 * Uso:
 *   node scripts/rodada1-staging.mjs check            # só avalia o ambiente (não sobe nada)
 *   node scripts/rodada1-staging.mjs up               # sobe serviços isolados + migrações + smoke
 *   node scripts/rodada1-staging.mjs up --sample-official
 *   node scripts/rodada1-staging.mjs smoke            # health/smoke contra o staging já de pé
 *   node scripts/rodada1-staging.mjs down             # para serviços (mantém dados locais)
 *   node scripts/rodada1-staging.mjs purge            # para e apaga volumes/diretório descartável
 *
 * Segurança:
 * - Nunca lê DATABASE_URL/POSTGRES_URL/REDIS_URL do ambiente: staging usa
 *   só credenciais locais descartáveis geradas aqui (arquivo 0600 fora do
 *   repo, em os.tmpdir()) e portas loopback próprias (55432/56379).
 * - Senhas nunca são impressas; URLs saem redigidas.
 * - Não instala pacote nenhum. Pacotes embarcados (pglite, pg-mem,
 *   embedded-postgres) NÃO são usados: pg-mem não é PostgreSQL real e
 *   baixar binário via npm sem revisão é risco de supply-chain. Sem
 *   docker/podman nem binários postgres/redis, o script para com o
 *   bloqueio exato em vez de fingir staging.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const STAGING_DIR =
  process.env.RODADA1_STAGING_DIR || path.join(os.tmpdir(), "transparenciabr-rodada1-staging");
const PG_PORT = Number(process.env.RODADA1_PG_PORT || 55432);
const REDIS_PORT = Number(process.env.RODADA1_REDIS_PORT || 56379);
const PG_USER = "rodada1_staging";
const PG_DB = "transparenciabr_staging";

export function parseArgs(argv) {
  const comando = argv[0] || "check";
  if (!["check", "up", "smoke", "down", "purge"].includes(comando)) {
    throw new Error(`Comando inválido: ${comando} (use check|up|smoke|down|purge)`);
  }
  return { comando, sampleOfficial: argv.includes("--sample-official") };
}

export function redactUrl(url) {
  return url.replace(/(\/\/[^:/@]+):[^@]+@/, "$1:***@");
}

function which(binario, env = process.env) {
  for (const dir of (env.PATH || "").split(path.delimiter)) {
    const candidato = path.join(dir, binario);
    try {
      fs.accessSync(candidato, fs.constants.X_OK);
      return candidato;
    } catch {
      /* próximo */
    }
  }
  return null;
}

export function detectarFerramentas(whichFn = which) {
  const ferramentas = {};
  for (const binario of ["docker", "podman", "postgres", "initdb", "pg_ctl", "psql", "redis-server", "redis-cli"]) {
    ferramentas[binario] = whichFn(binario);
  }
  const embarcados = ["@electric-sql/pglite", "pg-mem", "embedded-postgres", "redis-memory-server"].filter(
    (pacote) => fs.existsSync(path.join(REPO, "node_modules", pacote)),
  );
  const clientes = ["pg", "redis"].filter((pacote) =>
    fs.existsSync(path.join(REPO, "node_modules", pacote)),
  );
  const modo = ferramentas.docker || ferramentas.podman
    ? "container"
    : ferramentas.initdb && ferramentas.postgres && ferramentas["redis-server"]
      ? "binarios"
      : "bloqueado";
  return { ferramentas, embarcados, clientes, modo };
}

export function buildComposeYaml({ pgPort = PG_PORT, redisPort = REDIS_PORT } = {}) {
  return `# Gerado por scripts/rodada1-staging.mjs — staging local descartável.
# Credenciais vêm do --env-file vizinho (0600, fora do repo). Não commitar.
services:
  postgres:
    image: postgres:17
    restart: "no"
    security_opt: ["no-new-privileges:true"]
    environment:
      POSTGRES_USER: ${PG_USER}
      POSTGRES_PASSWORD: \${RODADA1_PG_PASSWORD}
      POSTGRES_DB: ${PG_DB}
    ports: ["127.0.0.1:${pgPort}:5432"]
    volumes: ["rodada1-postgres-data:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${PG_USER} -d ${PG_DB}"]
      interval: 2s
      timeout: 2s
      retries: 30
  redis:
    image: redis:7-alpine
    restart: "no"
    security_opt: ["no-new-privileges:true"]
    command: ["redis-server", "--appendonly", "no", "--save", "", "--requirepass", "\${RODADA1_REDIS_PASSWORD}"]
    ports: ["127.0.0.1:${redisPort}:6379"]
    healthcheck:
      test: ["CMD-SHELL", "redis-cli -a \\"$$RODADA1_REDIS_PASSWORD\\" ping | grep PONG"]
      interval: 2s
      timeout: 2s
      retries: 30
volumes:
  rodada1-postgres-data:
`;
}

function garantirSegredosLocais() {
  fs.mkdirSync(STAGING_DIR, { recursive: true, mode: 0o700 });
  const envPath = path.join(STAGING_DIR, ".env.staging");
  if (!fs.existsSync(envPath)) {
    const gerar = () => randomBytes(24).toString("base64url");
    fs.writeFileSync(
      envPath,
      `RODADA1_PG_PASSWORD=${gerar()}\nRODADA1_REDIS_PASSWORD=${gerar()}\n`,
      { mode: 0o600 },
    );
  }
  const segredos = {};
  for (const linha of fs.readFileSync(envPath, "utf8").split("\n")) {
    const [chave, ...resto] = linha.split("=");
    if (chave) segredos[chave.trim()] = resto.join("=").trim();
  }
  return { envPath, segredos };
}

function urls(segredos) {
  return {
    postgres: `postgresql://${PG_USER}:${encodeURIComponent(segredos.RODADA1_PG_PASSWORD)}@127.0.0.1:${PG_PORT}/${PG_DB}`,
    redis: `redis://:${encodeURIComponent(segredos.RODADA1_REDIS_PASSWORD)}@127.0.0.1:${REDIS_PORT}`,
  };
}

function rodar(comando, args, opcoes = {}) {
  const resultado = spawnSync(comando, args, { encoding: "utf8", ...opcoes });
  return resultado;
}

function composeArgs(envPath, ...extras) {
  const composePath = path.join(STAGING_DIR, "docker-compose.yml");
  fs.writeFileSync(composePath, buildComposeYaml(), { mode: 0o600 });
  return ["compose", "-p", "transparenciabr-rodada1", "-f", composePath, "--env-file", envPath, ...extras];
}

async function esperar(descricao, tentar, tentativas = 30) {
  for (let i = 0; i < tentativas; i++) {
    if (await tentar()) return true;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Timeout esperando ${descricao}`);
}

async function smoke(segredos, { sampleOfficial = false } = {}) {
  const { postgres: pgUrl, redis: redisUrl } = urls(segredos);
  const relatorio = {
    postgresUrl: redactUrl(pgUrl),
    redisUrl: redactUrl(redisUrl),
    tabelas: null,
    politicos: null,
    redisPing: null,
    amostraOficial: null,
  };
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: pgUrl });
  await client.connect();
  try {
    const tabelas = await client.query(
      "SELECT count(*)::int AS total FROM information_schema.tables WHERE table_schema='public'",
    );
    relatorio.tabelas = tabelas.rows[0].total;
    const politicos = await client.query("SELECT count(*)::int AS total FROM politicians").catch(() => null);
    relatorio.politicos = politicos ? politicos.rows[0].total : "tabela ausente (migração não aplicada?)";
    await client.query(
      "CREATE TABLE IF NOT EXISTS rodada1_staging_probe (id bigserial PRIMARY KEY, origem text NOT NULL, payload jsonb, criado_em timestamptz NOT NULL DEFAULT now())",
    );
    if (sampleOfficial) {
      // Amostra real mínima de fonte oficial, guardada crua na tabela de
      // probe do staging (não vira político nem dado de produção).
      const resposta = await fetch(
        "https://dadosabertos.camara.leg.br/api/v2/deputados?itens=1&ordem=ASC&ordenarPor=nome",
        { signal: AbortSignal.timeout(20000) },
      );
      if (!resposta.ok) throw new Error(`Amostra oficial Câmara: HTTP ${resposta.status}`);
      const payload = await resposta.json();
      const deputado = payload?.dados?.[0];
      if (!deputado?.id) throw new Error("Amostra oficial Câmara sem deputado na resposta");
      await client.query("INSERT INTO rodada1_staging_probe (origem, payload) VALUES ($1, $2::jsonb)", [
        "camara-dados-abertos/deputados?itens=1",
        JSON.stringify(deputado),
      ]);
      relatorio.amostraOficial = { fonte: "Câmara Dados Abertos", deputadoIdExterno: deputado.id };
    }
  } finally {
    await client.end();
  }
  const { createClient } = await import("redis");
  const redis = createClient({ url: redisUrl });
  await redis.connect();
  try {
    relatorio.redisPing = await redis.ping();
    await redis.set("rodada1:probe", "ok", { EX: 60 });
    relatorio.redisProbe = await redis.get("rodada1:probe");
    await redis.del("rodada1:probe");
  } finally {
    await redis.quit();
  }
  return relatorio;
}

function migrar(segredos) {
  const { postgres: pgUrl } = urls(segredos);
  const env = { ...process.env };
  // Nunca herdar destino de banco do ambiente do chamador.
  delete env.DATABASE_URL;
  delete env.POSTGRES_URL;
  delete env.REDIS_URL;
  delete env.REDIS_TLS_URL;
  const tsx = path.join(REPO, "node_modules", ".bin", "tsx");
  const resultado = rodar(tsx, ["server/postgres/migrate.ts"], {
    cwd: REPO,
    env: { ...env, POSTGRES_URL: pgUrl, POSTGRES_SSL: "false", DB_PROVIDER: "postgres" },
    stdio: "inherit",
  });
  if (resultado.status !== 0) throw new Error(`Migração falhou (exit ${resultado.status})`);
}

async function upContainer(ferramentas, envPath, segredos, opcoes) {
  const binario = ferramentas.docker || ferramentas.podman;
  const subida = rodar(binario, composeArgs(envPath, "up", "-d"), { stdio: "inherit" });
  if (subida.status !== 0) throw new Error(`compose up falhou (exit ${subida.status})`);
  await esperar("PostgreSQL (pg_isready)", () => {
    const r = rodar(binario, composeArgs(envPath, "exec", "-T", "postgres", "pg_isready", "-U", PG_USER, "-d", PG_DB));
    return r.status === 0;
  });
  await esperar("Redis (PING)", async () => {
    try {
      const { createClient } = await import("redis");
      const cliente = createClient({ url: urls(segredos).redis, socket: { connectTimeout: 1000 } });
      await cliente.connect();
      const pong = await cliente.ping();
      await cliente.quit();
      return pong === "PONG";
    } catch {
      return false;
    }
  });
  migrar(segredos);
  return smoke(segredos, opcoes);
}

async function upBinarios(ferramentas, segredos, opcoes) {
  const pgData = path.join(STAGING_DIR, "pgdata");
  if (!fs.existsSync(path.join(pgData, "PG_VERSION"))) {
    const init = rodar(ferramentas.initdb, ["-D", pgData, "-U", PG_USER, "--auth=trust"], { stdio: "inherit" });
    if (init.status !== 0) throw new Error(`initdb falhou (exit ${init.status})`);
  }
  const start = rodar(
    ferramentas.pg_ctl,
    ["-D", pgData, "-o", `-p ${PG_PORT} -c listen_addresses=127.0.0.1 -k ${STAGING_DIR}`, "-l", path.join(STAGING_DIR, "postgres.log"), "start"],
    { stdio: "inherit" },
  );
  if (start.status !== 0) throw new Error(`pg_ctl start falhou (exit ${start.status}); veja postgres.log no staging`);
  const redis = rodar(ferramentas["redis-server"], [
    "--port", String(REDIS_PORT), "--bind", "127.0.0.1",
    "--requirepass", segredos.RODADA1_REDIS_PASSWORD,
    "--dir", STAGING_DIR, "--daemonize", "yes", "--save", "", "--appendonly", "no",
  ], { stdio: "inherit" });
  if (redis.status !== 0) throw new Error(`redis-server falhou (exit ${redis.status})`);
  // Banco do staging (trust só em loopback descartável; senha do compose não se aplica aqui).
  rodar(ferramentas.psql || "psql", ["-h", "127.0.0.1", "-p", String(PG_PORT), "-U", PG_USER, "-d", "postgres", "-tc", `SELECT 1 FROM pg_database WHERE datname='${PG_DB}'`]);
  const criar = rodar(ferramentas.psql || "psql", ["-h", "127.0.0.1", "-p", String(PG_PORT), "-U", PG_USER, "-d", "postgres", "-c", `CREATE DATABASE ${PG_DB}`]);
  if (criar.status !== 0 && !/already exists/.test(criar.stderr || "")) {
    throw new Error(`CREATE DATABASE falhou: ${(criar.stderr || "").trim()}`);
  }
  const segredosBinarios = { ...segredos, RODADA1_PG_PASSWORD: "" };
  migrar(segredosBinarios);
  return smoke(segredosBinarios, opcoes);
}

async function main() {
  const { comando, sampleOfficial } = parseArgs(process.argv.slice(2));
  if (!Number.isInteger(PG_PORT) || PG_PORT < 1024 || PG_PORT > 65535 ||
      !Number.isInteger(REDIS_PORT) || REDIS_PORT < 1024 || REDIS_PORT > 65535) {
    throw new Error("Portas de staging devem ser 1024–65535 (loopback)");
  }
  const deteccao = detectarFerramentas();
  console.log(JSON.stringify({ comando, stagingDir: STAGING_DIR, pgPort: PG_PORT, redisPort: REDIS_PORT, ...deteccao }, null, 2));

  if (comando === "check") {
    if (deteccao.modo === "bloqueado") {
      console.log(
        "BLOQUEIO: sem docker/podman e sem binários postgres+redis neste ambiente. " +
          "Instale Docker (recomendado, usa o docker-compose.yml do repo) ou PostgreSQL+Redis, " +
          "depois rode: node scripts/rodada1-staging.mjs up --sample-official",
      );
    }
    return;
  }

  const { envPath, segredos } = garantirSegredosLocais();

  if (comando === "down" || comando === "purge") {
    if (deteccao.modo === "container") {
      const binario = deteccao.ferramentas.docker || deteccao.ferramentas.podman;
      const args = comando === "purge" ? ["down", "-v"] : ["down"];
      rodar(binario, composeArgs(envPath, ...args), { stdio: "inherit" });
    } else if (deteccao.ferramentas.pg_ctl) {
      rodar(deteccao.ferramentas.pg_ctl, ["-D", path.join(STAGING_DIR, "pgdata"), "stop"], { stdio: "inherit" });
      if (deteccao.ferramentas["redis-cli"]) {
        rodar(deteccao.ferramentas["redis-cli"], ["-p", String(REDIS_PORT), "shutdown", "nosave"], {
          env: { ...process.env, REDISCLI_AUTH: segredos.RODADA1_REDIS_PASSWORD },
          stdio: "inherit",
        });
      }
    }
    if (comando === "purge") fs.rmSync(STAGING_DIR, { recursive: true, force: true });
    console.log(comando === "purge" ? "Staging apagado." : "Staging parado (dados locais mantidos).");
    return;
  }

  if (deteccao.modo === "bloqueado") {
    console.error(
      "BLOQUEIO EXATO: `docker`/`podman` ausentes e binários `initdb`/`postgres`/`redis-server` ausentes no PATH. " +
        "Nada foi subido, nenhum pacote foi instalado e nenhum banco foi tocado.",
    );
    process.exitCode = 2;
    return;
  }

  const relatorio =
    comando === "smoke"
      ? await smoke(segredos, { sampleOfficial })
      : deteccao.modo === "container"
        ? await upContainer(deteccao.ferramentas, envPath, segredos, { sampleOfficial })
        : await upBinarios(deteccao.ferramentas, segredos, { sampleOfficial });
  console.log(JSON.stringify({ smoke: relatorio }, null, 2));
  console.log(
    "API contra o staging (terminal separado, sem segredo no repo): " +
      `POSTGRES_URL=${redactUrl(urls(segredos).postgres)} REDIS_ENABLED=true REDIS_URL=${redactUrl(urls(segredos).redis)} ` +
      "— substitua *** pelas senhas do .env.staging (0600) fora do repo; depois GET /api/health.",
  );
}

const executadoDireto = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDireto) {
  main().catch((erro) => {
    console.error(`[rodada1-staging] ${erro.message}`);
    process.exitCode = 1;
  });
}
