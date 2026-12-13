# Lista 5 — Rodada 4 (itens 16–20, operação pós-deploy)

Implementação local, sem commit/push/deploy, sem banco de produção, sem
segredos, nenhum envio externo. Código em `server/lista5/rodada4/` +
`scripts/`; edição cirúrgica nos arquivos compartilhados
(`server/index.ts`: logger + montagem do router + log do error handler;
`server/routes/health.ts`: usa o health profundo; `server/worker.ts`:
heartbeat; `server/postgres/schema.sql`: tabela `import_reports`;
`package.json`: scripts `ops:*`).

Regra de leitura: código local pronto ≠ operação em produção. Cada item só
vale depois de deploy + migração + verificação no ambiente real.

## Item 16 — Health check profundo

**Entregue.** `GET /api/health` mantém o contrato
(`status/application/database/redis/redisRequired/checkedAt`) e ganha
`checks` (banco com latência, Redis, worker, idade dos dados) +
`degradedReasons`. Degradado ≠ fora do ar: HTTP 503 só em falha crítica
(banco fora ou Redis obrigatório fora); worker parado ou dado velho
respondem 200 com `status:"degraded"` e o motivo listado — o Coolify não
reinicia um site que está servindo o último dado, mas o monitoramento vê
o problema. Estados honestos: `unknown` (heartbeat nunca registrado /
banco fora, sem chute), `not_configured` (schema sem `sync_state`),
`disabled` (Redis opcional desligado), `stale` (passou do limite).
Limites por env: `HEALTH_WORKER_STALE_SECONDS` (180),
`HEALTH_DATA_STALE_HOURS` (36, auto-sync roda 2×/dia),
`WORKER_HEARTBEAT_EXPECTED=true` faz a ausência de heartbeat degradar
(ligar no Coolify depois do primeiro deploy com heartbeat). O worker
passa a gravar heartbeat em `sync_state` a cada 60s
(`startWorkerHeartbeat` em `server/worker.ts`); a última coleta é o mais
recente entre `sync_state` e `import_reports`. Nenhum segredo/URL/host
sai na resposta — só estados, idades e latência.

**Evidência.** `server/lista5/rodada4/health.spec.ts` (11 testes:
fresco, stale não-crítico, crítico, Redis obrigatório×opcional,
unknown/not_configured, sonda única, fallback sem schema, não-vazamento,
heartbeat start/stop e falha sem derrubar o worker) +
`server/routes/health.spec.ts` existente (4 testes) verde sem alteração —
o contrato antigo foi preservado.

**Lacuna.** Heartbeat só existe depois que o worker novo subir; até lá o
health mostra `worker: unknown` (honesto, não degrada). Idade dos dados
mede a última coleta registrada, não a frescura de cada fonte individual.

## Item 17 — Relatório de importação

**Entregue.** Modelo único (`importReports.ts`): importador, status
`ok|partial|error`, linhas lidas/inseridas/atualizadas/rejeitadas,
duração, `errorCode` sanitizado (nunca mensagem crua de provedor) e
`details` sem campo sensível. Tabela `import_reports` no `schema.sql`
(índices por importador/data). `withImportReport(repo, importer, run)`
cronometra, registra inclusive em erro (com contagens parciais se o
importador anexar `error.counts`), relança o erro original e nunca
derruba a importação se o registro falhar. Rota admin de leitura:
`GET /api/admin/importacoes/relatorios?limite=50&importador=...`
(`requireAdmin`, `no-store`, resumo por importador; tabela não migrada ou
vazia viram `lacuna` explícita, não 500 nem lista fingindo sucesso).

**Evidência.** `importReports.spec.ts` (9 testes: ok/partial/error,
sanitização, registro falhando sem derrubar, validação, SQL
parametrizado com limite saneado, resumo, anônimo 401 com o
`requireAdmin` real, admin lista+resumo, tabela ausente → lacuna).

**Lacuna.** Nenhum importador real foi ligado nesta rodada (por desenho):
cada um adota `withImportReport` na sua próxima manutenção — exemplo no
cabeçalho de `importReports.ts`. Até lá a rota responde a lacuna
"nenhum relatório registrado ainda". Migração (`db:pg:migrate`) é passo
de deploy.

## Item 18 — Backup e restauração testados em staging

**Entregue.** `scripts/backup-postgres.mjs` (`npm run ops:backup`):
`pg_dump -Fc` com a URL só por ambiente (não aparece em `ps`/log),
arquivo `0600` em `BACKUP_DIR` (padrão `./backups`, dir `0700`),
manifesto JSON ao lado (sha256, tamanho, versão do pg_dump, só o nome do
banco), auto-verificação pós-dump e retenção `BACKUP_KEEP` (7).
`scripts/restore-postgres-staging.mjs` (`npm run ops:restore:staging`):
trava que só aceita `RESTORE_TARGET=staging` +
`RESTORE_CONFIRM=restaurar-staging` + banco de destino sem "prod" no
nome; verifica integridade (manifesto × sha256 × tamanho × cabeçalho
`PGDMP`) antes de qualquer restore; `pg_restore --clean --if-exists`;
checagem pós-restore contando `politicians`/`legislative_matters`/
`sync_state` e recusando banco com `politicians` vazio. Lógica pura em
`scripts/lib/backup-manifest.mjs`.

