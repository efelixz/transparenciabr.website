# Checklist de publicação — TransparênciaBR

Preparado em 2026-12-12 e atualizado na mesma data com a ordem de
importações pós-deploy. **Nada aqui autoriza publicar.** Commit, push e
deploy exigem aprovação explícita de Jefferson, nessa ordem. Há ~130
arquivos alterados/novos acumulados localmente na branch `main` (conferir
com `git status` na hora; o número muda com as frentes paralelas).

Estado de cobertura que este checklist pressupõe:
[`COBERTURA_DADOS_VOTO_CONSCIENTE.md`](COBERTURA_DADOS_VOTO_CONSCIENTE.md).
Regra geral das importações: idempotentes sempre que o importador promete
isso; janela pequena primeiro, conferir no site, só então ampliar; falha
parcial não apaga o que já estava; nenhum comando presumido — onde uma
frente paralela ainda vai entregar o comando final, há um marcador
**⏳ COMANDO FINAL** para preencher antes de executar aquela etapa.

## 1. Pré-condições (antes de qualquer aprovação de deploy)

- [ ] **Redis de produção** configurado: URL `rediss://` (TLS) com
      autenticação, ou rede interna com `REDIS_ALLOW_NO_AUTH=true`
      consciente. Sem isso o servidor **recusa iniciar** em produção
      (comportamento intencional, implementado e testado).
- [ ] Variáveis de produção conferidas contra `.env.example` (nomes,
      nunca valores neste repositório): `POSTGRES_URL`,
      `REDIS_ENABLED=true`, `REDIS_URL`, `REDIS_PASSWORD`, `CORS_ORIGINS`
      com o domínio real, `ENABLE_DEMO_DATA=false`, `CPF_HASH_SECRET`,
      `AUTO_SYNC_ENABLED`, `ANP_IMPORT_ENABLED` e, conforme função ligada,
      `DATAJUD_API_KEY`, `OPENROUTER_API_KEY` ou `GOOGLE_GEMINI_API_KEY`
      (+ modelo opcional), SMTP, WhatsApp, S3.
- [ ] **Backup do banco de produção feito e restore testado** (ou janela
      aceita explicitamente sem isso). É o rollback de verdade das
      migrações e importações.
- [ ] Canal de contato/correção real para o rodapé (e-mail ou formulário).
      Sem isso, o rodapé não inventa contato.
- [ ] Decisões da seção final pelo menos triadas: as que bloqueiam etapas
      (vínculo federal↔TSE, descrição de bens, IA, segunda revisão de
      dossiês) podem ficar no estado seguro, mas ninguém improvisa na
      hora da importação.

## 2. Antes do commit (local)

1. Revisar `git diff` completo; secret scan (nenhum valor real em
   código/docs); conferir que só entrou o que foi aprovado.
2. `pnpm install --frozen-lockfile` (package manager do repo:
   `pnpm@11.25.0`, Node ≥ 22.12).
3. `pnpm typecheck && pnpm test && pnpm build && pnpm verify:bundle`
   (todos existem no `package.json`; `pnpm check` roda isso mais o smoke).
4. Matriz responsiva final sem overflow/corte:
   `node scripts/responsive-check.mjs http://127.0.0.1:4173` com o
   servidor local de pé e `PLAYWRIGHT_CORE_PATH` apontado, conforme o
   cabeçalho do script.
5. Smoke do servidor de produção local: `pnpm test:smoke:prod`.

## 3. Commit → push → deploy (só com aprovação, nesta ordem)

1. **Commit** com mensagem descritiva revisada. Sem aprovação, para aqui.
2. **Push** para a branch combinada; aguardar CI verde (CI tem serviço
   Redis). Sem aprovação, para aqui.
3. **Staging ou janela controlada**: subir com Redis real, conferir
   `/api/health` = 200 com banco e Redis, rodar smoke nas rotas públicas.
4. **Migrações**: um caminho só, com backup prévio — ou
   `RUN_MIGRATIONS_ON_START=true` no entrypoint, ou manual:
   `pnpm db:pg:migrate`. Nenhuma migração destrutiva sem plano de
   rollback (seção 6).
