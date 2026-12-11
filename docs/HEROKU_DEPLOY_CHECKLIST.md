# Checklist de Preparação, Segurança e Deploy no Heroku — TransparênciaBR

Este documento consolida todos os itens técnicos, de segurança, isolamento e operação para publicar o projeto **TransparênciaBR** no **Heroku** com padrão de mercado.

Legenda:
- `[x]` Concluído e verificado
- `[ ]` Pendente (ação manual ou melhoria futura)

---

## 1. Bloqueadores de Deploy no Heroku (Automatizados no Código)

- [x] Mover `cors` de `devDependencies` para `dependencies` no `package.json` (era `external` no bundle do servidor e quebraria no runtime sem devDependencies)
- [x] Mover `@types/*` (`@types/d3`, `@types/leaflet`, `@types/node-cron`) e bibliotecas puramente de frontend (`d3`, `leaflet`, `react-leaflet`, `@react-leaflet/core`, `react-force-graph-2d`) para `devDependencies` para reduzir o tamanho do slug
- [x] Padronizar script `build` para funcionar de forma agnóstica (`vite build && vite build --config vite.config.server.ts`) sem misturar `npm` e `pnpm`
- [x] Empacotar `server/postgres/migrate.ts` em `dist/server/migrate.mjs` para rodar migrações no dyno de produção sem depender de `tsx` (`devDependencies`)
- [x] Criar `Procfile` na raiz (`release: node dist/server/migrate.mjs` e `web: node dist/server/node-build.mjs`)
- [x] Criar `.slugignore` para excluir artefatos pesados de desenvolvimento (`reports/`, `docs/`, `.github/`, testes, etc.) do slug do Heroku
- [x] Suportar `DATABASE_URL` (padrão do Heroku Postgres) e SSL automático em `server/postgres/client.ts` e na validação de produção em `server/index.ts`
- [x] Alterar default de `DB_PROVIDER` para `"postgres"` em `server/index.ts`, `server/scoring/scoring-routes.ts`, `server/routes/dossier.ts` e `server/dossier/dossier-field-resolver.ts`
- [x] Suportar `REDIS_TLS_URL` (`rediss://`) com TLS em `server/cache/redis.ts`
- [x] Alterar default de `OPENSEARCH_ENABLED` para `"false"` em `server/platform/search/opensearch.ts` (evita tentativa de conexão com `127.0.0.1:9200` em produção)
- [x] Configurar `app.set("trust proxy", 1)` em `server/index.ts` para Heroku Router (`req.ip`, `express-rate-limit` e `req.secure`)
- [x] Adicionar redirecionamento forçado `HTTP -> HTTPS` em produção via `x-forwarded-proto`
- [x] Permitir requisições same-origin (matching `Host`) na proteção CSRF por `Origin`, mantendo bloqueio cross-origin para origens fora de `CORS_ORIGINS`
- [x] Desativar rota `/api/demo` em produção (`NODE_ENV === "production"`)
- [x] Permitir desabilitar worker econômico no processo web via `ECONOMY_WORKER_ENABLED=false` (e desabilitar automaticamente em testes)
- [x] Implementar graceful shutdown completo em `server/node-build.ts` (`server.close()`, `closePgPool()`, `closeRedisClient()`) e timeouts compatíveis com proxy reverso (`keepAliveTimeout = 65s`, `headersTimeout = 66s`)
- [x] Atualizar log de startup em `server/node-build.ts` (remover texto legado `Fusion Starter`)
- [x] Atualizar `.env.example` com todas as variáveis relevantes para produção/Heroku

---

## 2. Hardening de Segurança (Automatizados no Código)