**Evidência.** `node scripts/lib/backup-manifest.check.mjs` verde:
dump válido passa; truncado, conteúdo trocado (mesmo tamanho), SQL texto
no lugar de custom, manifesto inválido/ausente reprovam; trava de
restore recusa produção/sem confirmação/banco "prod"; retenção poda os
antigos. Scripts sem env recusam com exit 1 sem gerar nada (verificado).

**Lacuna (honesta).** Este ambiente não tem Postgres nem Docker
(`pg_dump`/`psql`/`docker` ausentes): **o ciclo real
backup → restore em staging NÃO foi executado** e nenhum resultado dele é
afirmado. Passo de staging, na máquina com Postgres:
1. `DATABASE_URL=<staging> BACKUP_DIR=/tmp/backups npm run ops:backup`
2. `RESTORE_TARGET=staging RESTORE_CONFIRM=restaurar-staging STAGING_DATABASE_URL=<staging-descartável> npm run ops:restore:staging -- /tmp/backups/<arquivo>.dump`
3. Conferir as contagens impressas contra o banco de origem e só então
   agendar o backup recorrente (cron/Coolify) + cópia fora do servidor —
   backup no mesmo disco não protege contra perda do servidor.

## Item 19 — Logs estruturados com request-id

**Entregue.** `server/lista5/rodada4/logger.ts`: uma linha JSON por
evento em stdout (o Coolify coleta stdout do container), `LOG_LEVEL`
configurável, `req.log` filho com `requestId` (reaproveita
`x-request-id` válido do proxy/cliente, senão UUID; devolvido no header
da resposta). Middleware loga `http_request` (método, caminho **sem
query string**, status, duração; health/ping só em debug salvo erro).
Sem dado pessoal: sem IP, cookie, Authorization, corpo ou busca.
Redação recursiva de campos sensíveis (`password/token/secret/cpf/...`)
e máscara de credencial embutida em URL dentro de qualquer string —
inclusive `redis://:senha@host` (usuário vazio), caso que o teste pegou
vazando na primeira versão e foi corrigido. `Error` vira só
`name`/`code`. Error handler do `index.ts` passou a logar via `req.log`.

**Evidência.** `logger.spec.ts` (7 testes: formato JSON, redação +
máscara, Error sanitizado, nível/child, request-id válido/inválido,
middleware sem query/IP e com header de resposta).

**Lacuna.** Os `console.log` antigos espalhados pelo servidor/worker
continuam como estão (migrar tudo é outra rodada); o que é novo e o
caminho de requisição/erro já nascem estruturados. Worker ainda não usa
o logger (só o heartbeat novo, silencioso salvo falha).

## Item 20 — Checklist de lançamento executável (smoke pós-deploy)

**Entregue.** `scripts/smoke-pos-deploy.mjs`
(`npm run ops:smoke:pos-deploy -- --base-url https://...`, ou
`SMOKE_BASE_URL`; `--sem-producao` pula o check de demo; `--json` para
relatório máquina). Só GETs anônimos, sem credencial, sem escrita.
Checks: `/api/ping` 200; `/api/health` profundo (503 reprova, degradado
200 é aviso, health sem bloco `checks` reprova como "deploy antigo");
`/api/demo` 404 em produção; `/api/auth/me` 401 anônimo; rota nova
`/api/admin/importacoes/relatorios` 401 anônimo (404 = deploy antigo);
rota API inexistente 404 JSON. Relatório com veredito
`aprovado|aprovado-com-avisos|reprovado` e exit code correspondente.
Lógica pura em `scripts/lib/smoke-checks.mjs`.

**Evidência.** `node scripts/lib/smoke-checks.check.mjs` verde com mock:
tudo ok aprova; degradado-mas-no-ar avisa sem reprovar; 503, demo
aberto, auth aceita, deploy antigo e rede fora reprovam com diagnóstico.
**Não foi executado contra produção** (nem contra rede alguma) nesta
rodada, por desenho.

**Lacuna.** Rodar de verdade é passo do deploy:
`npm run ops:smoke:pos-deploy -- --base-url https://transparenciabr.website`
logo após subir, e guardar o relatório. Smoke anônimo não prova fluxo
logado/admin de verdade — isso continua manual/checklist de publicação.

## Validação desta rodada

- `npx vitest --run server/lista5/rodada4 server/routes/health.spec.ts`:
  31 testes verdes (27 novos + 4 existentes do health).
- `npm run ops:check` (backup-manifest + smoke-checks): verde.
- `npx tsc --noEmit`: limpo (exit 0).
- `npm run build:server`: verde; bundle contém a rota nova, o logger e o
  heartbeat do worker.
- Servidor compilado subido localmente (sem banco, de propósito) e smoke
  executado contra ele (`--sem-producao`): ping/auth-anônima/admin-anônimo/
  404-JSON OK; health reprovou com 503 "banco indisponível" — o
  comportamento correto sem Postgres local, com `checks` completos,
  `x-request-id` na resposta e linhas JSON `http_request` no stdout.
  Produção não foi tocada.