5. **Deploy**; smoke pós-deploy; contadores da home com dados reais (sem
   zero enganoso), votações e contratos abrindo. As importações da seção 4
   vêm depois do deploy do código — importador novo não roda em código
   velho.

## 4. Ordem de importações pós-deploy (priorizada para voto consciente)

Pré-condição comum de todas as etapas: deploy feito, migrações aplicadas,
backup válido, Redis de pé e janela fora do pico para as etapas longas.
Rodar uma etapa, verificar no site, só então seguir. Comandos abaixo são
os que existem hoje no `package.json`/`server/` (conferidos em
12/12/2026); marcadores ⏳ são das frentes paralelas em andamento.

### Etapa 1 — Cargos: Executivo, governadores, ex-presidentes

Por que primeiro: hoje os nomes mais relevantes do país não existem no
site e "Lula" resolve para outra pessoa
([`AUDITORIA_10_POLITICOS.md`](AUDITORIA_10_POLITICOS.md)).

```bash
pnpm db:pg:import:federal            # deputados + senadores (fontes das casas)
pnpm db:pg:import:executivo -- --dry-run  # conferir fontes/lacunas sem gravar
pnpm db:pg:import:executivo          # presidente/vice, ministros, governadores,
                                     # ex-presidentes, mesas, Janja/Lu (função
                                     # institucional não eletiva), STF/PGR/BCB
pnpm db:pg:sync:elected-offices      # cargos federais em exercício
```

Verificar no site: busca por Lula, Janja, Rosângela Lula da Silva, Lu
Alckmin, Bolsonaro e Tarcísio encontra a pessoa certa (e "Lula" não cai em
Lula da Fonte); Haddad ex-ministro segue ausência honesta até frente de
histórico ministerial; perfil da primeira-dama sem mandato/salário
inventados; cobertura de exercício mostra 81 senadores (PI com 3);
presidentes da Câmara/Senado aparecem com cargo de direção; ministros com
mandato não somem nem duplicam; STF/PGR/BCB conforme a fonte responder em
staging (neste ambiente: STF 403, BCB dependente de JS, PGR sem titular
nomeado na página coletada — lacunas nomeadas no relatório do importador).
Rollback: importações são upsert; se um registro errado entrar, corrigir
na fonte/seed e reimportar — restaurar backup só se houver corrupção em
massa.

### Etapa 2 — Votos nominais recentes + EC 143/2026 e PL 6155/2026

```bash
pnpm db:pg:import:legislative                          # matérias federais recentes
pnpm db:pg:import:votes -- --ajuste-fiscal-2026        # PEC 26/2026 + PL 6155/2026, janela 09–12/12/2026
pnpm db:pg:import:votes -- --days=90                   # recentes Câmara+Senado, blocos de 30 dias
# se a lista nominal da Câmara atrasar, repetir só ela depois:
pnpm db:pg:import:votes -- --ajuste-fiscal-2026 --casa=camara
```

Detalhe e placares esperados:
[`EC143_2026_AJUSTE_FISCAL.md`](EC143_2026_AJUSTE_FISCAL.md) e
[`VOTACOES_NOMINAIS.md`](VOTACOES_NOMINAIS.md). Exit code 1 só quando as
duas casas falham; parcial mantém a casa que respondeu e registra em
`sync_state` (`nominal_votes:last_run`). Depois disso, o auto-sync diário
(09:00 e 20:00 America/Sao_Paulo, janela de 7 dias) mantém a coleta —
conferir `AUTO_SYNC_ENABLED` e o relatório `auto_sync:last_run`.

Verificar no site: PEC 26/2026 com os quatro placares de turno
(68x7/66x8 Senado, 356x116/362x121 Câmara); PL 6155/2026 com 361x122 e
47x25, rotulado "aguardando sanção", nunca lei em vigor; aba Votações do
perfil sem HTTP 500 e com cobertura/período exibidos; votação simbólica
sem nomes inventados. Se a lista nominal da Câmara ainda não tiver sido
publicada nos Dados Abertos, o placar aparece e o voto por deputado fica
como lacuna — é o comportamento correto, não erro.
Rollback: reexecutar a janela é idempotente; voto errado se corrige
reimportando da fonte, nunca editando à mão.

