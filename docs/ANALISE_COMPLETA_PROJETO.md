# Análise completa do Transparência BR

## 1. Resumo executivo

O Transparência BR é uma plataforma full stack de tecnologia cívica para reunir dados públicos brasileiros, contextualizar registros e permitir conferência nas fontes originais.

O projeto já possui uma base significativa:

- frontend React, TypeScript, Vite, React Router, Tailwind, Radix UI e Recharts;
- backend Express e TypeScript;
- PostgreSQL como persistência principal;
- Redis opcional para cache e coordenação;
- integrações com Câmara, Senado, TSE, IBGE, Banco Central, PNCP, DataJud, CGU, GDELT e Google News;
- autenticação por sessão persistida;
- score de confiabilidade com histórico e auditoria;
- enriquecimento de perfis de políticos;
- monitoramento de notícias e escândalos;
- revisão editorial;
- indicadores econômicos e relatórios diários;
- testes automatizados, typecheck, build e CI.

O maior desafio atual não é mais criar páginas isoladas. É consolidar governança, confiabilidade, atualização, autorização, SEO, observabilidade e uma experiência consistente entre todos os módulos.

## 2. Arquitetura atual

### Frontend

O cliente é uma SPA React com rotas em `client/App.tsx`.

Páginas disponíveis:

| Área | Rotas |
|---|---|
| Institucional | `/`, `/termos`, `/privacidade` |
| Exploração | `/explorar`, `/verificador` |
| Políticos | `/politicos`, `/politicos/:id` |
| Legislativo | `/votacoes`, `/votacoes/:id`, `/votacao` |
| Regional | `/radar-regional` |
| Economia | `/economia` |
| Contratos | `/contratos` |
| Escândalos | `/escandalos`, `/escandalos/:id` |
| Conta | `/login`, `/criar-conta`, `/recuperar-conta`, `/dashboard`, `/perfil`, `/configuracoes` |
| Administração | `/admin`, `/admin/backfill` |

Componentes importantes:

- header e navegação global;
- cards e modais de economia;
- explorador de escândalos;
- dossiê de escândalo;
- grafo de conexões;
- card de score;
- painel de engajamento;
- componentes Radix reutilizáveis;
- gráficos Recharts;
- mapas e componentes Leaflet.

### Backend

O servidor é criado em `server/index.ts` e expõe rotas sob `/api`.

Principais grupos:

- autenticação;
- busca global;
- exploração;
- indicadores;
- economia;
- contratos;
- legislação;
- políticos;
- perfis oficiais;
- escândalos;
- monitoramento jornalístico;
- fila editorial;
- score;
- enriquecimento;
- infraestrutura;
- plataforma;
- notificações;
- engajamento;
- health checks.

Camadas de proteção já existentes:

- Helmet;
- CORS por lista de origens;
- rate limit;
- payload limitado;
- validação Zod em várias rotas;
- cookies HttpOnly para novas sessões;
- proteção de origem para operações com sessão;
- timeouts HTTP;
- remoção de stack trace das respostas;
- validação de configuração insegura em produção.

## 3. Papéis dos agentes, workers e serviços

O projeto não possui um sistema de agentes autônomos baseado em LLM com múltiplos agentes. O que existe é uma arquitetura de agentes operacionais: adaptadores, pipelines, workers, jobs agendados e módulos de análise.

### Agente de ingestão legislativa

Responsabilidades:

- consultar Câmara e Senado;
- normalizar matérias;
- registrar autores, órgãos e tramitações;
- importar eventos e votos;
- preservar links oficiais;
- informar indisponibilidade sem produzir conteúdo fictício.

Fontes e módulos:

- `server/legislative`;
- `importFederalLegislative.ts`;
- `importFederalVotes.ts`;
- clientes Câmara e Senado.

### Agente de dados eleitorais e políticos

Responsabilidades:

- importar políticos federais e municipais;
- sincronizar cargos;
- carregar patrimônio e doações;
- normalizar partido, estado e cargo;
- manter histórico eleitoral;
- vincular fontes TSE, Câmara e Senado.

