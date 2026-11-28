# CONTEXTO — Transparência BR

Este arquivo permite que uma nova equipe continue o trabalho sem consultar a conversa anterior.

## 1. Objetivo do projeto

O Transparência BR é uma plataforma brasileira de tecnologia cívica para consultar, cruzar e explicar dados públicos com rastreabilidade. O produto reúne informações de políticos, eleições, patrimônio, doações, cargos, votações, matérias legislativas, contratos, indicadores econômicos, notícias e casos em monitoramento.

Princípios obrigatórios:

- não inventar dados, documentos, valores ou vínculos;
- separar fonte oficial, notícia, monitoramento, investigação e condenação;
- mostrar fonte, data, período e limitações;
- preservar presunção de inocência;
- informar indisponibilidade de fonte sem preencher conteúdo fictício;
- permitir conferência e contestação.

## 2. Localização e estado do repositório

- Projeto: `C:\Users\Usuario\Desktop\Area de Trabalho\transparenciabr.com`
- Branch atual: `main`
- Package manager: `pnpm@11.25.0`
- Package name: `transparencia-br`
- Node exigido: `>=22.12.0`
- Stack: React 18, TypeScript, Vite, Express 5, PostgreSQL, Redis opcional, Vitest, Tailwind, Radix UI e Recharts.
- O `package.json` não possui campo de versão do produto.
- Existem muitas alterações não commitadas. Não executar `git reset`, `git checkout` ou limpeza ampla. As alterações pertencem ao trabalho atual.

Validação mais recente:

- `pnpm typecheck`: aprovado;
- `pnpm test`: 35 arquivos e 97 testes aprovados;
- `pnpm build`: frontend e backend aprovados;
- `pnpm audit --prod --audit-level high`: nenhuma vulnerabilidade conhecida.

O build do frontend emite aviso de chunks acima de 500 kB, principalmente vendors React e graph.

## 3. Arquitetura atual

### Frontend

Rotas em `client/App.tsx`:

- `/`, `/explorar`, `/verificador`;
- `/politicos`, `/politicos/:id`;
- `/votacoes`, `/votacoes/:id`, `/votacao`;
- `/radar-regional`;
- `/economia`;
- `/contratos`;
- `/escandalos`, `/escandalos/:id`;
- `/login`, `/criar-conta`, `/recuperar-conta`;
- `/dashboard`, `/perfil`, `/configuracoes`;
- `/admin`, `/admin/backfill`;
- `/termos`, `/privacidade`.

### Backend

O servidor principal está em `server/index.ts` e expõe `/api`.

Grupos de rotas:

- autenticação;
- busca e exploração;
- indicadores e economia;
- contratos;
- legislação;
- políticos e evidências oficiais;
- escândalos e monitoramento;
- fila editorial;
- score de confiabilidade;
- enriquecimento de perfis;
- infraestrutura, plataforma e health checks;
- notificações e engajamento.

### Persistência

O schema está em `server/postgres/schema.sql`. As principais áreas são:

- `source_catalog`;
- `politicians`, partidos, cargos, aliases e snapshots;
- campos, tentativas e jobs de enriquecimento;
- histórico, fatores e auditoria de score;
- notícias e eventos legais;
- patrimônio;
- contratos públicos;
- matérias e votos legislativos;
- escândalos, ingestões, fila editorial e geografia;
- usuários, sessões, comentários e reações;
- jobs de automação, logs, alertas e relatórios econômicos.

## 4. O que já foi feito

### Produto e dados

- Integrações com Câmara, Senado, TSE, IBGE, Banco Central, PNCP e DataJud.
- Camadas de normalização legislativa, política, regional e econômica.
- Página de políticos com perfis, cargos, fontes, evidências, votos, alertas e score.
- Score de confiabilidade com configuração, cálculo, fatores, histórico, persistência e auditoria.
- Enriquecimento por campos ausentes com fila e snapshots.
- Economia com séries oficiais, mercado, notícias, relatório diário e fallback determinístico quando IA não está disponível.
- Escândalos separados de notícias gerais, com ingestão, entidades, documentos, linha do tempo, geografia e fila editorial.
- Contratos PNCP e radar regional.
- Fallbacks sem dados fictícios quando `ENABLE_DEMO_DATA` está desativado.

### Segurança já implementada