### Etapa 3 — Backfill histórico de votos e TSE, em janelas

Fora do horário de pico, uma janela por vez, conferindo cobertura entre
elas. É o maior gap contra o Politicômetro (votos desde 2001, TSE desde
2008 — [`BENCHMARK_POLITICOMETRO.md`](BENCHMARK_POLITICOMETRO.md)); a
profundidade final (legislatura inteira? desde quando?) é decisão de
Jefferson, não do importador.

```bash
# Votos: janelas mensais explícitas, repetindo mês a mês para trás
pnpm db:pg:import:votes -- --inicio=2026-01-01 --fim=2026-01-31
pnpm db:pg:import:senate-votes -- --days=30   # conferência só-Senado, se precisar

# TSE por ano eleitoral, sempre nesta ordem dentro do ano:
# eleitos/geral -> bens -> doações -> bio
pnpm db:pg:import:tse:geral-2022
pnpm db:pg:import:tse:assets:2022
pnpm db:pg:import:tse:donations:2022
npx tsx server/postgres/backfillTse2024BiographicalFields.ts 2022
# repetir o bloco para 2024 (scripts :2024 / municipal-2024) e 2026
# (scripts :2026) quando houver dado publicado da eleição
```

> ⏳ **COMANDO FINAL (frente paralela — backfill histórico):** preencher
> aqui o comando/roteiro final de backfill (anos e janelas aprovados)
> quando a frente entregar. Anos eleitorais anteriores a 2022 não têm
> script no `package.json` hoje — não presumir que o parâmetro de ano
> funciona sem a frente confirmar.

Pré-condição extra: vínculo federal↔TSE decidido (seção 7). Sem ele, o
backfill enriquece registros TSE, mas deputado/senador continua sem
patrimônio/doações na ficha — importar mesmo assim é válido, desde que
ninguém prometa o contrário na tela. Conferir `sync_state`
(`tse:eleitos|assets|donations|bio:<ano>`) e relatórios
`reports/tse-assets-<ano>.json` / `tse-donations-<ano>.json` quando
gerados fora de produção. Complementos por ano, se aprovados:
`pnpm db:pg:import:camara-activity <ano>` (presença Câmara),
`pnpm db:pg:import:senado-expenses <ano>` (CEAPS),
`pnpm db:pg:import:camara-biographies`, `pnpm db:pg:import:senado-profiles`,
`pnpm db:pg:import:camara-history`.

Verificar no site: perfil com votos de anos anteriores e período de
cobertura honesto; ficha TSE multi-ano (ausência de ano ≠ zero); doações
separadas PF/PJ; presença só onde a fonte publica (Senado sem lista =
lacuna declarada, nunca calculada de votos).
Rollback: parar entre janelas é seguro (idempotente); janela com dado
errado se reimporta; não apagar histórico para "consertar" cobertura.

### Etapa 4 — Contratos PNCP (histórico acumulado)

```bash
pnpm db:pg:import:pncp 2026-11-12 2026-12-12   # janela de até 31 dias por execução
# repetir janelas anteriores, uma por vez, acumulando histórico
```

Sem argumentos, importa só o dia corrente — o auto-sync já faz o diário;
o backfill é manual em janelas. Relatório em `sync_state`
(`pncp:contracts`); contagem que muda durante a paginação aborta e
preserva o snapshot anterior.

Verificar no site: página de contratos com cobertura (início/fim)
crescendo janela a janela, histórico por ano sem ano fraco disfarçado,
recorte São Paulo/SP com custo por habitante só com população IBGE do
mesmo ano, "Como isso te afeta?" parcial honesto. Contrato nunca vira
acusação nem se associa a político sem vínculo verificado.
Rollback: reimportar a janela (upsert por `pncp_id`); janela abortada não
grava nada parcial.

### Etapa 5 — ANP (combustível) e transporte SP

```bash
npx tsx server/local/combustivelImportador.ts   # 3 arquivos, últimas 4 semanas SHPC
```