- [x] Proteger proxy de fotos (`/api/politicos/:slug/foto`) contra **SSRF** em `server/security/remoteImage.ts` (bloquear IPs privados, loopback, link-local, metadados de cloud e DNS privado, permitir apenas `http:`/`https:`, validar redirecionamentos), limitar download em **5 MB** (`maxContentLength`) e aceitar apenas `Content-Type` de imagem raster segura (bloquear `image/svg+xml` e `text/html`) + `X-Content-Type-Options: nosniff`
- [x] Corrigir caracteres corrompidos (mojibake) em mensagens de erro de `server/routes/politicians.ts`
- [x] Sanitizar mensagens de erro `500` em produção via `server/security/errors.ts` em `server/routes/infra.ts`, `server/routes/dossier.ts`, `server/routes/politicians.ts`, `server/routes/backfill.ts` e `server/scoring/scoring-routes.ts` para não vazar detalhes internos/SQL
- [x] Restringir `investigationLinks` a `http://`/`https://` e validar `req.params.id` como inteiro positivo em `server/routes/scandalReview.ts` (bloqueio contra URLs `javascript:` / Stored XSS); exigir `https:` em `shouldRedirectPhotoUrl` (`server/routes/politicians.ts`)
- [x] Validar nomes de colunas contra allowlist explícita antes de interpolar SQL em `server/dossier/dossier-field-resolver.ts`
- [x] Adicionar testes automatizados em `server/security/herokuHardening.spec.ts` cobrindo guarda SSRF/imagem, configuração PostgreSQL/Heroku (`DATABASE_URL`/SSL), Redis TLS, sanitização de erros, allowlist SQL, `GET /api/auth/me` e validação de links/IDs em `scandalReview`

---

## 3. Validação Técnica Local (Pré-Deploy)

- [x] `tsc --noEmit` passando sem erros com **`"strict": true`** completo + `noFallthroughCasesInSwitch: true` (`STRICT_TSC_EXIT=0`)
- [x] `vitest run` passando 100% dos testes (**45 arquivos / 149 testes**)
- [x] `vite build` (SPA) e `vite build --config vite.config.server.ts` (`node-build.mjs`, `migrate.mjs`, `worker.mjs` e `economy-refresh.mjs`) concluindo sem erros
- [x] Criado `scripts/verify-prod-bundle.mjs` (`pnpm verify:bundle`) e integrado ao CI (`.github/workflows/ci.yml`) garantindo que todos os imports de runtime de `dist/server/*` existam em `package.json#dependencies`, que não haja import cruzado `client -> server` e que não existam segredos hardcoded no código-fonte
- [x] Criado e executado `scripts/smoke-prod-server.mjs` (`pnpm test:smoke:prod`, integrado ao CI) subindo `dist/server/node-build.mjs` em `NODE_ENV=production` e validando ao vivo 9 cenários: fail-closed sem `CPF_HASH_SECRET`, headers Helmet/CSP sem `X-Powered-By`, `/api/demo` retornando `404`, redirecionamento `HTTP -> HTTPS` (`301`), fallback SPA (`index.html`), API `404` em JSON, `/api/auth/me` retornando `401 no-store`, bloqueio CSRF cross-origin (`403`) e `/api/health` degradado sem vazar credenciais
- [x] `pnpm-lock.yaml` sincronizado com paridade exata ao `package.json` (`21 dependencies` e `88 devDependencies`)
- [x] `Dockerfile` de runtime isolado (copia apenas `dist/`, `server/postgres/schema.sql`, `server/agents/reference-registry.json` e `server/data/`, executando `node dist/server/node-build.mjs` diretamente como PID 1)

---

## 4. Ações Obrigatórias Manuais Antes de Subir no Heroku

### 4.1. Sincronização do Lockfile e Git
- [x] `pnpm-lock.yaml` atualizado com paridade exata ao `package.json` (recomenda-se apenas validar `pnpm install --frozen-lockfile` no CI/Docker)
- [x] Revisar `git status` e commitar as alterações pendentes antes do push para o Heroku (commit local criado na branch `main`, sem incluir `.env` ou `.env.admin-local`)

### 4.2. Segurança de Segredos e Histórico Git (URGENTE)
- [ ] **Rotacionar imediatamente** todas as chaves que estiveram no `.env` dos commits antigos (`6f4c6b9` e `17cb0cb`):
  - `GOOGLE_GEMINI_API_KEY` (revogar no Google AI Studio / Google Cloud e gerar nova)
  - `POSTGRES_URL` / senha do banco anterior
  - `VITE_PUBLIC_BUILDER_KEY` (se ainda utilizada em algum serviço)
