# Atualização diária — o que coleta sozinho, o que é manual

Auditoria da Frente C (2026-12-13). Regra que decide a tabela: **só entra
no automático coletor com idempotência comprovada** (upsert/dedupe —
reexecutar não duplica nem apaga curadoria), trava entre processos
(advisory lock do Postgres) e relatório em `import_reports`. Coletor sem
isso fica manual, com comando exato e frequência recomendada abaixo —
nunca agendado "no escuro".

Tudo aqui é **código local**: nada foi commitado, publicado ou executado
em produção por esta frente. Ligar em produção = deploy do worker com as
flags da seção final conferidas no Coolify.

## Tabela-resumo

### Atualiza sozinho — diário (ou mais frequente)

| Coletor | Quando (padrão) | Janela | Configuração | Relatório (`importer`) |
|---|---|---|---|---|
| Políticos federais (Câmara+Senado) | auto-sync 09:00 e 20:00 SP | cadastro vigente completo | `AUTO_SYNC_CRON`, `AUTO_SYNC_TIMEZONE` | `federal:politicos` |
| Executivo em exercício (Planalto: presidente/vice/ministros) | idem | vigente | idem | `executivo:cargos` |
| Cargos federais em exercício | idem | vigente | idem | `federal:cargos-em-exercicio` |
| Matérias legislativas federais | idem | recentes da fonte | idem | `federal:legislativo` |
| Votações nominais Câmara+Senado | idem | últimos `AUTO_SYNC_VOTES_DAYS` dias (padrão 7, sobreposição p/ registro tardio) | `AUTO_SYNC_VOTES_DAYS`, `AUTO_SYNC_VOTES_LIMIT` | `federal:votos-nominais` |
| Contratos PNCP | idem | `AUTO_SYNC_PNCP_DAYS` dias p/ trás (padrão 1 = ontem+hoje; bootstrap ≥3) | `AUTO_SYNC_PNCP_DAYS` | `pncp:contratos` |
| Economia (séries BCB/IBGE + relatório diário) | a cada `ECONOMY_INTERVAL_MS` (padrão 15 min; fonte só é consultada fora da janela de frescor de 3h) + passo forçado no auto-sync | séries oficiais | `ECONOMY_WORKER_ENABLED`, `ECONOMY_INTERVAL_MS` | `economia:indicadores` |
| Monitoramento jornalístico (GDELT/Google Notícias → **fila editorial**) | 07:15 e 19:15 SP | manchetes recentes da consulta | `MONITORING_ENABLED`, `MONITORING_CRON`, `MONITORING_TIMEZONE` | `monitoramento:coleta` |
| Blog — coleta → **rascunho** (nunca publica) | **desligado por padrão**; se `BLOG_ENABLED=true`, a cada `BLOG_INTERVAL_MS` (padrão 3h) | feeds configurados | `BLOG_ENABLED`, `BLOG_INTERVAL_MS`, `BLOG_MAX_DRAFTS_PER_RUN` | `blog:coleta-rascunhos` |

Passos do auto-sync podem ser desligados um a um sem parar o ciclo:
`AUTO_SYNC_DISABLED_STEPS=pncp_contracts,federal_votes` (nomes:
`federal_politicians`, `executive_offices_planalto`, `elected_offices`,
`federal_legislative`, `federal_votes`, `pncp_contracts`,
`economy_indicators`). Bootstrap: com banco vazio/parcial e
`AUTO_SYNC_BOOTSTRAP_ON_EMPTY=true`, o primeiro ciclo roda na subida do
worker, sem esperar o cron.

### Atualiza sozinho — semanal

| Coletor | Quando (padrão) | Janela | Configuração | Relatório |
|---|---|---|---|---|
| ANP combustível (preço médio por município) | terça 06:30 SP | arquivos das últimas 4 semanas (rodada perdida se recupera na seguinte) | `ANP_IMPORT_ENABLED`, `ANP_IMPORT_CRON`, `ANP_IMPORT_TIMEZONE` | `anp:combustivel` (+ auditoria própria por arquivo) |

Semanal porque a fonte (SHPC/ANP) publica em ciclo semanal e a janela
cobre 4 semanas: rodar diário só rebaixaria os mesmos CSVs grandes.
Quem quiser diário pode mudar `ANP_IMPORT_CRON` — é idempotente.