Pré-condições: worker com `ANP_IMPORT_ENABLED` conferido para a rodada
semanal automática; schema próprio é criado pelo importador
(`garantirSchema`). Histórico mensal anterior exige descobrir os arquivos
na página da SHPC (nomes irregulares, nunca chutar URL) — etapa separada
aprovada, ver [`ANP_COMBUSTIVEL.md`](ANP_COMBUSTIVEL.md). Transporte SP
não tem importador: os valores de fonte primária já vão no código
([`TRANSPORTE_SP.md`](TRANSPORTE_SP.md)); envelhecem com `coletadoEm`
visível até existir coleta contínua.

Verificar no site: radar de São Paulo/SP com preço médio ANP, nº de
coletas, semana e comparação estado/Brasil da mesma semana; município
fora da amostra mostra lacuna, não preço; decomposição do preço continua
"indisponível" (sem fonte, sem fatia estimada); transporte SP com tarifa,
passageiros e subsídio ≈ com fórmula; outra cidade mostra "sem dado".
Conferir `nao_casados` da rodada em `anp_combustivel_importacao` antes de
criar alias manual. Rollback: upsert por município/produto/semana;
reimportar a semana corrige; alias errado se remove da tabela de aliases
com nota.

### Etapa 6 — Economia (e IA só se decidida)

```bash
pnpm economy:refresh              # séries + edição do dia
pnpm economy:refresh --force-ai   # só se a chave de IA foi configurada e aprovada
```

Sem chave, a página segue em regras rotuladas (`mode: rules`) — estado
correto, não erro. Com chave (`OPENROUTER_API_KEY` ou
`GOOGLE_GEMINI_API_KEY` no web **e** no worker), conferir que o rótulo
muda para generativo e que o resumo continua declarado como por regras.
Ver [`FICHA_TSE_E_IA.md`](FICHA_TSE_E_IA.md).

Verificar no site: séries com período/fonte, notícias com veículo real e
data, estados carregando/erro/vazio distintos. Rollback: edição do dia
anterior permanece até a próxima geração; desligar a chave volta ao modo
regras sem quebrar a página.

### Etapa 7 — Dossiês (curadoria, não importação em massa)

Descoberta automática já existe e **não promove nada a dossiê**:

```bash
pnpm scandals:harvest:official    # colhe fontes oficiais para a fila; não confirma caso
```

> ⏳ **COMANDO FINAL (frente paralela — dossiês Banco Master/INSS):**
> preencher aqui o comando/roteiro de curadoria quando a frente entregar,
> incluindo onde o documento primário é anexado. Sem isso, nenhum tema
> sai de monitoramento.

Critério de saída de monitoramento (vale para todos os temas): documento
oficial primário vinculado + vínculo pessoa–documento com trecho
identificável + status processual por pessoa com data + contraditório +
revisão dupla. Detalhe em
[`COBERTURA_ESCANDALOS.md`](COBERTURA_ESCANDALOS.md).

Verificar no site: busca por INSS/Banco Master/mensalão encontra o que
existe com rótulo certo (monitoramento ≠ investigação ≠ condenação);
0 dossiês confirmados continua exibido honestamente até a primeira
curadoria completa; nenhuma pessoa aparece como envolvida só por menção
em notícia. Rollback: dossiê publicado errado sai do ar e entra correção
pela página de correções, com histórico — nunca edição silenciosa.

### Etapa 8 — Complementos (depois do núcleo, conforme prioridade)

Existem hoje: `pnpm db:pg:import:assemblies:mg`,
`pnpm db:pg:import:assemblies:am` (demais UFs exigem coletor próprio por
assembleia, nunca por semelhança de nome),
`pnpm db:pg:import:tse:municipal-2024` (eleitos municipais 2024),
`pnpm db:pg:import:rreo-estados` (SICONFI),
`pnpm db:pg:import:datajud` (exige `DATAJUD_API_KEY`),
`pnpm db:pg:import:remuneracao` (exige arquivo de entrada — conferir o
formato no script antes de rodar),
`pnpm db:pg:import:gastos-publicos -- --dry-run` e depois a importação
(CPGF mensal + viagens anual do Portal da Transparência; conferir
Lula/Janja: categorias separadas, sigilo como lacuna, imprensa rotulada —
ver [GASTOS_DINHEIRO_PUBLICO.md](GASTOS_DINHEIRO_PUBLICO.md)). Sem script no `package.json`:
regionais/notícias/CGU (`server/postgres/importRegionalData.ts`,
`importNewsData.ts`, `importCguData.ts`) — só rodar com comando confirmado
pela frente dona, não por analogia.

