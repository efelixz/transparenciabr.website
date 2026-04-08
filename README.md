# TRANSPARENCIABR - Documentacao Completa Unificada

Este documento e a referencia unica do projeto para produto, engenharia, operacao e colaboracao.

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

- Node.js 20+.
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

## 8. Login para testes

Credencial administrativa de desenvolvimento (fallback no backend):

- Email: `admin@transbrasil.org`
- Senha: `admin123`

Referencia da regra:

- [server/routes/auth.ts](server/routes/auth.ts)

Importante:

- Este login e apenas para dev/teste.
- O modulo atual de auth e mock e usa senha sem hash para fluxo local.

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