### Manual — comando exato e frequência recomendada

| Coletor | Comando | Frequência recomendada | Por que não é automático |
|---|---|---|---|
| Executivo completo (TSE eleitos, ex-presidentes, mesas diretoras, autoridades) | `pnpm db:pg:import:executivo` (opções `--sem-tse`, `--tse-ano=2022`, `--dry-run`) | mensal e após posse/troca de mesa | Baixa ZIP completo do TSE e consulta mesa do Senado cargo a cargo; pesado p/ diário. O recorte leve (Planalto) já é diário |
| TSE eleitos (geral/municipal) | `pnpm db:pg:import:tse:geral-2022` / `tse:municipal-2024` / `tse:geral-2026` | por eleição + retificações (semanal no período eleitoral) | Arquivo eleitoral fechado por ano; reimportar diário não traz dado novo e custa download grande |
| TSE bens declarados | `pnpm db:pg:import:tse:assets:2022` (ou `:2024`, `:2026`) | por eleição + retificações | Idem |
| TSE doações | `pnpm db:pg:import:tse:donations:2022` (ou `:2024`, `:2026`) | por eleição; semanal na campanha | Idem |
| Assembleias estaduais (só MG e AM integradas; 25 UFs sem coletor) | `pnpm db:pg:import:assemblies:mg` / `:am` | semanal | Cobertura parcial (2/27) e sem janela incremental comprovada por UF; automatizar fingiria cobertura nacional |
| DataJud/CNJ (processos) | `pnpm db:pg:import:datajud` (exige `DATAJUD_API_KEY`) | semanal, fora de pico | Depende de chave do CNJ e de limites da API; sem chave o coletor recusa (honesto) |
| Remuneração | `pnpm db:pg:import:remuneracao` | mensal | Fonte publica em ciclo mensal; sem janela incremental diária |
| Gastos públicos (camada oficial) | `pnpm db:pg:import:gastos-publicos` | mensal | Consolidação por período; ver `docs/GASTOS_DINHEIRO_PUBLICO.md` |
| Despesas do Senado | `pnpm db:pg:import:senado-expenses` | mensal | Publicação mensal da fonte |
| Biografias/atividade/histórico da Câmara | `pnpm db:pg:import:camara-biographies` · `camara-activity` · `camara-history` | mensal (atividade: semanal em sessão) | Varredura por parlamentar, sem janela incremental; o cadastro básico já atualiza diário |
| Perfis do Senado | `pnpm db:pg:import:senado-profiles` | mensal | Idem |
| RREO estados | `pnpm db:pg:import:rreo-estados` | bimestral (ciclo do RREO) | Relatório fiscal bimestral da fonte |
| Figuras públicas notáveis (seed curado) | `pnpm db:pg:import:notable` | quando a curadoria mudar | É seed editorial, não coleta |
| Notícias por político | `pnpm db:pg:import:news` | diário manual ou semanal, supervisionado | Sem relatório/trava próprios ainda e vínculo notícia–político exige conferência; não entra no automático sem essas duas coisas |
| **Harvest oficial de escândalos** | `pnpm scandals:harvest:official` | **só supervisionado, no máximo semanal, e só com revisor de plantão** | Grava direto na tabela pública `scandals` e no cache servido ao público, com status jurídico inferido por palavra-chave (inclusive "condenado") e sobrescreve timeline/documentos em conflito de slug. Sem gate editorial = não automatiza. O caminho seguro é o monitoramento p/ fila editorial (automático, acima) |
| Seed de dossiês documentados | `pnpm scandals:dossies:seed` | quando a curadoria mudar | Entra na fila editorial aguardando revisão dupla; reexecutar não sobrescreve progresso (`DO NOTHING`) |
| Coleta de monitoramento avulsa | `pnpm scandals:monitoramento:coletar` | sob demanda (o agendamento já cobre) | Mesmo coletor do automático, p/ rodar fora da janela |
| Backfills históricos (votos legislatura, TSE antigo, fotos, scores) | comandos em `docs/BACKFILL_HISTORICO.md` e `docs/CHECKLIST_PUBLICACAO.md` | janelas fora de pico, uma vez por recorte | Carga histórica é operação assistida, não rotina |

