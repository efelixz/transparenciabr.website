# TRANSPARENCIABR — Documentação Completa do Trabalho de Conclusão de Curso (TCC)

- **Nome do Projeto:** TRANSPARENCIABR (Plataforma de Tecnologia Cívica e Transparência Pública)
- **URL Oficial de Produção:** https://transparenciabr.website
- **Repositório de Código:** https://github.com/efelixz/transparenciabr.website
- **Infraestrutura de Produção:** Contabo Cloud VPS 6 (12 GB RAM, 6 vCPU, Ubuntu 24.04 LTS) + Docker Compose + Coolify / Traefik (HTTPS)
- **Última Atualização:** Dezembro de 2026

---

## 1. Resumo Executivo

O **TRANSPARENCIABR** (`https://transparenciabr.website`) é uma plataforma web full-stack de tecnologia cívica (*CivicTech*) desenvolvida para consolidar, estruturar e tornar auditáveis dados públicos brasileiros dispersos em múltiplas bases oficiais — incluindo Câmara dos Deputados, Senado Federal, Tribunal Superior Eleitoral (TSE), Portal Nacional de Contratações Públicas (PNCP), Banco Central do Brasil (BCB), IBGE, SICONFI (Tesouro Nacional), Conselho Nacional de Justiça (DataJud), Controladoria-Geral da União (CGU) e Assembleias Legislativas estaduais.

O sistema disponibiliza consultas públicas sobre parlamentares e cargos eletivos, votações nominais, contratos públicos, indicadores econômicos e regionais, dossiês de escândalos e CPIs, além de quatro módulos analíticos dedicados:
1. **Auditoria de Supersalários (F03):** triagem de remunerações públicas comparadas ao teto constitucional de referência;
2. **Simulador de Recuperação de Desvios (F04):** projeção aritmética com premissas explícitas e base fiscal oficial do SICONFI;
3. **Enxame Determinístico de Agentes de Análise (F02):** regras auditáveis sem dependência obrigatória de LLM para triagem e geração de minutas;
4. **Exportação de Dossiês em PDF com Integridade Criptográfica e Envio Multicanal (F05):** geração de PDF com duplo hash SHA-256 e envio opcional via SMTP ou WhatsApp Cloud API.

### Princípio Editorial e Jurídico Fundamental
O sistema **não emite condenações, julgamentos morais nem conclusões automáticas de irregularidade**. Cada registro preserva fonte, link oficial, metodologia e data de coleta:
- *Eleito* não equivale a *em exercício*;
- *Notícia* ou *investigação* não equivale a *condenação*;
- *Data de coleta* é distinta da *data do fato*;
- *Alertas de remuneração acima do teto* constituem triagem técnica sujeita à revisão humana e análise legal de verbas indenizatórias.

---

## 2. Problema, Justificativa e Objetivos

### 2.1 Problema
Embora o Brasil disponha de arcabouço legal robusto de transparência (em especial a Lei nº 12.527/2011 — Lei de Acesso à Informação), os dados públicos encontram-se fragmentados em dezenas de portais com formatos heterogêneos (JSON, XML, CSV, arquivos ZIP de eleições, APIs REST paginadas), vocabulário técnico e pouca rastreabilidade integrada para o cidadão comum.

### 2.2 Objetivo Geral
Projetar, implementar, testar e implantar em produção (`https://transparenciabr.website`) uma plataforma segura, isolada e auditável de consolidação e análise de dados públicos brasileiros com atualização automatizada.