Principais scripts:

- `importFederalPoliticians.ts`;
- `importTseMunicipalElected2024.ts`;
- `importTseAssets.ts`;
- `importTseDonations.ts`;
- `syncFederalElectedOffices.ts`.

### Agente de enriquecimento de perfis

Responsabilidades:

- identificar campos ausentes;
- enfileirar tarefas;
- consultar fontes adicionais;
- validar respostas;
- consolidar evidências;
- gerar snapshots oficiais;
- atualizar cache de perfil.

Componentes:

- `dossier-sources.ts`;
- `dossier-field-resolver.ts`;
- `dossier-validation.ts`;
- `enrichment_jobs`;
- `runEnrichmentWorker.ts`;
- `coreFieldConsolidation.ts`.

Risco principal: correspondência de homônimos e associação automática de fontes. A revisão deve ser conservadora.

### Agente de score de confiabilidade

Responsabilidades:

- construir campos de perfil;
- calcular score;
- medir cobertura;
- ponderar qualidade das fontes;
- registrar fatores;
- persistir histórico;
- produzir auditoria do cálculo.

Componentes:

- `scoring-config.ts`;
- `profile-field-builder.ts`;
- `scoring-calculators.ts`;
- `scoring-orchestrator.ts`;
- `scoring-persistence-postgres.ts`;
- `scoring-routes.ts`.

O score deve ser apresentado como medida de cobertura e confiabilidade documental, nunca como julgamento moral ou prova de irregularidade.

### Agente econômico

Responsabilidades:

- consultar séries do Banco Central e IBGE;
- normalizar períodos e unidades;
- consultar dólar de mercado como referência indicativa;
- coletar notícias econômicas;
- gerar relatórios diários;
- usar IA somente quando credencial e modelo estiverem disponíveis;
- usar fallback determinístico quando não houver IA.

Componentes:

- `economy/sources.ts`;
- `economy/market.ts`;
- `economy/news.ts`;
- `economy/data.ts`;
- `economy/report.ts`;
- `economy/worker.ts`;
- `economy/policies.ts`.

### Agente de notícias

Responsabilidades atuais:

- descobrir matérias;
- consultar Google News RSS e GDELT;
- deduplicar resultados;
- extrair entidades;
- sugerir vínculos oficiais;
- enviar candidatos para revisão.

Limitação atual: a plataforma ainda depende demais do link original. Falta uma entidade editorial completa para matéria, resumo próprio, histórico de correções e página interna indexável.

### Agente de escândalos e dossiês

Responsabilidades:

- consumir dados oficiais e notícias de descoberta;
- separar caso político de notícia geral;
- montar pré-dossiê;
- classificar fatos confirmados e pontos em investigação;
- organizar entidades, documentos e linha do tempo;
- enviar para fila editorial;
- materializar dossiê somente após revisão.

Componentes:

- `pipeline/scandal-ingestion.ts`;
- `pipeline/harvestOfficialScandals.ts`;
- `routes/scandalMonitoring.ts`;
- `routes/scandalReview.ts`;
- `routes/scandals.ts`;
- tabelas `scandals`, `scandal_editorial_queue` e `scandal_ingestion_runs`.

### Agente de contratos

Responsabilidades:

- importar PNCP;
- normalizar fornecedor, órgão, valor e datas;
- relacionar licitações e contratos;
- permitir filtros e busca;
- preservar identificador PNCP.

### Agente regional

Responsabilidades:

- consultar municípios e estados no IBGE;
- consolidar dados regionais;
- relacionar políticos, contratos, indicadores e notícias;
- fornecer dados para mapas e tabelas.

### Agente de infraestrutura

Responsabilidades:

- health check;
- status do banco e Redis;
- cache;
- jobs de enriquecimento;
- logs de sistema;
- reindexação;
- métricas de plataforma.

### Papéis humanos recomendados

Além dos agentes técnicos, o produto precisa formalizar papéis operacionais:

| Papel | Responsabilidade |
|---|---|
| Administrador | usuários, permissões, infraestrutura e configurações críticas |
| Editor | revisão de notícias, dossiês e textos públicos |
| Revisor jurídico | status processual, documentos e linguagem de risco |
| Analista de dados | qualidade, cobertura, duplicidade e divergências |
| Analista econômico | metodologia, séries e relatórios econômicos |
| Moderador | comentários, denúncias e contestação de dados |
| Auditor | consulta de histórico e verificação independente |

## 4. Modelo de dados

O PostgreSQL concentra:

- catálogo e pesos de fontes;
- políticos e partidos;
- cargos atuais e históricos;
- campos, tentativas e snapshots oficiais;
- notícias e eventos legais;
- patrimônio;
- score, fatores, histórico e auditoria;
- contratos públicos;
- matérias e votos legislativos;
- escândalos, ingestões, fila editorial e geografia;
- progresso de aprendizagem;
- usuários, sessões, comentários e reações;
- jobs de automação;
- logs do sistema;
- alertas;
- relatórios de política econômica.

Pontos fortes:

- uso de índices para busca e ordenação;
- JSONB para detalhes heterogêneos;
- materialized view para cache de perfis;
- histórico de score;
- tabelas de evidência e auditoria.

Pontos a melhorar:

- criar migrations versionadas em vez de depender apenas de um schema monolítico;
- adicionar constraints para papéis, status e tipos;
- criar trilha de auditoria para alterações administrativas;
- padronizar timestamps e timezone;
- separar claramente dado bruto, dado normalizado e dado publicado;
- aplicar retenção para payloads brutos;
- garantir backup e restauração testada.

## 5. Fluxos de dados

### Fluxo de fonte oficial

1. Cliente de fonte consulta endpoint oficial.
2. Resposta é validada.
3. Payload bruto pode ser armazenado.
4. Normalizador converte para modelo interno.
5. Persistência usa upsert e identificador externo.
6. Cache é invalidado.
7. Frontend consulta o modelo público.
8. Fonte, data e limitações são exibidas.

### Fluxo de notícia

1. Busca jornalística descobre matéria.
2. Resultado é normalizado e deduplicado.
3. Entidades são extraídas.
4. Vínculos oficiais são sugeridos.
5. Candidato entra na fila editorial.
6. Editor aprova, rejeita ou solicita evidência.
7. Só então pode virar pré-dossiê ou dossiê público.

### Fluxo de enriquecimento

1. Campos obrigatórios ausentes são identificados.
2. Jobs são criados com prioridade.
3. Worker busca fontes compatíveis.
4. Resposta é validada.
5. Evidência e tentativa são registradas.
6. Campo consolidado é materializado.
7. Score e cache podem ser recalculados.

### Fluxo econômico

1. Séries oficiais são consultadas.
2. Mercado e notícias são coletados separadamente.
3. Dados são normalizados por período.
4. Relatório diário é gerado por regras ou IA.
5. Edição é persistida.
6. Interface mostra fonte, método e limitações.

## 6. Rotinas e automações

### Workers iniciados pelo servidor

- atualização econômica a cada 15 minutos;
- relatório econômico diário;
- worker opcional de enriquecimento PostgreSQL;
- manutenção de score atualmente desativada no módulo legado SQLite;
- health checks e cache.

### Scheduler PostgreSQL

`server/postgres/scheduler.ts` define jobs para:

- patrimônio TSE diário;
- doações TSE diário;
- sanções CGU semanal;
- legislação federal a cada 12 horas;
- contratos PNCP diário;
- DataJud semanal;
- notícias a cada 6 horas;
- empresas/QSA semanal;
- ingestão de escândalos a cada 8 horas.

Achado importante: o scheduler não aparece importado no servidor principal. Deve ser documentado como processo separado ou integrado explicitamente com lock distribuído. Não se deve assumir que esses cron jobs estão rodando apenas porque o arquivo existe.

### Coordenação

- `trackedWorker.ts` usa advisory lock PostgreSQL para jobs PNCP e DataJud.
- Workers de enriquecimento usam filas no banco.
- Redis é opcional e hoje precisa ser obrigatório em produção para comportamento consistente entre instâncias.

