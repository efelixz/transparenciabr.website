# TRANSPARENCIABR - Documentacao Completa Unificada

## Economia: fontes e análise diária

Execute `pnpm db:pg:migrate` antes de iniciar a versão com o painel novo. `pnpm economy:refresh` consulta as sete séries oficiais e prepara a edição do dia. Com o servidor ativo, o worker verifica a necessidade de atualização a cada 15 minutos: fontes a cada três horas e uma análise por dia, no calendário de São Paulo. Os períodos mensais e trimestrais continuam respeitando a publicação de cada instituição.

A geração usa `GOOGLE_GEMINI_API_KEY` apenas no servidor. Também aceita `OPENROUTER_API_KEY` e `OPENROUTER_MODEL`; quando a chave está presente e o modelo fica vazio, o catálogo do OpenRouter é ordenado por custo e os modelos gratuitos são escolhidos primeiro, seguidos pelo mais barato. Como referência de fallback pago, usamos `openai/gpt-oss-20b`; a seleção normal continua baseada no preço ao vivo, podendo escolher `mistralai/mistral-nemo`, Qwen, GLM, DeepSeek ou outro modelo mais barato disponível. `ECONOMY_AI_MODEL` é opcional para Gemini. Após corrigir uma credencial, `pnpm economy:refresh --force-ai` permite regenerar a edição atual. Sem acesso ao provedor, a página identifica explicitamente a análise por regras. Não há orçamento estimado nem promessa de resultado sem evidência.

O painel permite consultar as últimas 30 edições armazenadas, com os dados usados em cada uma. A regeneração explícita substitui a edição do mesmo dia. Detalhes, limites e verificação em [reports/economia-revisao-2026-11-19.md](reports/economia-revisao-2026-11-19.md).

Os endpoints administrativos exigem sessão autenticada com papel `admin`. O painel não aceita tokens administrativos enviados pelo navegador.

Este documento e a referencia unica do projeto para produto, engenharia, operacao e colaboracao.

### PostgreSQL local

Com o Docker Desktop ativo, execute `docker compose up -d postgres` e aguarde o healthcheck. Ajuste `POSTGRES_PASSWORD` no `docker-compose.yml` e a mesma senha em `POSTGRES_URL` antes de usar um banco novo. Depois rode `pnpm db:pg:migrate`.

O endpoint `GET /api/health` pode ser usado pelo provedor de hospedagem: responde `200` quando aplicação e PostgreSQL estão disponíveis e `503` quando o banco está degradado. A resposta não inclui detalhes de conexão.

O workflow de CI em `.github/workflows/ci.yml` executa instalação congelada, `pnpm typecheck`, `pnpm test` e `pnpm build` em cada push para `main`/`master` e em pull requests.

## 1. O que e o projeto

TRANSPARENCIABR e uma plataforma de transparencia publica que consolida dados de politicos, votacoes, contratos, processos e indicadores para facilitar o acompanhamento cidadao com leitura simples, rapida e auditavel.

## 2. Missao

Transformar dados publicos dispersos e tecnicos em informacao confiavel, compreensivel e acionavel para qualquer pessoa.

## 3. Visao de produto

- Exibir dados politicos com contexto e rastreabilidade.
- Reduzir friccao para fiscalizacao publica.
- Unificar fontes oficiais em uma experiencia unica (perfil, votacoes, escandalos, radar regional e economia).

## 4. Stack e arquitetura

- Frontend: React 18, React Router 6, Vite, Tailwind.
- Backend: Express + TypeScript.
- Dados: PostgreSQL como base principal.
- Cache: Redis opcional.
- IA: Gemini/OpenAI-like pipeline via modulo de sumarizacao com fallback deterministico.

Arquitetura em alto nivel:

- Cliente SPA em [client/App.tsx](client/App.tsx).
- Servidor e rotas em [server/index.ts](server/index.ts).
- Pipeline de IA em [server/ai/ai-summarizer.ts](server/ai/ai-summarizer.ts) e [server/ai/narrative-summary.ts](server/ai/narrative-summary.ts).
- Roadmap vivo consolidado neste proprio README (seção 14).

## 5. Como instalar

Pre-requisitos:

- Node.js 22.12+ (ambiente validado com Node 26).
- Corepack habilitado.
- PostgreSQL (recomendado para ambiente real de dev).
- Redis opcional.

Instalacao:

```bash
corepack pnpm install
```

## 6. Configuracao de ambiente

Variaveis minimas:

