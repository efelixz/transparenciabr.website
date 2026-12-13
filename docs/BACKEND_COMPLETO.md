# Backend completo (pré-Coolify) — operação

Mapa do backend do transparenciabr.website depois da frente
"antes do Coolify vamos montar o backend completo" (2026-12-13).
Regra de sempre: dado só com fonte; lacuna nomeada, nunca preenchida;
nada publica/envia sozinho; segredo só no Coolify, nunca no repo.

## Serviços (docker-compose.prod.yml)

| Serviço | O que é | Porta | Saúde |
|---|---|---|---|
| `web` | Express (API + SPA pré-renderizada), `RUN_MIGRATIONS_ON_START=true` aplica `schema.sql` antes de escutar | só `expose 3000` (Traefik do Coolify roteia) | healthcheck `GET /api/ready` |
| `worker` | `dist/server/worker.mjs`: auto-sync, economia, ANP, blog (flag), enrichment (flag), heartbeat | nenhuma | healthcheck por arquivo `/tmp/worker-heartbeat` (<180s) |
| `postgres` | PostgreSQL 17, volume `transparenciabr_pgdata` | **nenhuma exposta** | `pg_isready` |
| `redis` | Redis 7 com senha, cache + rate-limit | **nenhuma exposta** | `redis-cli ping` |

Todos: `restart: unless-stopped`, `no-new-privileges`, limites de
RAM/CPU, log `json-file` com rotação (10 MB × 3), `stop_grace_period`
30s. Rede `transparenciabr_internal` (bridge). Ela **não** é
`internal: true` de propósito: web/worker precisam de saída para as
APIs oficiais (Câmara, Senado, PNCP, ANP...). Banco e Redis não têm
porta publicada; só falam dentro da rede do compose.

## Ordem de subida

1. `postgres` e `redis` sobem e ficam `healthy`.
2. `web` sobe: entrypoint roda a migração (`dist/server/migrate.mjs`,
   transacional, `schema.sql` idempotente — `IF NOT EXISTS` em tudo),
   valida a config de produção (falha fechada sem `CORS_ORIGINS` https,
   `CPF_HASH_SECRET` ≥32, Redis autenticado, sem demo data) e só então
   escuta. Sem Redis respondendo, não escuta.
3. `worker` sobe em paralelo; o auto-sync espera o schema
   (`waitForDatabaseSchema`) e, se o banco estiver vazio/parcial e
   `AUTO_SYNC_BOOTSTRAP_ON_EMPTY=true`, faz a carga inicial sozinho.
4. Conferir: `GET /api/ping` (liveness), `GET /api/ready` e
   `GET /api/health` (readiness/veredito: 503 só se banco ou Redis
   obrigatório caírem; worker parado/dado velho = `degraded` com 200 e
   `degradedReasons`; nenhum segredo/URL na resposta).

Migração manual (fora do entrypoint): `pnpm db:pg:migrate`.
Rodar de novo é seguro (idempotente); não há migração destrutiva.

## API — o que existe

- **Pública de leitura**: políticos (lista/detalhe/foto/votos/gastos/
  evidências), legislativo, escândalos + monitoramento, economia,
  indicadores, contratos PNCP, busca, explorar, cargos em exercício,
  combustível/transporte locais, supersalários, simulador, blog
  publicado + RSS + sitemap/robots, promessas por político
  (`/api/rodada2/promessas/:slug`, agora do Postgres), resumo agregado
  de zeladoria, API pública/exportação CSV (`/api/publico/v1`,
  datasets `politicos` e `contratos`, colunas públicas explícitas,
  rate-limit por IP hasheado).
- **Conta** (`/api/auth`): cadastro neutro (202 sempre, sem enumerar),
  verificação de e-mail (token SHA-256, uso único; exigência no login
  só com `REQUIRE_EMAIL_VERIFICATION=true` + SMTP), login com 2FA TOTP
  admin (setup/confirmação/desativação, códigos de recuperação),
  recuperação de senha, perfil/configurações, exclusão LGPD
  transacional (inclui as tabelas de alertas internos), logout.
- **Engajamento** (logado): comentários e reações.
- **Alertas internos** (`/api/rodada3/alertas/*`, logado): assinatura
  com opt-in explícito, pausar/reativar/cancelar, notificações internas
  deduplicadas. **Nenhum envio externo** (e-mail/push não existem).
- **Bootstrap de admin** (`ADMIN_EMAILS`, lista separada por vírgula,
  definida só no Coolify): e-mail exato da lista vira `role='admin'`
  no cadastro ou no próximo login bem-sucedido; sem a variável
  ninguém vira admin; o cliente não tem campo para pedir admin
  (schema `.strict()` recusa `role=admin`); tirar um e-mail da lista
  **não rebaixa** quem já é admin (rebaixar é ação deliberada no
  banco). Passo de Jefferson: cadastrar a conta no site com o e-mail
  dele, definir `ADMIN_EMAILS` no Coolify com esse e-mail,
  redeploy/login e ativar o 2FA.
- **Admin** (tudo sob `requireAdmin`, e o gate global cobre `/api/admin/*`
  em qualquer caixa): infra/cache/enrichment, backfill, dossiês e
  envios, revisão de escândalos, moderação de resumos de IA, logs,
  relatórios de importação (`GET /api/admin/importacoes/relatorios`),
  revisão do blog (aprovar/rejeitar com revisor registrado), filas de
  correção/zeladoria, assinaturas/outbox da newsletter (e-mail
  mascarado), cadastro/transição de promessas.

## Filas persistidas (Postgres, gate mantido)

