# TransBrasil

## Rodando em desenvolvimento

Este projeto roda frontend e backend em processos separados no desenvolvimento:

- Frontend (Vite): `http://localhost:8080`
- Backend (Express API): `http://localhost:3001`

O frontend usa proxy para `/api/*`, então os `fetch('/api/...')` continuam funcionando sem mudança no client.

```bash
corepack pnpm install
corepack pnpm dev
```

Depois disso, abra:

```text
http://localhost:8080
```

O backend fica disponível em porta própria, por exemplo:

```text
GET http://localhost:3001/api/ping
```

Endpoints úteis do módulo político:

```text
GET /api/politicos?activeOnly=true
GET /api/politicos/cobertura-exercicio
GET /api/politicos/cargos-em-exercicio?officeCode=vereador
```

## PostgreSQL + Redis (base da nova arquitetura)

O projeto continua compatível com SQLite, mas já possui a base para operar com PostgreSQL e cache Redis.

### Variáveis de ambiente

```bash
DB_PROVIDER=sqlite # sqlite ou postgres

# PostgreSQL
POSTGRES_URL=postgresql://transbrasil:transbrasil@127.0.0.1:5432/transbrasil
# Alternativa sem URL única:
# POSTGRES_HOST=127.0.0.1
# POSTGRES_PORT=5432
# POSTGRES_USER=transbrasil
# POSTGRES_PASSWORD=transbrasil
# POSTGRES_DB=transbrasil

# Redis (opcional)
REDIS_ENABLED=false
REDIS_URL=redis://127.0.0.1:6379
```

### Aplicar schema PostgreSQL

```bash
npm run db:pg:migrate
```

### Bootstrap de dados legados

O fluxo de bootstrap a partir de SQLite foi desativado no modo PostgreSQL-only.

### Refresh do cache materializado de perfil

```bash
npm run db:pg:profile-cache:refresh
```

### Processar fila de enriquecimento manualmente

```bash
npm run db:pg:enrichment:run
```

### Smoke test PostgreSQL

```bash
npm run test:smoke:postgres
```

Esse teste valida os caminhos principais com `DB_PROVIDER=postgres` e fallback SQLite desativado em:

- listagem de políticos
- cargos eletivos em exercício
- rota de explorar

O schema criado inclui:

- tabela principal `politicians` otimizada para leitura
- rastreabilidade em `politician_field_values` e `politician_field_attempts`
- catálogo de fontes (`source_catalog`)
- auditoria e histórico de score (`politician_score_history`, `politician_score_factors`)
- ingestão raw (`raw_source_payloads`)
- fila de enriquecimento (`enrichment_jobs`)
- cache materializado de perfil (`politician_profile_cache`)

Leitura de politicos (PostgreSQL-only):

- quando `DB_PROVIDER=postgres`, as rotas de politicos usam PostgreSQL como caminho primario
- em caso de erro de consulta PostgreSQL, o backend responde erro (sem fallback SQLite)
- requisicoes de detalhe com `enrich=full` continuam usando o pipeline legado para manter compatibilidade durante a migracao
- os endpoints de cargos eletivos (`/api/politicos/cobertura-exercicio` e `/api/politicos/cargos-em-exercicio`) tambem operam em PostgreSQL-first com fallback para SQLite
- sempre que a sincronizacao de cargos em exercicio roda, o backend faz bump automatico do namespace `elected-offices`, invalidando cache antigo sem scan
- no modo PostgreSQL-first, o backend sincroniza automaticamente os dados de cargos de SQLite -> PostgreSQL antes da leitura (com throttle)
- scoring e indicadores já suportam persistência/consulta PostgreSQL-first mantendo fallback seguro para SQLite quando necessário
- no pipeline de enriquecimento de perfil, `sync_state`, `source_catalog`, `politician_field_values`, `politician_field_attempts` e updates de `detail_json`/`photo_url` já fazem escrita best-effort em PostgreSQL, preservando SQLite como fallback
- durante o sync de índice, `parties` e `politicians` (upsert principal de índice) também já realizam escrita best-effort em PostgreSQL para reduzir drift entre bases
- a semeadura de figuras públicas notáveis também foi ligada ao write best-effort em PostgreSQL (por lote), mantendo SQLite como caminho resiliente
- o estado de sincronização dos cargos eletivos (`sync_state`) também já é espelhado em PostgreSQL para reduzir divergência operacional
- quando `DB_PROVIDER=postgres`, a leitura de `sync_state` dos cargos eletivos também tenta PostgreSQL primeiro, com fallback automático para SQLite
- as sementes TSE (2022 nacional/estadual e 2024 municipal) de `politicians` usadas no fluxo de cargos eletivos também fazem escrita best-effort em PostgreSQL
- no sincronizador SQLite -> PostgreSQL de cargos eletivos, um fingerprint de conteúdo evita `TRUNCATE + recarga` quando os dados efetivos não mudaram
- no sincronizador SQLite -> PostgreSQL de cargos eletivos, o fingerprint é o critério primário para decidir recarga (não apenas `MAX(updated_at)`)
- as rotas de diagnóstico do dossiê (`/api/dossier/field-status` e `/api/dossier/attempts/:slug`) já operam em PostgreSQL-first com fallback para SQLite
- no módulo de scoring, o fallback para SQLite reduz tentativas repetidas de leitura PostgreSQL quando a conexão está indisponível
- o resolvedor de campos do dossiê (`server/dossier/dossier-field-resolver.ts`) já tenta PostgreSQL primeiro nas estratégias de aliases e fuzzy, com fallback para SQLite
- o enriquecedor principal do dossiê (`server/dossier/dossier-enricher.ts`) já tenta PostgreSQL primeiro para busca/persistência e mantém fallback SQLite