### 2.3 Objetivos Específicos
1. Consolidar dados oficiais federais, estaduais e fiscais em modelo relacional normalizado no PostgreSQL;
2. Garantir rastreabilidade documental por campo/evidência e pontuação técnica de confiabilidade documental (*scoring*);
3. Automatizar a carga inicial (*bootstrap*) e a sincronização periódica diária (09:00 e 20:00, horário de Brasília) via processo `worker` isolado;
4. Implementar controles de segurança alinhados ao padrão de mercado (autenticação segura com `scrypt`, sessões revogáveis `HttpOnly`, proteção CSRF, SSRF, CSP/Helmet, tipagem estrita TypeScript e containers não-root);
5. Validar o sistema por meio de testes automatizados de unidade, integração e *smoke test* ponta a ponta sobre o artefato compilado de produção.

---

## 3. Arquitetura do Sistema

### 3.1 Diagrama de Arquitetura em Produção

```mermaid
flowchart LR
  User["Navegador do Cidadão / Admin\nhttps://transparenciabr.website"] --> Traefik["Coolify / Traefik\nReverse Proxy + HTTPS (Let's Encrypt)"]
  Traefik --> Web["Container web (non-root)\nExpress 5 + SPA React 18\nPorta interna 3000"]

  subgraph InternalNet["Rede Docker Privada (transparenciabr_internal)"]
    Web --> PG[("PostgreSQL 17\nPersistência + Locks + Sessões")]
    Web --> Redis[("Redis 7\nCache + Rate Limit Login")]
    Worker["Container worker (non-root)\nnode-cron 09:00 & 20:00 BRT\n+ Bootstrap Automático"] --> PG
    Worker --> Redis
  end

  Worker --> APIs["Fontes Oficiais\nCâmara, Senado, PNCP,\nBCB, IBGE, SICONFI, DataJud"]
  Web --> Mail["SMTP / WhatsApp Cloud API\n(Reset de Senha e Dossiês)"]
```