| Fila | Tabela(s) | Escrita pública | Revisão |
|---|---|---|---|
| Alertas internos | `rodada3_assinaturas_alerta`, `rodada3_outbox_notificacoes` | só logado, opt-in | — (interno) |
| Correção cidadã | `citizen_corrections` | flag `CORRECOES_PUBLICAS_ENABLED` (off) + honeypot/tempo mínimo/rate-limit; nasce `pendente` | admin, decisão com justificativa + trilha |
| Zeladoria | `zeladoria_reports` | flag `ZELADORIA_PUBLICA_ENABLED` (off) + mesmas proteções; nasce `pendente` | admin; aprovar não publica nem encaminha |
| Newsletter | `newsletter_subscriptions`, `newsletter_outbox` | flag `NEWSLETTER_ASSINATURA_ENABLED` (off) + opt-in explícito versionado; descadastro neutro | admin enfileira edição aprovada na outbox **local**; envio externo não existe |
| Promessas | `politician_promises` | nenhuma (só admin cadastra) | transição só com evidência + contraditório |

Abrir qualquer escrita pública é decisão de Jefferson com revisor
nomeado — o backend está pronto, a flag é o interruptor.

## Worker e agendamentos

| Job | Quando | Trava de execução única |
|---|---|---|
| Auto-sync (políticos, executivo Planalto, cargos, legislativo, votos `AUTO_SYNC_VOTES_DAYS`d, PNCP `AUTO_SYNC_PNCP_DAYS`d, economia) | cron `AUTO_SYNC_CRON` (09h/20h SP) + bootstrap se vazio; passo desligável via `AUTO_SYNC_DISABLED_STEPS` | advisory lock Postgres |
| Economia | intervalo `ECONOMY_INTERVAL_MS` (15 min; fonte só fora da janela de frescor) | advisory lock próprio + relatório `economia:indicadores` |
| Monitoramento jornalístico → fila editorial | cron `MONITORING_CRON` (07:15/19:15 SP), `MONITORING_ENABLED` | em processo + advisory lock; nunca promove item (gate editorial) |
| ANP combustível | ter 06:30 SP (`ANP_IMPORT_*`) | em processo + advisory lock |
| Blog (coleta → rascunho em revisão) | `BLOG_ENABLED=true` (padrão desligado), a cada `BLOG_INTERVAL_MS` | em processo + advisory lock |
| Enrichment | `ENRICHMENT_WORKER_ENABLED=true` (ligar em **um** processo só: web ou worker) | fila com `FOR UPDATE SKIP LOCKED` |
| Heartbeat | 60s em `sync_state` + arquivo local | — |

Todo coletor automático (auto-sync, economia, ANP, monitoramento e
blog se ligado) registra relatório em `import_reports` (linhas
lidas/inseridas/atualizadas/rejeitadas, duração, erro sanitizado);
upsert não separa inserido/atualizado, então vai em "atualizadas" sem
inventar a divisão. Idade por fonte: admin
`GET /api/admin/importacoes/relatorios` (resumo com `ageSeconds`) e
`GET /api/health` → `checks.data.byImporter`. Importadores manuais
(TSE bens/doações, DataJud, assembleias, notícias...) ainda não
registram — adotam na manutenção de cada um. Tabela completa
(diário/semanal/manual com comando e frequência) em
[`ATUALIZACAO_DIARIA.md`](ATUALIZACAO_DIARIA.md); ordem pós-deploy em
`docs/CHECKLIST_PUBLICACAO.md`.

O orquestrador antigo `server/postgres/scheduler.ts` (exec de
`npx tsx`, cron de TSE diário sem trava nem relatório) foi **removido**
na Frente C — o agendamento real é o worker acima.

## Variáveis de ambiente

Fonte da verdade: `.env.example` (sem valores de segredo). No compose
de produção, web e worker já recebem tudo que o código lê, incluindo
`TOTP_ENCRYPTION_KEY`, `REQUIRE_EMAIL_VERIFICATION`, flags das filas,
`BLOG_*`, `ANP_*`, `SITE_URL`, `TRUST_PROXY_HOPS`. Obrigatórias no
Coolify: `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `CPF_HASH_SECRET`
(≥32), `CORS_ORIGINS` (https). Opcionais conforme o recurso:
`SMTP_*` (verificação/recuperação/dossiê), `DATAJUD_API_KEY`,
`GOOGLE_GEMINI_API_KEY`/`OPENROUTER_API_KEY` (economia; sem chave,
regras rotuladas), `WHATSAPP_*`, `S3_*`/`OBJECT_STORAGE_*`.

## Backup e logs

- Backup: `pnpm ops:backup` (pg_dump `-Fc` + manifesto sha256, dump
  0600, poda por `BACKUP_KEEP`); restore só em staging
  (`pnpm ops:restore:staging`, com trava anti-produção). **Falta**
  destino externo cifrado + teste de restore real (decisão/infra).
- Logs: JSON em stdout com request-id e redação (web); worker loga
  ciclo/resumo sem mensagem crua de provedor. Rotação no compose.

## Verificar saúde (pós-deploy)

```bash
curl -s https://transparenciabr.website/api/ping
curl -s https://transparenciabr.website/api/ready
curl -s https://transparenciabr.website/api/health   # checks.worker/data
# admin logado:
curl -s https://transparenciabr.website/api/admin/importacoes/relatorios
pnpm ops:smoke:pos-deploy   # com SMOKE_BASE_URL apontando p/ produção
```

## O que ainda depende de fora (não fingido)

Ver seção "Backend completo (pré-Coolify)" em
`docs/CHECKUP_CHECKLIST.md`: segredos no Coolify, SMTP + ativação da
verificação de e-mail, chave TOTP + setup do admin, revisor editorial
do blog e das filas, flags de escrita pública, backup externo,
importações manuais pós-deploy e cobertura de dados.