```bash
DB_PROVIDER=postgres
POSTGRES_URL=postgresql://transbrasil:transbrasil@127.0.0.1:5432/transbrasil
REDIS_ENABLED=false
REDIS_URL=redis://127.0.0.1:6379
```

Para IA de resumo narrativo:

```bash
GOOGLE_GEMINI_API_KEY=coloque_sua_chave
AI_SUMMARY_MODEL=gemini-1.5-flash

# estimativas de custo por 1M tokens (ajuste conforme provedor)
AI_INPUT_COST_USD_PER_1M=0.2
AI_OUTPUT_COST_USD_PER_1M=0.6
```

Observacao:

- Sem `GOOGLE_GEMINI_API_KEY`, o sistema usa fallback deterministico para manter resposta estavel.

## 7. Como rodar o projeto

Desenvolvimento completo (frontend + backend):

```bash
corepack pnpm dev
```

Somente frontend:

```bash
corepack pnpm run dev:client
```

Somente backend:

```bash
corepack pnpm run dev:server
```

Build e execucao:

```bash
corepack pnpm build
corepack pnpm start
```

Typecheck e testes:

```bash
corepack pnpm typecheck
corepack pnpm test
```

## 8. Autenticação

O login administrativo fixo e os tokens de teste foram removidos. Cadastros usam senhas com scrypt e salt individual. As sessões têm tokens aleatórios, hash no banco, expiração em 12 horas e revogação em `/api/auth/logout`. Senhas antigas em texto puro não são aceitas e precisam de redefinição por um administrador. Não há administrador ou senha padrão.

Rotas de infraestrutura, enriquecimento, reindexação e recálculo exigem uma sessão de usuário com `role=admin`, verificada no banco. O papel mostrado no navegador não concede privilégios.

O arquivo `.env` permanece local e foi retirado do índice Git. Use `.env.example` como referência. Se chaves reais já foram versionadas, elas precisam de rotação no provedor; retirar o arquivo não remove seu histórico.

## 9. Como usar (fluxo rapido)

1. Abra a home e use a busca para localizar politico.
2. Entre no perfil do politico para ver dossie, votos e alertas.
3. Use Escandalos para linha do tempo, documentos e mapa de envolvidos.
4. Use Radar Regional para comparar indicadores por UF.
5. Use Economia e Votacoes para contexto macro e legislativo.

## 10. Funcionalidades atuais

- Busca e exploracao de politicos.
- Perfil detalhado com dados de atuacao, votos, alertas e enriquecimento.
- Sistema de engajamento (reacoes e comentarios).
- Escandalos com estrutura de caso, timeline e grafo.
- Radar regional com indicadores de estado.
- Modulo de scoring de confiabilidade.
- Operacao/admin para enriquecimento, cache e observabilidade.
- Pipeline de IA com validacao, fallback e metadados de custo/latencia.

## 11. Paginas e rotas da aplicacao

Rotas SPA principais:

- `/` Home.
- `/explorar` Explore.
- `/politicos` Lista de politicos.
- `/politicos/:id` Perfil do politico.
- `/votacoes` Lista de votacoes.
- `/votacoes/:id` Detalhe da votacao.
- `/radar-regional` Indicadores regionais.
- `/verificador` Verificador.
- `/economia` Modulo de economia.
- `/escandalos` Casos e dossies.
- `/escandalos/:id` Detalhe de caso.
- `/login`, `/criar-conta`, `/recuperar-conta` Fluxo de autenticacao.
- `/admin`, `/admin/backfill` Operacao e backfill.
- `/termos`, `/privacidade` Juridico.

Fonte de verdade das rotas:

- [client/App.tsx](client/App.tsx)

## 12. APIs principais

Base:

- `GET /api/ping`

Politicos:

- `GET /api/politicos`
- `GET /api/politicos/:slug`
- `GET /api/politicos/:slug/votos`
- `GET /api/politicos/:slug/alertas`
- `GET /api/politicos/cobertura-exercicio`

Escandalos:

- `GET /api/scandals`
- `GET /api/scandals/:slug`

Dossie e enriquecimento:

- `POST /api/dossier/enrich/:slug`
- `POST /api/dossier/enrich-batch`
- `POST /api/dossier/enrich-all`

Infra/operacao:

- `GET /api/infra/status`
- `GET /api/infra/cache/metrics`
- `GET /api/infra/ai/summary-metrics?limit=500`
- `POST /api/infra/cache/namespace/bump`
- `POST /api/infra/enrichment/run-worker`