- Helmet e `x-powered-by` desativado.
- CORS com origens configuradas.
- Rate limit global e específico para autenticação.
- Limite de payload JSON e URL encoded.
- Senhas com scrypt.
- Sessões aleatórias persistidas por hash no PostgreSQL.
- Cookie HttpOnly `transparencia_session`, SameSite e Secure em produção.
- Cookie limitado ao caminho `/api`.
- Compatibilidade temporária com Bearer para sessões antigas.
- Proteção de origem para operações mutáveis com sessão.
- Comparação constante de segredos.
- CPF novo pseudonimizado com HMAC.
- Script `server/postgres/migrateCpfHashes.ts` para CPF legado.
- Bloqueio de força bruta local e Redis quando habilitado.
- Limpeza e limite de sessões por usuário.
- Neo4j desabilitado por padrão.
- Configuração insegura de produção rejeitada no startup.
- Timeouts de requisição, headers e keep-alive.
- Container da aplicação sem root.
- PostgreSQL Docker exposto somente em localhost e com senha obrigatória.
- Fallback administrativo `x-admin-token` removido; rotas administrativas dependem de sessão com papel `admin`.

### Documentação criada

- `docs/ROADMAP_MELHORIAS.md`: checklist executável do produto.
- `docs/ANALISE_COMPLETA_PROJETO.md`: análise arquitetural detalhada.
- `docs/PANOPTICON_CIVICO_TCC_REVISADO.docx` e `docs/TRANSPARENCIA_BR_TCC_REVISADO.docx`: documentação acadêmica revisada.
- `reports/`: relatórios de economia, fontes e operações.

## 5. Decisões tomadas e motivo

| Decisão | Motivo |
|---|---|
| Nome oficial: Transparência BR | O nome antigo “Panopticon” não representa mais o produto. |
| PostgreSQL como fonte principal | Persistência relacional, auditoria, histórico e consultas estruturadas. |
| Redis opcional durante desenvolvimento | Permite executar localmente sem Redis, mas deve ser obrigatório em produção. |
| Sessão por cookie HttpOnly | Reduz exposição de token a XSS e evita armazenar credencial no `localStorage`. |
| Bearer mantido temporariamente | Evita invalidar sessões antigas durante a migração. Deve ser removido depois. |
| Scrypt para senhas | Resistência a ataques de força bruta e alinhamento com a implementação atual. |
| HMAC para CPF | Permite unicidade sem guardar o CPF novo em texto puro. |
| Notícias não são escândalos automaticamente | Notícia é camada de descoberta; dossiê exige vínculo e revisão. |
| IA não pode substituir fonte | Relatórios econômicos e narrativas devem indicar método, fontes e limitações. |
| `ENABLE_DEMO_DATA=false` por padrão | Impede que dados de demonstração pareçam dados reais. |
| Neo4j desabilitado por padrão | Evita iniciar serviço com credenciais padrão ou dependência não configurada. |
| Fallback sem dados fictícios | Falha externa deve ser visível ao usuário, não mascarada por zeros ou placeholders. |
| Um roadmap e uma análise separados | `ROADMAP_MELHORIAS.md` controla execução; `ANALISE_COMPLETA_PROJETO.md` explica arquitetura e estado. |

## 6. Arquivos de referência

### Entrada e execução

- `package.json`: scripts, dependências e versão de Node.
- `pnpm-lock.yaml`: lockfile.
- `.env.example`: variáveis esperadas.
- `README.md`: instalação e operação.
- `Dockerfile`: imagem de produção.
- `docker-compose.yml`: PostgreSQL local.
- `.github/workflows/ci.yml`: CI.

### Aplicação

- `client/App.tsx`: mapa de rotas frontend.
- `client/pages/`: páginas do produto.
- `client/components/`: componentes reutilizáveis.
- `server/index.ts`: composição do backend e middleware.
- `server/routes/`: API.
- `shared/api.ts`: tipos compartilhados.

### Dados e agentes

- `server/postgres/schema.sql`: schema.
- `server/postgres/import*.ts`: importadores oficiais.
- `server/postgres/enrichment.ts`: fila e enriquecimento.
- `server/postgres/trackedWorker.ts`: lock de workers.
- `server/postgres/scheduler.ts`: cron jobs definidos; confirmar se é executado em produção.
- `server/economy/`: séries, mercado, notícias e relatórios.
- `server/pipeline/`: ingestão e colheita de escândalos.
- `server/scoring/`: score de confiabilidade.
- `server/dossier/`: fontes, resolução e validação de campos.
- `server/ai/`: sumarização e análise narrativa.
- `server/cache/redis.ts`: cache e cliente Redis.
- `server/security/auth.ts`: sessões, senha, CPF e autorização.

### Documentação de produto

- `docs/ROADMAP_MELHORIAS.md`: plano oficial.
- `docs/ANALISE_COMPLETA_PROJETO.md`: diagnóstico completo.
- `docs/CONTEXTO.md`: este arquivo.

## 7. O que está pendente

### Fase 1 — fundação