## 7. Segurança atual

Implementado:

- Helmet;
- CORS com origens explícitas;
- rate limit;
- limite de JSON e URL encoded;
- sessões com token aleatório persistido por hash;
- cookie HttpOnly para novas sessões;
- SameSite e Secure em produção;
- validação de origem em operações com cookie;
- scrypt para senha;
- hash HMAC para novos CPFs;
- limpeza e limite de sessões;
- bloqueio de força bruta;
- Redis opcional para bloqueio distribuído;
- validação de configuração insegura em produção;
- Neo4j desabilitado por padrão;
- timeouts de conexão HTTP;
- container sem root;
- PostgreSQL Docker preso a localhost;
- remoção do fallback administrativo por token;
- respostas sem stack trace.

Pendências prioritárias:

- tornar Redis obrigatório em produção;
- criar 2FA para administradores;
- adicionar trilha de auditoria;
- completar recuperação e alteração de senha;
- remover coluna legada de CPF;
- testar CSRF e autorização em todas as rotas;
- substituir rate limit em memória por store distribuído;
- criar scanner de segredos no CI;
- adicionar SAST e testes de dependências;
- configurar backup criptografado e restore testado;
- revisar permissões de banco e de object storage.

## 8. SEO e conteúdo

Situação atual:

- `index.html` possui descrição e Open Graph básicos;
- a SPA não possui estratégia completa de SEO por rota;
- não há blog estruturado;
- não há página interna de notícia consolidada;
- não há sitemap e robots confirmados no inventário;
- existe inconsistência de nome entre `TransBrasil` e `TransparênciaBR`.

Necessário:

- metadata dinâmica por página;
- canonical;
- Open Graph e imagem social;
- JSON-LD;
- sitemap por conteúdo;
- robots;
- SSR/prerender para páginas públicas;
- página `/noticias`;
- blog com revisão editorial;
- páginas públicas indexáveis de político, contrato, votação e dossiê;
- metodologia e fontes como conteúdo de primeira classe.

## 9. Frontend e experiência

Pontos fortes:

- cobertura ampla de áreas;
- componentes reutilizáveis;
- React Query;
- estados de erro em várias páginas;
- modais e gráficos;
- navegação responsiva;
- lazy loading de escândalos.

Riscos e melhorias:

- garantir que todos os botões tenham destino ou ação;
- evitar filtros com carregamento infinito sem paginação;
- aumentar tipografia e áreas de toque;
- manter filtros na URL;
- evitar deslocamento de layout durante carregamento;
- adicionar foco preso e Escape em modais;
- testar leitor de tela e teclado;
- usar tabelas alternativas para mapas e gráficos;
- diferenciar claramente “sem dados” de “fonte indisponível”;
- remover qualquer placeholder que possa parecer dado real.

## 10. Qualidade e testes

Existem testes unitários e de integração para:

- autenticação;
- economia;
- contratos;
- health check;
- escândalos;
- fontes oficiais;
- normalização legislativa;
- score;
- perfis políticos;
- componentes específicos.

Ainda faltam:

- testes E2E com navegador real;
- testes de autorização em todas as rotas;
- testes de acessibilidade com axe;
- testes de carga;
- testes de indisponibilidade de cada fonte;
- testes de migração e restauração de banco;
- testes de concorrência dos workers;
- cobertura mínima por módulo;
- lint obrigatório no CI;
- scanner de segredos e SAST.

## 11. Estado por produto

### Políticos

Base funcional e rica, com fontes, cargos, score, enriquecimento e evidências. Precisa de governança de identidade, histórico por campo, contestação, comparação e transparência completa da fórmula do score.

### Legislativo

Integra Câmara e Senado e possui normalização de matérias, tramitação e votos. Precisa de melhor cobertura, paginação, fallback explícito, comparação de bancadas e garantia de atualização agendada.

### Economia

Tem séries oficiais, mercado, notícias, relatórios e fallback por regras. Precisa de versões auditáveis, metodologia pública, comparação histórica, status de IA e distinção permanente entre oficial, mercado e estimativa.