Auth/engajamento:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/engagement/reactions`
- `POST /api/engagement/comments`

Referencia de montagem das rotas:

- [server/index.ts](server/index.ts)

## 13. Dados externos e integracoes

Fontes principais:

- Camara dos Deputados (dadosabertos).
- Senado Federal (dados legislativos e parlamentares).
- TSE (candidaturas, patrimonio e doacoes 2022/2024).
- Portal da Transparencia/CGU (ex.: CEIS/CNEP).
- PNCP (contratos e licitacoes).
- CNJ DataJud (eventos judiciais).
- SICONFI/Tesouro (indicadores macro).
- RSS/News para contexto de noticias.

Scripts de ingestao e jobs estao em `server/postgres/*` e tarefas `db:pg:*` no [package.json](package.json).

## 14. Roadmap consolidado

Fase 1 - Backend e integracao de dados: concluida.

Fase 2 - Engajamento: concluida.

Fase 3 - Dossie completo:

- 3.1 e 3.2 concluidas.
- 3.3 concluida.
- 3.4 em hardening de qualidade de IA (validacao, fallback, custo, latencia e operacao).

Fase 4 - Escandalos e CPIs:

- Backend e UI base concluidos (estrutura de casos e grafos entregues).
- Proxima evolucao: filtros avancados de grafo, legenda de evidencia e drill-down.

Fase 5 - Radar regional: concluida.

Detalhamento oficial:

- Consolidado neste proprio README (seção 14).

## 15. Checklist operacional

Checklist de setup local:

- [ ] Instalar dependencias com `corepack pnpm install`.
- [ ] Configurar variaveis de ambiente.
- [ ] Rodar migracao com `corepack pnpm run db:pg:migrate`.
- [ ] Subir app com `corepack pnpm dev`.
- [ ] Validar `GET /api/ping`.

Checklist antes de commit:

- [ ] `corepack pnpm typecheck` sem erros.
- [ ] `corepack pnpm test` sem falhas.
- [ ] Revisar mudancas em docs quando impactar produto/API.

Checklist pre-release:

- [ ] Verificar status de cache e infraestrutura em `/api/infra/status`.
- [ ] Validar jobs de enriquecimento.
- [ ] Validar metricas de latencia e fallback de IA.

## 16. Criterios de aceite da IA (Fase 3.4)

- Prompt estruturado com resposta JSON.
- Validacao automatica de tamanho, neutralidade e cobertura minima factual.
- Fallback deterministico para indisponibilidade/saida invalida.
- Persistencia de metadados de execucao (`latencyMs`, estimativa de tokens e custo).
- Testes automatizados de aceite do resumo narrativo.

Referencias:

- [server/ai/ai-summarizer.ts](server/ai/ai-summarizer.ts)
- [server/ai/narrative-summary.ts](server/ai/narrative-summary.ts)
- [server/ai/narrative-summary.spec.ts](server/ai/narrative-summary.spec.ts)

## 17. Proximos passos e proximas funcionalidades

Prioridade alta:

- Definir SLO de latencia p95 para IA e monitoramento continuo.
- Definir teto de custo mensal por geracao com alertas.
- Rodar avaliacao amostral de qualidade para reduzir fallback e elevar score medio.

Prioridade media:

- Evoluir visualizacao de grafos de escandalos (filtros, legenda, drill-down).
- Expandir cobertura de dados municipais e normalizacao cruzada de entidades.
- Endurecer autenticacao para producao (hash de senha, sessao/JWT robusto, controles de acesso).

## 18. Dicas de GitHub para o time

Fluxo recomendado:

1. Criar branch por tema (`feat/*`, `fix/*`, `docs/*`, `chore/*`).
2. Commits pequenos e objetivos, com mensagem descritiva.
3. Abrir PR com contexto: problema, solucao, impacto e teste executado.
4. Sempre anexar checklist do que foi validado localmente.

Padrao de PR:

- Resumo da mudanca.
- Evidencia de teste (`typecheck`, `test`, teste manual).
- Riscos e rollback.
- Itens de documentacao atualizados.

## 19. Troubleshooting rapido

`pnpm` nao reconhecido no Windows:

```bash
corepack pnpm install
corepack pnpm dev
```

Porta 8080 ocupada:

- O Vite troca automaticamente para outra porta (ex.: 8081).

Falha de resumo IA:

- Verifique `GOOGLE_GEMINI_API_KEY`.
- Sem chave, o fallback deterministico continua funcionando.

## 20. Referencias essenciais

- Documento mestre atual: [README.md](README.md)
- Roadmap oficial: consolidado neste README (seção 14)
- Setup tecnico e comandos: [README.md](README.md)
- Entrada de rotas frontend: [client/App.tsx](client/App.tsx)
- Entrada de rotas backend: [server/index.ts](server/index.ts)

## Auditoria de atualização — 19/11/2026

As correções e limitações estão em [reports/atualizacao-2026-11-19.md](reports/atualizacao-2026-11-19.md). Execute `pnpm data:audit` para gerar um inventário do banco com contagens, fontes e datas reais de coleta. O resultado é salvo em `reports/data-audit.json`.

`pnpm check` executa TypeScript, testes e build. `pnpm audit` consulta vulnerabilidades conhecidas nas dependências. Importações são manuais; a atualização desta execução não cria garantia de sincronização contínua.

O frontend usa a porta 8080. O backend usa `API_PORT` (padrão 3001); neste ambiente foi configurado 3005 para evitar conflito com outro projeto. O proxy Vite lê a mesma configuração. O servidor de desenvolvimento fica restrito a 127.0.0.1.

Dados demonstrativos de escândalos ficam desativados por padrão. Fontes oficiais e registros eleitorais exigem análise de período e identidade: eleito não significa em exercício, notícia não significa condenação e data de coleta não é data do fato.

## Receitas eleitorais e ALMG

`pnpm db:pg:import:tse:donations:2024` e `pnpm db:pg:import:tse:donations:2026` importam receitas para as candidaturas TSE já presentes no banco do mesmo ano. O coletor consulta intervalos HTTP do ZIP oficial, processa CSV em fluxo e grava um snapshot em transação. Não soma o consolidado nacional com as partições estaduais nem mistura receitas com doadores originários. Valores são agregados em centavos, incluindo itens estimáveis. O identificador de uma receita pode aparecer em vários itens; esses itens são preservados. Os relatórios ficam em `reports/tse-donations-ANO.json`.

`pnpm db:pg:import:assemblies:mg` importa os deputados em exercício pela API v2 da ALMG. Cada perfil usa o identificador oficial, com slug `almg-ID`; nenhum vínculo com um registro TSE é criado por semelhança de nome. A coleta valida os 77 registros da execução inicial antes de atualizar o banco em uma transação. A quantidade não é fixa no código. O Amazonas também foi integrado na continuação seguinte; as demais assembleias continuam pendentes. Solicitar uma UF sem coletor retorna erro explícito.

O inventário atualizado está em `reports/data-audit.json`; os detalhes desta continuação estão em `reports/continuacao-2026-11-19.md`.

## Contratos, registros judiciais e Amazonas

O catálogo do PNCP está disponível em `/contratos`. Execute `pnpm db:pg:import:pncp [data-inicial] [data-final]`, com datas ISO e intervalo máximo de 31 dias. Os dados são contratos publicados; não são automaticamente classificados como irregularidades ou ligados a políticos. `pnpm db:pg:import:assemblies:am` importa a seleção de parlamentares ativos e mandatos atuais da API SAPL da ALEAM.

O DataJud exige `DATAJUD_API_KEY` apenas no servidor e referências documentais oficiais já revisadas. Não há busca por nome de parte nem geração automática de acusações. Use `pnpm data:register-references arquivo.json` para registrar uma revisão real antes de `pnpm db:pg:import:datajud`. O módulo societário simulado foi removido.

Consulte [reports/correcao-fontes-2026-11-19.md](reports/correcao-fontes-2026-11-19.md) para cobertura, regras de associação, formato das referências e pendências.


### Evidências oficiais detalhadas da Câmara

Após `pnpm db:pg:migrate`, execute `pnpm db:pg:import:camara-activity 2026` para snapshots de CEAP, presença em eventos PLEN encerrados e ocupações declaradas. `pnpm db:pg:import:camara-history` atualiza observações institucionais e partidárias por ID oficial. O ano é explícito e os comandos não agendam atualização automática. Consulte `reports/lacunas-integradas-2026-11-19.md` para regras, limitações e rastreabilidade.


### Complementos do Senado e assembleias

`pnpm db:pg:import:senado-profiles` importa biografia e registros institucionais por código parlamentar. `pnpm db:pg:import:senado-expenses 2026` importa reembolsos CEAPS com período e hash do arquivo. As importações ALMG/ALEAM também materializam atividades profissionais declaradas no painel de evidências. Consulte `reports/continuacao-senado-assembleias-2026-11-19.md` para cobertura e limites. As fontes e a coleta são explícitas; comandos não criam agendamento automático.