### 3.2 Separação de Camadas e Isolamento
O monorepo possui isolamento estrito validado automaticamente no CI ([verify-prod-bundle.mjs](file:///c:/Users/jeffe/OneDrive/Desktop/Transparenciabr.website/scripts/verify-prod-bundle.mjs)):
- **`client/`**: SPA em React 18 + TypeScript + Vite 8 + Tailwind CSS 3 + Radix UI/shadcn. **Zero imports de `server/`** (inclusive em testes).
- **`server/`**: API REST em Express 5 + TypeScript modularizada por domínio (`routes/`, `postgres/`, `security/`, `economy/`, `fiscal/`, `supersalary/`, `simulator/`, `agents/`, `dispatch/`, `dossier-export/`, `scoring/`, `platform/`).
- **`shared/`**: Contratos de tipos e utilitários puros compartilhados entre cliente e servidor.
- **Processos de produção compilados** (`vite.config.server.ts`):
  - `dist/server/node-build.mjs` — servidor HTTP/SPA (`web`);
  - `dist/server/migrate.mjs` — executor de migrações PostgreSQL (`schema.sql`);
  - `dist/server/worker.mjs` — agendador de carga inicial e sincronização diária (`worker`);
  - `dist/server/economy-refresh.mjs` — coletor econômico sob demanda.

### 3.3 Stack Tecnológico Consolidado

| Camada | Tecnologias Utilizadas |
|---|---|
| **Frontend** | React 18, TypeScript (`strict: true`), Vite 8, React Router 7, Tailwind CSS 3, Radix UI, Lucide React, TanStack Query, Recharts, D3, Leaflet / React Leaflet, react-force-graph-2d |
| **Backend** | Node.js 22+, Express 5, TypeScript (`strict: true`), Zod, Helmet, express-rate-limit, CORS, PDFKit, Nodemailer, node-cron |
| **Banco & Cache** | PostgreSQL 17 (`pg`), Redis 7 (`redis`), OpenSearch/Neo4j/S3 opcionais (desabilitados por padrão) |
| **IA Narrativa** | `@google/generative-ai` (Gemini) ou OpenRouter (opcional, somente no servidor) com fallback determinístico explícito |
| **Qualidade & CI** | Vitest, Testing Library, TypeScript Strict Mode, Prettier, GitHub Actions (`ci.yml`), `verify-prod-bundle.mjs`, `smoke-prod-server.mjs` |
| **Infra & Deploy** | Docker (multi-stage `node:22-bookworm-slim`, `USER node`, `HEALTHCHECK`), Docker Compose (`docker-compose.prod.yml`), Coolify + Traefik em Contabo Cloud VPS 6 |

> **Nota sobre evolução em relação à proposta inicial ("Panopticon Cívico"):** o projeto foi renomeado para **TRANSPARENCIABR** e implementado em arquitetura full-stack **Node.js/TypeScript** (sem Python/FastAPI, Ollama local ou ChromaDB). Os agentes de triagem (F02) utilizam regras determinísticas auditáveis, e a sumarização narrativa opcional utiliza APIs em nuvem com fallback determinístico.

---

## 4. Módulos Funcionais e Mapa de Rotas

### 4.1 Páginas do Frontend (`client/App.tsx`)

| Rota | Descrição | Acesso |
|---|---|---|
| `/` | Página inicial com busca global e destaques | Público |
| `/explorar` | Exploração unificada de registros e fontes | Público |
| `/politicos` e `/politicos/:id` | Listagem paginada com filtros e dossiê completo com evidências e score | Público |
| `/votacoes` e `/votacoes/:id` | Matérias legislativas e votações nominais (Câmara e Senado) | Público |
| `/radar-regional` | Indicadores e cobertura por Unidade da Federação | Público |
| `/economia` | 7 séries oficiais (BCB/IBGE) e edição diária de análise | Público |
| `/contratos` | Catálogo de contratos públicos do PNCP | Público |
| `/supersalarios` | Auditoria de remunerações acima do teto constitucional de referência (F03) | Público |
| `/simulador` | Simulador de recuperação de desvios com receita-base SICONFI (F04) | Público |
| `/escandalos` e `/escandalos/:id` | Dossiês de escândalos/CPIs, linha do tempo, geografia e grafo de rede | Público |
| `/verificador` | Verificação de fontes e dados públicos | Público |
| `/login`, `/criar-conta`, `/recuperar-conta` | Autenticação completa e recuperação real de senha por e-mail (SMTP) | Público |
| `/dashboard`, `/perfil`, `/configuracoes` | Área do usuário com perfil e preferências persistidos no PostgreSQL | Autenticado (`user`) |
| `/dossies` | Execução dos agentes (F02), geração de PDF com hash SHA-256 e envio (F05) | Administrador (`admin`) |
| `/admin` | Painel operacional: infra, automações, revisão editorial de escândalos e moderação de resumos de IA | Administrador (`admin`) |
| `/admin/backfill` | Cobertura de campos e disparo/parada controlada de backfill | Administrador (`admin`) |
| `/termos` e `/privacidade` | Termos de uso e política de privacidade (LGPD) | Público |

### 4.2 Principais Endpoints da API (`server/index.ts`)
- **Saúde e Busca:** `GET /api/health`, `GET /api/ping`, `GET /api/busca`, `GET /api/explore`
- **Políticos, Votações e Evidências:** `GET /api/politicos`, `GET /api/politicos/:slug`, `GET /api/politicos/:slug/foto`, `GET /api/politicos/:slug/votos`, `GET /api/politicos/:slug/alertas`, `GET /api/politicos/:slug/evidencias`, `GET /api/politicos/:slug/score`, `GET /api/legislativo/materias`
- **Economia, Contratos e Fiscal:** `GET /api/economia`, `GET /api/contratos`, `GET /api/supersalarios`, `POST /api/simulador`, `GET /api/fiscal/receita-base`
- **Escândalos e Engajamento:** `GET /api/scandals`, `GET /api/scandals/:slug/sections`, `GET /api/scandals/:slug/geography`, `GET/POST /api/engagement/*`
- **Autenticação e Conta:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `GET/PATCH /api/auth/settings`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- **Operação e Administração (`requireAdmin`):** `POST /api/agentes/analise`, `GET/POST /api/dossies`, `GET /api/dossies/:id/pdf`, `POST /api/dossies/:id/envios`, `GET/PATCH /api/admin/escandalos/revisao`, `GET/PATCH /api/infra/ai/summaries`, `GET/POST /api/infra/*`, `GET/POST /api/backfill/*`, `GET/POST /api/dossier/*`

---

## 5. Modelo de Dados e Automação de Ingestão

### 5.1 Principais Tabelas no PostgreSQL (`server/postgres/schema.sql`)
- **Núcleo Público:** `politicians`, `elected_offices_current`, `elected_office_coverage`, `politician_required_fields`, `politician_field_values`, `politician_field_attempts`, `politician_assets`, `politician_legal_events`, `politician_news`, `profile_scores`, `profile_score_history`
- **Legislativo e Contratos:** `legislative_matters`, `legislative_votes`, `public_contracts`
- **Economia e Fiscal:** `indicadores_economicos`, `economic_policy_reports`, `siconfi_rreo_lines`, `siconfi_rreo_batches`
- **Escândalos, Supersalários, Societário e Dossiês:** `scandals`, `scandal_editorial_queue`, `scandal_learning_progress`, `remuneration_records`, `companies`, `company_partners`, `politician_company_matches`, `dossier_exports`, `dossier_dispatches`
- **Usuários e Segurança:** `users` (com `cpf_hash` e `settings_json`), `user_sessions`, `password_reset_tokens`, `comments`, `reactions`, `sync_state`, `automation_jobs`, `system_logs`

### 5.2 Sincronização Automática (`server/postgres/autoSync.ts` + `server/worker.ts`)
O container `worker` opera de forma independente do servidor web:
1. **Bootstrap inicial automático:** ao subir, aguarda o schema PostgreSQL ficar pronto e verifica se `politicians`, `legislative_matters` ou `public_contracts` estão vazias; se estiverem, executa automaticamente a carga inicial das APIs oficiais.
2. **Ciclo diário agendado:** executa automaticamente **todos os dias às 09:00 e 20:00** (fuso `America/Sao_Paulo`, via `node-cron` com expressão `0 9,20 * * *`).
3. **Concorrência segura:** utiliza `pg_try_advisory_lock(hashtext('transparenciabr:auto-sync'))` para impedir sobreposição de execuções e isola cada etapa em `try/catch` (políticos federais → cargos em exercício → matérias legislativas → votações → contratos PNCP → indicadores econômicos → invalidação de cache Redis → registro em `sync_state`).

---

## 6. Engenharia de Segurança e Privacidade (LGPD)

| Controle | Implementação no TRANSPARENCIABR |
|---|---|
| **Armazenamento de Senhas** | `scrypt` com salt aleatório de 16 bytes por senha e comparação em tempo constante (`timingSafeEqual`), com política de 12 a 128 caracteres |
| **Sessões e Cookies** | Token aleatório de 256 bits armazenado em SHA-256 na tabela `user_sessions`, expiração em 12h, limite de sessões por usuário, cookie `HttpOnly; SameSite=Lax; Secure` (em prod) e revogação no logout/reset |
| **Recuperação de Senha** | Token único de 256 bits salvo apenas em SHA-256 (`password_reset_tokens`), validade de 30 min, resposta anti-enumeração e revogação de todas as sessões após redefinição |
| **Proteção de Dados Pessoais (LGPD)** | CPF pseudonimizado por HMAC-SHA256 com `CPF_HASH_SECRET` exclusivo por ambiente (fail-closed em produção se ausente); destinatários de envio de dossiê mascarados no banco |
| **Proteção HTTP & CSRF** | Helmet com CSP em produção, `x-powered-by` desabilitado, `trust proxy`, redirecionamento `HTTP -> HTTPS` (`301`), limite de payload (`100kb`), rate-limiting diferenciado em `/api` e mutações `/api/auth`, bloqueio CSRF cross-origin (`403`) |
| **Proteção contra SSRF e XSS** | Proxy de fotos (`server/security/remoteImage.ts`) bloqueia IPs privados/loopback/link-local/metadados cloud, valida resolução DNS e redirecionamentos, limita download a 5 MB e aceita apenas imagens raster seguras (bloqueando `SVG` e `HTML`); links editoriais restringidos a `http://`/`https://` |
| **Segurança de Banco e Erros** | Queries parametrizadas (`$1, $2...`), allowlist explícita de identificadores SQL (`isAllowedPoliticianColumn`), mensagens de erro `500` sanitizadas em produção (`safeErrorMessage`) e `/api/demo` desabilitada em produção |
| **Isolamento de Containers** | Imagem Docker multi-stage rodando como usuário não-root `USER node`, `no-new-privileges:true`, PostgreSQL e Redis em rede interna sem portas públicas e limites de RAM/CPU |

---

## 7. Rastreabilidade de Requisitos do Protótipo

| ID | Requisito | Situação | Evidência no Código |
|---|---|---|---|
| **R01** | Motor de ingestão de dados oficiais e pontuação de confiabilidade | **Implementado (parcial no societário)** | `server/postgres/autoSync.ts`, `server/scoring/*`, `server/societario/matching.ts` (sem carga da base da Receita Federal) |
| **R02** | Análise assistida com validação e fallback auditável | **Implementado** | `server/agents/swarm.ts` (regras determinísticas), `server/ai/ai-summarizer.ts`, moderação em `/admin` (`GET/PATCH /api/infra/ai/summaries`) |
| **R03** | Auditoria de supersalários com teto constitucional de referência | **Implementado** | `server/supersalary/ceiling.ts`, `server/postgres/importRemuneration.ts`, `client/pages/Supersalarios.tsx` |
| **R04** | Simulador de recuperação de desvios com base fiscal oficial | **Implementado** | `server/simulator/policy-simulator.ts`, `server/fiscal/revenueBaseline.ts` (SICONFI 27 UFs), `client/pages/Simulador.tsx` |
| **R05** | Geração de dossiê PDF com integridade SHA-256 e dispersão multicanal | **Implementado** | `server/dossier-export/pdf.ts`, `server/dispatch/channels.ts`, `client/pages/Dossies.tsx` |
| **R06** | Gestão de contas, recuperação de senha, perfil e operação segura | **Implementado** | `server/routes/auth.ts`, `RecuperarConta.tsx`, `Perfil.tsx`, `Configuracoes.tsx`, `AdminDashboard.tsx`, `BackfillAdmin.tsx` |

---

## 8. Evidências de Testes e Validação Técnica

Todas as verificações abaixo foram executadas sobre o código final da branch `main`:

| Teste | Comando / Procedimento | Resultado Obtido | Status |
|---|---|---|---|
| **T01 — Tipagem Estrita** | `tsc --noEmit` com `"strict": true` e `noFallthroughCasesInSwitch: true` | Código de saída `0` (zero erros em `client/`, `server/` e `shared/`) | **Aprovado** |
| **T02 — Suíte Unitária e Integração** | `vitest run` (frontend + backend) | **45 arquivos de teste / 151 testes aprovados** (100%) | **Aprovado** |
| **T03 — Build de Produção** | `vite build && vite build --config vite.config.server.ts` | SPA (`dist/spa`) e 4 entrypoints de servidor (`node-build.mjs`, `migrate.mjs`, `worker.mjs`, `economy-refresh.mjs`) gerados sem erro | **Aprovado** |
| **T04 — Integridade do Bundle e Isolamento** | `node scripts/verify-prod-bundle.mjs` | 7 arquivos de servidor validados contra 21 dependências de produção; isolamento `client -> server` preservado; zero segredos hardcoded | **Aprovado** |
| **T05 — Smoke Test em Modo Produção** | `node scripts/smoke-prod-server.mjs` (sobe `dist/server/node-build.mjs` com `NODE_ENV=production`) | **9/9 cenários aprovados**: fail-closed sem `CPF_HASH_SECRET`, Helmet/CSP, `/api/demo` 404, redirect HTTP→HTTPS 301, SPA fallback, API 404 JSON, `/api/auth/me` 401 `no-store`, bloqueio CSRF 403 e `/api/health` 503 sem vazamento | **Aprovado** |
| **T06 — Implantação Real em VPS** | Deploy Docker Compose via Coolify na Contabo Cloud VPS 6 (`transparenciabr.website`) | Aplicação online com HTTPS automático, migrações PostgreSQL aplicadas no boot e worker de sincronização automática configurado | **Aprovado** |

---

## 9. Referências Legais e Normativas

- **Brasil (referência principal):** Lei nº 12.527, de 18 de novembro de 2011 (Lei de Acesso à Informação — art. 5º). Fonte oficial: https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm
- **Brasil (proteção de dados):** Lei nº 13.709, de 14 de agosto de 2018 (Lei Geral de Proteção de Dados Pessoais — LGPD). Fonte oficial: https://www.planalto.gov.br/ccivil_03/_ato2017-2018/2018/lei/l13709.htm
- **Estônia (referência comparada):** *Public Information Act* (texto consolidado de 16/01/2016, § 4(1)). Fonte (WIPO Lex, tradução em inglês): https://www.wipo.int/wipolex/en/legislation/details/16467
- **Estados Unidos (referência comparada):** *Freedom of Information Act (FOIA)*, 5 U.S.C. § 552(a)(3)(A). Fonte oficial (US DOJ): https://www.justice.gov/oip/freedom-information-act-5-usc-552

---

## 10. Limitações Declaradas e Trabalhos Futuros

1. **Base Societária (Receita Federal):** o schema (`companies`, `company_partners`, `politician_company_matches`) e o algoritmo conservador de pareamento (`server/societario/matching.ts`) estão implementados e testados, mas a ingestão massiva de sócios da Receita Federal permanece dependente de carga externa.
2. **Auditoria de Supersalários (F03):** depende da importação de arquivos CSV oficiais (`pnpm db:pg:import:remuneracao <arquivo.csv> --fonte=<url>`) com validação de hash SHA-256; o teto de referência (R$ 46.366,19) deve ser conferido em publicação oficial antes de conclusões jurídicas.
3. **Integrações com Credenciais Externas:** envio de e-mails (recuperação de senha e dossiês), WhatsApp Cloud API, IA narrativa (Gemini/OpenRouter) e DataJud (CNJ) operam mediante configuração das respectivas chaves de ambiente no servidor; sem elas, o sistema degrada de forma controlada e transparente.
4. **Login Social (OAuth Google/Facebook):** exibido como `(em breve)` na interface; o sistema opera com autenticação própria por e-mail/senha (`scrypt`) e sessões revogáveis.
5. **Trabalhos Futuros:** ampliação dos coletores estaduais/municipais (além de MG/AM), carga automatizada da base pública de CNPJ/QSA da Receita Federal, adição de ESLint ao pipeline de CI e observabilidade centralizada com métricas Prometheus/Grafana.

---

## 11. Referências Internas do Repositório

- **URL de Produção:** https://transparenciabr.website
- **Checklist de Deploy Contabo + Coolify:** `docs/CONTABO_COOLIFY_DEPLOY_CHECKLIST.md`
- **Revisão Executiva do TCC:** `docs/tcc-revisao-transparenciabr.md`
- **Análise Arquitetural:** `docs/ANALISE_COMPLETA_PROJETO.md`
- **Manual Unificado:** `README.md`
- **Política de Segurança:** `SECURITY.md`