- Tornar Redis obrigatório em produção.
- Criar auditoria administrativa completa.
- Consolidar RBAC com papéis granulares.
- Completar recuperação e alteração de senha.
- Adicionar 2FA para administradores.
- Remover coluna legada de CPF após migração.
- Configurar backup criptografado e teste de restore.
- Confirmar e operacionalizar `server/postgres/scheduler.ts`.
- Criar testes E2E e testes de autorização por rota.

### Dados e produto

- Histórico por campo de político e governança de homônimos.
- Explicação completa do score, pesos, cobertura e divergências.
- Página interna de notícias com resumo próprio, fonte, data e histórico.
- Revisão dupla para dossiês sensíveis.
- Contraditório e contestação de dados.
- Versionamento de relatórios econômicos.
- Alertas para fonte desatualizada.
- Aditivos, licitações e histórico de fornecedores em contratos.

### SEO e conteúdo

- Corrigir definitivamente título e marca no `index.html`.
- Criar metadata por rota.
- Criar canonical, Open Graph completo, JSON-LD, `robots.txt` e sitemap.
- Planejar SSR/prerender para páginas públicas.
- Criar `/noticias` e `/blog`.
- Criar páginas públicas indexáveis de políticos, casos, contratos e matérias.

### Experiência

- Aumentar tipografia e áreas de toque.
- Corrigir estados de carregamento e filtros.
- Remover botões sem destino.
- Adicionar paginação real.
- Melhorar teclado, leitores de tela, contraste e modais.
- Criar comparação, favoritos, alertas e exportações.

### Engenharia

- Code splitting para chunks acima de 500 kB.
- Migrations versionadas.
- OpenAPI.
- Circuit breaker e retry com backoff por fonte.
- Request ID e logs correlacionados.
- SAST, secret scan, lint e cobertura no CI.
- Testes de carga, acessibilidade, integração real e falhas externas.

## 8. Problemas conhecidos

1. **Scheduler possivelmente não iniciado:** `server/postgres/scheduler.ts` define jobs, mas não há importação evidente no servidor principal. Confirmar se é processo separado ou integrar com segurança.
2. **Redis ainda opcional:** o fallback local não é suficiente para múltiplas instâncias em produção.
3. **Bearer temporário:** clientes antigos ainda podem usar Authorization Bearer; remover após período de migração.
4. **CPF legado:** a coluna antiga ainda existe até a migração ser executada e validada.
5. **Admin ainda básico:** falta RBAC granular e trilha de auditoria.
6. **Notícias dependem do link original:** falta página editorial interna completa.
7. **SEO de SPA:** metadata é principalmente global e não há estratégia completa de indexação por entidade.
8. **Chunks grandes:** graph e vendors aumentam o carregamento inicial.
9. **Fontes externas variáveis:** disponibilidade, periodicidade, limites e credenciais podem degradar o conteúdo.
10. **Dados demo:** devem permanecer desativados em produção e ser verificados no startup/deploy.
11. **Cobertura operacional:** faltam backups verificados, métricas públicas e alertas completos.

## 9. Próximo passo exato

Implementar a Fase 1, item “Redis obrigatório em produção”.

### Arquivos a alterar

- `server/index.ts`: falhar no startup de produção quando `REDIS_ENABLED` não for `true`.
- `server/cache/redis.ts`: validar `REDIS_URL`, autenticação e conexão inicial.
- `server/routes/health.ts`: retornar Redis como dependência obrigatória em produção.
- `.env.example`: documentar `REDIS_ENABLED=true`, `REDIS_URL` e segredo necessário.
- `docker-compose.yml`: adicionar serviço Redis local com volume e senha de desenvolvimento.
- `.github/workflows/ci.yml`: iniciar Redis no job de integração.
- `server/security/auth.spec.ts` e testes de health: cobrir Redis ausente, disponível e indisponível.
- `docs/ROADMAP_MELHORIAS.md`: marcar o item somente após validação.

### Critérios de aceitação

- Em produção, o servidor não inicia sem Redis configurado.
- Bloqueio de login e rate limit funcionam entre duas instâncias.
- Health check retorna falha clara quando Redis obrigatório está indisponível.
- Desenvolvimento local continua documentado e reproduzível.
- Typecheck, testes, build e CI permanecem aprovados.

Depois disso, seguir para auditoria administrativa e RBAC granular.

## 10. Comandos úteis

```bash
pnpm install
pnpm db:pg:migrate
pnpm dev
pnpm typecheck
pnpm test
pnpm build
pnpm check
pnpm db:pg:migrate:cpf
pnpm economy:refresh
pnpm db:pg:enrichment:run
```

Não executar migrações destrutivas ou limpeza do repositório sem backup e confirmação da equipe.