- [ ] Se o repositório for público ou compartilhado, **limpar o histórico do Git** removendo `.env` de todos os commits anteriores (ex.: `git filter-repo --path .env --invert-paths` ou BFG Repo-Cleaner) e fazer force-push coordenado.
- [ ] Nunca commitar `.env` nem `.env.admin-local` (já protegidos no `.gitignore`).

### 4.3. Provisionamento no Heroku
- [ ] Criar app no Heroku e anexar **Heroku Postgres** (`heroku addons:create heroku-postgresql:essential-0` ou plano adequado)
- [ ] (Opcional, recomendado para múltiplos dynos) Anexar **Heroku Data for Redis** (`heroku addons:create heroku-redis:mini`) e ativar `REDIS_ENABLED=true`
- [ ] Configurar **Config Vars** obrigatórias no Heroku:
  - `NODE_ENV=production`
  - `DB_PROVIDER=postgres`
  - `CPF_HASH_SECRET=<segredo-aleatorio-de-64-chars-hex>` (gerar com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
  - `CORS_ORIGINS=https://<seu-dominio-ou-app>.herokuapp.com`
  - `ENABLE_DEMO_DATA=false`
  - `OPENSEARCH_ENABLED=false` (a menos que provisione OpenSearch gerenciado)
  - `NEO4J_ENABLED=false` (a menos que provisione Neo4j Aura/gerenciado)
  - `ENRICHMENT_WORKER_ENABLED=false` (preferir worker dedicado ou Heroku Scheduler)
  - `ECONOMY_WORKER_ENABLED=true` (definir `false` no web dyno se escalar para 2+ dynos e mover para Heroku Scheduler)
  - Variáveis opcionais conforme necessidade: `DATAJUD_API_KEY`, `GOOGLE_GEMINI_API_KEY` ou `OPENROUTER_API_KEY`, `SMTP_*`, `WHATSAPP_*`, `OBJECT_STORAGE_MODE=s3` + `S3_*` / `AWS_*`
- [ ] Verificar que o buildpack Node.js está configurado (`heroku/nodejs`) e que a versão do Node respeita `engines.node >= 22.12.0`
- [ ] Conferir logs da fase `release` (`node dist/server/migrate.mjs`) e da inicialização `web` (`heroku logs --tail`)
- [ ] Validar endpoints pós-deploy:
  - `GET https://<app>/api/health` → `200 OK` com `database: "ok"`
  - `GET https://<app>/api/ping` → `200 OK`
  - `GET https://<app>/api/demo` → `404` (desativado em produção)
  - Redirecionamento `http://<app>/` → `https://<app>/` (`301`)
  - Fluxo de login/registro e uma ação autenticada (`POST`) confirmando cookie `Secure; HttpOnly; SameSite=Lax`

---

## 5. Melhorias de Médio Prazo (Padrão de Mercado / Escala)

- [x] Adicionar endpoint `GET /api/auth/me` (com `Cache-Control: no-store` e isenção do rate-limit estrito de mutação de `/api/auth`) e sincronizar estado autenticado em `Header.tsx` e `AdminDashboard.tsx` sem depender apenas de `localStorage("authUser")`
- [x] Remover arquivos legados de SQLite sem referências (`server/db.ts`, `server/schema.sql`, `server/seed.cjs`, `server/seed.ts`, `server/migrate_add_atualizado_em.ts`, `server/test-photos.ts`, `indicadores.json`)
- [x] Isolar workers periódicos em processo dedicado (`server/worker.ts` → `dist/server/worker.mjs`, adicionado ao `Procfile` como `worker:`) e preparar `dist/server/economy-refresh.mjs` para execução em **Heroku Scheduler** (sem escrita em disco em produção)
- [x] Ativar **`"strict": true`** completo no `tsconfig.json` (incluindo declaração tipada `server/types/pg.d.ts`, `strictNullChecks`, `noImplicitAny` e `noFallthroughCasesInSwitch`) com zero erros em todo o projeto
- [x] Criar `app.json` (manifesto oficial do Heroku com stack `heroku-24`, buildpack `heroku/nodejs`, add-on Postgres, formação `web`/`worker` e variáveis obrigatórias)
- [x] Isolar 100% os testes do cliente (removido último import `client -> server` em `client/components/ScandalHomeExplorer.spec.tsx`) e travar essa regra automaticamente em `scripts/verify-prod-bundle.mjs`
- [x] Adicionar alerta de disco efêmero em produção em `server/platform/storage/object-store.ts` e documentar variáveis S3 no `.env.example`
- [ ] Configurar ESLint + verificação de lint no CI (`.github/workflows/ci.yml`) (requer `pnpm add -D eslint` no ambiente local para atualizar lockfile)
- [ ] Separar scripts ETL/backfill de `server/postgres/` para `scripts/etl/` e remover relatórios de smoke test versionados (`reports/`) se não forem mais necessários para documentação/TCC
- [ ] Configurar S3 (`OBJECT_STORAGE_MODE=s3`) se utilizar armazenamento de artefatos em produção (substituindo disco efêmero)

---

## 6. Runbook de Deploy no Heroku (Comandos Prontos)

### 6.1. Gerar segredo seguro para `CPF_HASH_SECRET`
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 6.2. Limpar `.env` do histórico Git (se o repositório for público/compartilhado)
> Faça isso **somente após rotacionar** as chaves expostas nos commits antigos (`6f4c6b9`, `17cb0cb`).
```bash
# Requer git-filter-repo instalado (pip install git-filter-repo)
git filter-repo --path .env --invert-paths
git push --force --all
```

### 6.3. Criar app, provisionar Postgres e configurar Config Vars no Heroku
Substitua `<SEU-APP>` pelo nome do seu app no Heroku e `<SEGREDO_64_HEX>` pelo valor gerado no passo 6.1:
```powershell
heroku login
heroku create <SEU-APP> --stack heroku-24
heroku addons:create heroku-postgresql:essential-0 -a <SEU-APP>

heroku config:set `
  NODE_ENV=production `
  DB_PROVIDER=postgres `
  CPF_HASH_SECRET=<SEGREDO_64_HEX> `
  CORS_ORIGINS=https://<SEU-APP>.herokuapp.com `
  ENABLE_DEMO_DATA=false `
  OPENSEARCH_ENABLED=false `
  NEO4J_ENABLED=false `
  REDIS_ENABLED=false `
  ENRICHMENT_WORKER_ENABLED=false `
  ECONOMY_WORKER_ENABLED=true `
  -a <SEU-APP>
```

### 6.4. Opcional: ativar Redis + Worker isolado (recomendado ao escalar para 2+ dynos web)
```powershell
heroku addons:create heroku-redis:mini -a <SEU-APP>
heroku config:set REDIS_ENABLED=true ECONOMY_WORKER_ENABLED=false -a <SEU-APP>
heroku ps:scale web=2 worker=1 -a <SEU-APP>
```
> Alternativa sem dyno `worker` 24h: adicione o add-on **Heroku Scheduler** e agende o comando `node dist/server/economy-refresh.mjs` a cada hora.

### 6.5. Commit e Deploy
```powershell
git status
git add .
git commit -m "chore: preparar segurança, isolamento e deploy no Heroku"
git push heroku main
heroku logs --tail -a <SEU-APP>
```

### 6.6. Validação Pós-Deploy (Smoke Tests)
```powershell
# 1. Saúde da aplicação e PostgreSQL (esperado: 200 com database="ok")
curl.exe -i https://<SEU-APP>.herokuapp.com/api/health

# 2. Ping simples (esperado: 200)
curl.exe -i https://<SEU-APP>.herokuapp.com/api/ping

# 3. Rota demo desabilitada em produção (esperado: 404)
curl.exe -i https://<SEU-APP>.herokuapp.com/api/demo

# 4. Redirecionamento HTTP -> HTTPS (esperado: 301 para https://)
curl.exe -i http://<SEU-APP>.herokuapp.com/

# 5. Sessão anônima em /api/auth/me (esperado: 401 com Cache-Control: no-store)
curl.exe -i https://<SEU-APP>.herokuapp.com/api/auth/me
```