Importadores manuais ainda **não** registram em `import_reports` (adotam
na manutenção de cada um, com `withImportReport` — exemplo no cabeçalho
de `server/lista5/rodada4/importReports.ts`). Até lá, a idade deles se
confere no `sync_state`/log da execução manual.

## Travas, relatórios e idade dos dados

- **Trava entre processos**: todo coletor automático usa advisory lock
  do Postgres (`transparenciabr:auto-sync`, `:anp-import`,
  `:blog-collect`, `:economy-refresh`, `:monitoring-collect`). Dois
  workers (ou web+worker na economia) não coletam em dobro: quem não
  pega a trava pula a rodada e a próxima janela cobre.
- **Relatório**: cada rodada automática grava em `import_reports`
  (lidas/inseridas/atualizadas/rejeitadas, duração, status
  `ok|partial|error`, erro sanitizado). Upsert não separa inserido de
  atualizado — vai em "atualizadas", sem inventar a divisão. Rodada de
  economia "tudo fresco" não gera relatório (não houve consulta à
  fonte), p/ o admin não virar ruído de 15 em 15 min.
- **Idade visível**:
  - Admin (logado): `GET /api/admin/importacoes/relatorios` — resumo por
    importador com `lastFinishedAt` **e `ageSeconds`**.
  - Público/ops: `GET /api/health` → `checks.data` (última coleta geral
    + `byImporter[]` com idade e status da última execução de **cada**
    fonte, ordenado do mais velho p/ o mais novo) e `checks.worker`
    (heartbeat). Dado velho degrada (`status: "degraded"`, HTTP 200);
    503 só p/ banco/Redis obrigatório fora. Limites:
    `HEALTH_DATA_STALE_HOURS` (padrão 36h), `HEALTH_WORKER_STALE_SECONDS`
    (padrão 180s), `WORKER_HEARTBEAT_EXPECTED=true` no web.

## Gates editoriais (não negociáveis no automático)

- **Blog**: coleta gera **rascunho** na fila de revisão; publicação só
  com revisor registrado (gate em `server/blog/core.ts`). Coleta
  desligada por padrão (`BLOG_ENABLED=false`) até Jefferson nomear o
  revisor e aprovar a frequência.
- **Monitoramento**: item nasce "monitoramento / notícia não confirmada"
  na fila editorial. Sair de monitoramento exige documento primário +
  vínculo pessoa–documento + contraditório + **revisão dupla** (quem
  monta não aprova). A coleta automática não promove nada.
- **Harvest oficial**: fora do automático pelo motivo da tabela manual.

## O que foi removido nesta frente

`server/postgres/scheduler.ts` — orquestrador antigo, não ligado a
nenhum processo, que executava `npx tsx` de importadores pesados em cron
(TSE bens/doações **diário**, CGU, DataJud, notícias, escândalos a cada
8h) sem trava nem relatório. Era uma armadilha: bastava alguém rodá-lo
achando que era "o agendador". O agendamento real é o worker
(`server/worker.ts`) descrito acima.

## Pendências de Jefferson (Coolify, sem segredo no chat)

1. Conferir no serviço **worker**: `AUTO_SYNC_ENABLED=true`,
   `ANP_IMPORT_ENABLED=true`, `MONITORING_ENABLED=true`,
   `ECONOMY_WORKER_ENABLED=true` (padrões do compose já são esses;
   janelas/crons opcionais: `AUTO_SYNC_VOTES_DAYS`, `AUTO_SYNC_PNCP_DAYS`,
   `AUTO_SYNC_DISABLED_STEPS`, `ECONOMY_INTERVAL_MS`, `MONITORING_CRON`).
2. No serviço **web**: `WORKER_HEARTBEAT_EXPECTED=true` (já no compose)
   p/ o `/api/health` alarmar se o worker parar.
3. **Blog**: decidir revisor + frequência antes de `BLOG_ENABLED=true`.
4. **DataJud**: `DATAJUD_API_KEY` no worker/web se quiser o import
   manual semanal (sem a chave, ele recusa — comportamento correto).
5. **Economia IA** (opcional): chave Gemini/OpenRouter; sem chave, o
   relatório diário usa regras rotuladas, sem fingir IA.
6. Segunda revisão de dossiês: quem é o segundo revisor (sem ele, nada
   sai de monitoramento — por desenho).