### Etapa 9 — Score, auditoria final e monitoramento

1. Recálculo do score v2 em lote: `POST /api/scoring/batch-recalculate`
   repetido (100 perfis/chamada, inclui versão antiga) até esgotar, ou
   aceitar o recálculo preguiçoso na leitura. O script
   `server/postgres/backfillAllPoliticianScores.ts` só pega score nulo —
   não serve para migrar v1→v2 sem ajuste.
2. Auditoria repetível contra produção (só GET):
   `node scripts/auditoria-politicos.mjs --grupo todos` — comparar com o
   retrato de 12/12/2026 (33–43%, `/votos` 500, score 0) e registrar o
   novo estado em
   [`AUDITORIA_10_POLITICOS.md`](AUDITORIA_10_POLITICOS.md) ou relatório
   datado, sem apagar o anterior.
3. Conferência final no site: home sem zero enganoso, busca com e sem
   acento, perfil completo de um deputado e um senador, votações EC 143,
   contratos SP, radar SP (ANP + transporte), economia rotulada,
   escândalos rotulados, página de correção acessível.
4. Monitoramento: `/api/health` (`checks.data.byImporter` = idade por
   fonte; `checks.worker` = heartbeat), admin
   `/api/admin/importacoes/relatorios` (resumo com `ageSeconds`), logs
   de importação/auto-sync (`auto_sync:last_run`,
   `nominal_votes:last_run`), alerta de fonte parada. Diário sozinho:
   federais, executivo Planalto, cargos, legislativos, votos (janela
   `AUTO_SYNC_VOTES_DAYS`), PNCP (`AUTO_SYNC_PNCP_DAYS`), economia e
   monitoramento p/ fila editorial; semanal: ANP. Blog só com revisor
   (`BLOG_ENABLED`). TSE, executivo completo, assembleias, DataJud e
   backfills continuam manuais por desenho — tabela completa com
   comando e frequência em
   [`ATUALIZACAO_DIARIA.md`](ATUALIZACAO_DIARIA.md). Conferir flags do
   worker no Coolify (`AUTO_SYNC_ENABLED`, `ANP_IMPORT_ENABLED`,
   `MONITORING_ENABLED`, `ECONOMY_WORKER_ENABLED`) e
   `WORKER_HEARTBEAT_EXPECTED=true` no web.

## 5. Não publicar / não importar se

- Redis de produção não estiver configurado (o startup vai recusar — é o
  correto) ou `ENABLE_DEMO_DATA` estiver ligado.
- CI vermelho, smoke falhando ou backup sem restore testado.
- Contadores/votações exibindo zero enganoso com banco populado.
- A etapa depende de marcador ⏳ ainda não preenchido pela frente dona.
- A decisão que a etapa pressupõe (seção 7) não foi tomada e o estado
  seguro não é aceitável para aquela etapa.

## 6. Rollback geral

- **Código**: reverter para o commit anterior e redeployar. Importações
  já feitas não dependem do código novo para continuar existindo, mas
  telas novas somem — avisar antes, não depois.
- **Banco**: restaurar o backup pré-migração é o último recurso (perde
  importações posteriores). Antes disso: importações são idempotentes e
  se corrigem reimportando a janela da fonte; etapa parcial se completa
  ou se deixa rotulada como parcial, nunca se maquia.
- **Redis**: rate limit/bloqueio de login voltam ao estado anterior;
  sessões ficam no PostgreSQL e não são perdidas.
- **Conteúdo editorial** (dossiê, ficha): retirar do ar + correção
  pública com histórico, conforme a página de correções.

## 7. Decisões pendentes de Jefferson (seção única)

Consolidadas de todos os docs de cobertura. "Estado seguro" é o que vale
enquanto não decidir — nenhuma etapa deve improvisar além dele.