### Endpoint de diagnóstico de infraestrutura

```text
GET /api/infra/status
```

Esse endpoint informa provedor de banco ativo, status de conexão com PostgreSQL (quando habilitado) e status do Redis.

Endpoints operacionais adicionais (quando `DB_PROVIDER=postgres`):

```text
GET  /api/infra/enrichment/missing-required?limit=200
POST /api/infra/enrichment/enqueue-missing?limit=2000
POST /api/infra/enrichment/run-worker?batchSize=100
POST /api/infra/profile-cache/refresh
```

Endpoints de observabilidade de cache:

```text
GET  /api/infra/cache/metrics
POST /api/infra/cache/metrics/reset
GET  /api/infra/cache/namespace?namespace=politicians
POST /api/infra/cache/namespace/bump?namespace=politicians
POST /api/infra/cache/namespace/bump?namespaces=politicians,explore,legislative,indicadores
```

Worker automatico opcional no backend:

```bash
ENRICHMENT_WORKER_ENABLED=true
ENRICHMENT_WORKER_INTERVAL_MS=30000
ENRICHMENT_WORKER_BATCH_SIZE=100
```

TTL de cache Redis para leituras de politicos (opcional):

```bash
REDIS_POLITICIANS_LIST_TTL_SECONDS=30
REDIS_POLITICIANS_DETAIL_TTL_SECONDS=120
REDIS_POLITICIANS_FACETS_TTL_SECONDS=300
REDIS_POLITICIANS_RESOLVER_TTL_SECONDS=120
```

TTL de cache Redis para Explore e Legislativo (opcional):

```bash
REDIS_EXPLORE_RESULTS_TTL_SECONDS=30
REDIS_EXPLORE_SUGGESTIONS_TTL_SECONDS=45

REDIS_LEGISLATIVE_LIST_TTL_SECONDS=45
REDIS_LEGISLATIVE_MATTER_TTL_SECONDS=120
REDIS_LEGISLATIVE_AGENDA_TTL_SECONDS=60
REDIS_INDICADORES_TTL_SECONDS=120
REDIS_ELECTED_OFFICES_COVERAGE_TTL_SECONDS=120
REDIS_ELECTED_OFFICES_LIST_TTL_SECONDS=120

# throttle da sincronizacao SQLite -> PostgreSQL para cargos eletivos
PG_ELECTED_OFFICES_SYNC_MIN_INTERVAL_MS=30000
```

## Observações

- O arquivo `client/pages/RadarRegional.tsx` precisa permanecer em UTF-8.
- O `vite.config.ts` usa `optimizeDeps.noDiscovery = true` para evitar travamentos e alto consumo de memória no `vite dev`.
- A cobertura de cargos eletivos em exercício ainda é parcial em volume total, mas já cobre todos os tipos de cargo: Câmara, Senado, TSE 2022 (presidência, governos estaduais, deputado estadual e distrital) e parte do municipal derivado do TSE 2024 já indexado.