### Escândalos

Tem ingestão, pré-dossiê, fila editorial, entidades, documentos, geografia e status. Precisa de revisão em dois níveis, contestação, contraditório, histórico de publicação e bloqueio rigoroso de inferências não documentadas.

### Contratos

Tem integração PNCP e estrutura de persistência. Precisa de aditivos, licitação, fornecedor recorrente, histórico, concentração e explicações para qualquer classificação de risco.

### Radar regional

Tem base de consultas regionais e visualização. Precisa consolidar fontes estaduais e municipais, datas, cobertura, alternativa tabular e tratamento de regiões sem dados.

### Conta e comunidade

Tem cadastro, login, perfil, comentários e reações. Precisa de recuperação real, 2FA, moderação, exclusão de conta, preferências de privacidade e centro de notificações.

### Administração

Tem backfill, fila editorial, infraestrutura e operações de enriquecimento. Precisa virar um console operacional completo com papéis, auditoria, tarefas, histórico, backups, fontes, jobs e qualidade de dados.

## 12. Riscos principais

| Risco | Impacto | Tratamento |
|---|---:|---|
| Fonte externa indisponível | alto | cache, timeout, retry, estado explícito e monitoramento |
| Homônimo associado ao político errado | crítico | matching conservador, revisão e evidência de identidade |
| Notícia tratada como prova | crítico | estados editoriais e linguagem jurídica controlada |
| Dado desatualizado | alto | data, TTL, alertas e jobs observáveis |
| IA produzir afirmação sem fonte | alto | prompts com evidência, citações e fallback por regras |
| Cron não executado | alto | processo explícito, métricas e alertas de job |
| Admin sem auditoria | crítico | RBAC, log imutável e revisão dupla |
| Backup não restaurável | crítico | testes periódicos de restore |
| SEO limitado pela SPA | médio | SSR/prerender e metadata por rota |
| Cache servir dado privado | alto | `no-store`, escopo por usuário e testes |

## 13. Ordem recomendada de execução

### Fase 1 — fundação e risco

1. Tornar Redis obrigatório em produção.
2. Criar auditoria administrativa.
3. Consolidar RBAC.
4. Completar recuperação e alteração de senha.
5. Finalizar migração de CPF.
6. Configurar backup e restore.
7. Confirmar e operacionalizar scheduler.
8. Adicionar testes E2E e de autorização.

### Fase 2 — confiabilidade de dados

1. Painel de qualidade e cobertura.
2. Histórico por campo de político.
3. Governança de identidade e homônimos.
4. Revisão dupla de dossiês sensíveis.
5. Páginas internas de notícias.
6. Versionamento de relatórios econômicos.
7. Alertas de fonte desatualizada.

### Fase 3 — SEO e crescimento

1. Metadata por rota.
2. Sitemap e robots.
3. SSR/prerender.
4. Blog.
5. RSS e newsletter.
6. Páginas públicas indexáveis.
7. Compartilhamento e links permanentes.

### Fase 4 — experiência avançada

1. Comparação de políticos.
2. Favoritos e alertas.
3. Exportações.
4. Acessibilidade avançada.
5. PWA.
6. Visualizações regionais comparáveis.
7. Grafo baseado somente em evidências.

## 14. Definição de pronto

Nenhum item deve ser considerado concluído apenas porque a tela aparece.

Uma funcionalidade está pronta quando possui:

- frontend e backend;
- validação de entrada;
- autorização;
- estados de carregamento, vazio e erro;
- fonte, data e limitações quando aplicável;
- testes automatizados;
- documentação;
- acessibilidade básica;
- logs e métricas operacionais;
- revisão de segurança e privacidade;
- migração ou configuração reproduzível;
- rollback ou recuperação quando houver persistência.

## 15. Relação com o roadmap executável

O checklist de execução está em [`ROADMAP_MELHORIAS.md`](./ROADMAP_MELHORIAS.md). Este documento explica o estado e a arquitetura; o roadmap registra o trabalho a fazer e seus critérios de conclusão.