| # | Decisão | Opções | O que bloqueia / impacto | Estado seguro até decidir |
|---|---|---|---|---|
| 1 | **Commit → push → deploy** dos ~130 arquivos acumulados | Aprovar cada passo separadamente, na ordem | Tudo: sem isso, código local não vira cobertura | Nada publicado; trabalho continua local |
| 2 | **Vínculo federal↔TSE** | CPF com hash (já existe `pnpm db:pg:migrate:cpf`) × só ID oficial cruzado quando existir | Patrimônio/doações/bio de deputados e senadores na ficha | Federais sem bens/doações, lacuna rotulada; nunca casar por nome |
| 3 | **Descrição de bens declarados** | Mostrar os 10 maiores itens com a descrição do candidato (pode conter endereço/placa digitados por ele) × só tipo + valor (escolha do Politicômetro) | Privacidade × transparência da ficha TSE | Não expor descrição além do já implementado sem a decisão registrada |
| 4 | **Não eleitos, suplentes e votos recebidos** | Importar histórico eleitoral completo (ficha vira linha do tempo) × manter só eleitos | Tamanho da base, identidade entre eleições, granularidade dos votos por município | Só eleitos do ano importado; ausência não vira "nunca concorreu" |
| 5 | **Chave de IA da economia** | Configurar OpenRouter ou Gemini em produção × manter regras rotuladas como estado permanente | Análise generativa da página de economia | Modo `rules` rotulado, sem fingir IA |
| 6 | **Verificador de afirmações com IA** | Construir serviço próprio com fontes cruzadas e revisão × manter busca determinística rotulada | Promessa da página do Verificador | Busca determinística com selo "sem IA"; chave sozinha não ativa nada |
| 7 | **Escândalos: atuais × históricos primeiro** | Curar Banco Master/INSS (volume atual) × mensalão/Lava Jato/orçamento secreto/8 de janeiro (contexto de voto); e se Americanas entra sem vínculo político documentado | Ordem da curadoria da Etapa 7 | 0 dossiês confirmados, monitoramento rotulado |
| 8 | **Segunda revisão de dossiês** | Quem é o segundo revisor (quem monta não aprova) × dossiê espera até haver revisor | Qualquer saída de monitoramento | Nenhum dossiê confirmado sem revisão dupla |
| 9 | **Score legado `score_final`** | Manter só para compatibilidade/ordenação × remover da API numa v3; e se pesos 50/50 e pesos por campo refletem a linha editorial | API pública e leitura do índice v2 | Composto rotulado como legado, fora do destaque; indicadores v2 separados |
| 10 | **Profundidade do backfill × ampliação de cargos** | Priorizar histórico de votos/TSE × assembleias/municípios logo após o deploy, e até que ano voltar | Ordem e duração das Etapas 3 e 8 | Janelas recentes primeiro; profundidade registrada antes de rodar |
| 11 | **Operação contínua** | TSE manual por eleição (recomendado nos docs) × agendar retificações; cidades/UFs da camada local depois de SP; canal real de correção; `DATAJUD_API_KEY` em produção | Frescor do dado e contato público | Manual com `sync_state` conferido; rodapé sem contato inventado |

## Conta admin — bootstrap pós-deploy

- [ ] Jefferson cadastra a conta no site com o e-mail dele.
- [ ] Definir `ADMIN_EMAILS` no Coolify com esse e-mail (só no painel,
      nunca no chat/repositório) e redeploy.
- [ ] Login com essa conta e conferir `role=admin` (a promoção acontece
      no cadastro ou neste login; sem a variável ninguém vira admin).
- [ ] Ativar o 2FA TOTP do admin (exige `TOTP_ENCRYPTION_KEY` no
      Coolify, com backup da chave).
- [ ] Lembrar: tirar o e-mail de `ADMIN_EMAILS` depois **não rebaixa**
      a conta; rebaixar é ação deliberada no banco.

## Blog automatizado — passos pós-deploy

- [ ] Rodar migração (tabelas `blog_posts` e `blog_collection_runs`).
- [ ] `pnpm blog:collect -- --dry-run` em staging e conferir o relatório
      contra o feed real da Agência Brasil.
- [ ] Confirmar URL/termos das demais fontes oficiais antes de habilitar.
- [ ] Nomear o revisor editorial; só então aprovar os primeiros posts.
- [ ] Ligar `BLOG_ENABLED=true` no worker com frequência aprovada.
