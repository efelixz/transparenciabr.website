# Transparência BR — Roadmap completo de melhorias

Documento de referência para evolução do produto, segurança, dados, conteúdo, SEO, administração e operação.

## Objetivo

Transformar o Transparência BR em uma plataforma pública auditável, acessível e confiável. Toda informação exibida deve ter fonte, data, status, contexto, histórico e caminho de conferência.

## Critérios gerais

- Não inventar dados, documentos, valores, pessoas ou vínculos.
- Diferenciar dado oficial, notícia, monitoramento, investigação e condenação.
- Exibir fonte, data de coleta, período de referência e limitações.
- Preservar presunção de inocência e direito de contestação.
- Manter estados explícitos de carregamento, sucesso, vazio e erro.
- Não expor segredos, tokens, CPF ou informações pessoais desnecessárias.
- Toda funcionalidade deve ter testes, documentação e rota de recuperação em caso de falha.

## 1. Segurança e privacidade

### Autenticação e autorização

- [x] Remover definitivamente o fallback `x-admin-token`.
- [ ] Exigir sessão autenticada e papel administrativo em todas as rotas administrativas.
- [ ] Criar papéis: administrador, editor, revisor jurídico, analista econômico e moderador.
- [ ] Implementar permissões por recurso e ação.
- [ ] Criar gerenciamento de usuários e permissões no painel admin.
- [ ] Implementar recuperação de conta com token de uso único e expiração.
- [ ] Implementar alteração de senha.
- [ ] Revogar sessões ao trocar senha ou desativar conta.
- [ ] Adicionar autenticação em dois fatores para administradores.
- [x] Tornar Redis obrigatório em produção para rate limit e bloqueio de login. Sessões seguem no PostgreSQL.
- [ ] Registrar login, logout, falhas, bloqueios e alterações de permissão.

### Dados pessoais e LGPD

- [ ] Finalizar a migração de CPFs legados para hash HMAC.
- [ ] Remover a coluna legada de CPF em texto puro após validação da migração.
- [ ] Criar exportação de dados da conta.
- [ ] Criar exclusão ou anonimização de conta.
- [ ] Definir retenção por categoria de dado.
- [ ] Registrar consentimento com versão e data.
- [ ] Separar dados públicos de dados de conta.
- [ ] Criar fluxo de atendimento a solicitações LGPD.
- [ ] Revisar a política de privacidade conforme a implementação real.
- [ ] Minimizar coleta de CPF, nascimento, cidade e estado.

### Infraestrutura

- [ ] HTTPS obrigatório em produção.
- [ ] PostgreSQL privado, com usuário de menor privilégio.
- [ ] Redis com autenticação e TLS.
- [ ] Backup automático criptografado.
- [ ] Teste periódico de restauração.
- [ ] Rotação de chaves e segredos.
- [ ] Scanner de segredos no CI.
- [ ] Logs sem CPF, senha, token ou URL assinada.
- [ ] Monitoramento de uptime, erros e latência.
- [ ] Alertas para falhas de banco, Redis, fontes externas e jobs.

## 2. SEO e descoberta

### Metadados

- [ ] Padronizar o nome oficial do produto: `Transparência BR`.
- [ ] Corrigir a inconsistência entre `TransBrasil`, `TransparênciaBR` e demais variações.
- [ ] Definir título e descrição específicos por rota.
- [ ] Adicionar URL canônica.
- [ ] Adicionar Open Graph completo e imagem social.
- [ ] Adicionar Twitter Cards.
- [ ] Adicionar JSON-LD para `Organization`, `WebSite`, `Person`, `NewsArticle`, `Dataset` e `GovernmentService`.

### Indexação

- [ ] Criar `robots.txt`.
- [ ] Criar `sitemap.xml`.
- [ ] Criar sitemaps de políticos, notícias, escândalos, contratos e votações.
- [ ] Bloquear login, cadastro, admin e configurações da indexação.
- [ ] Implementar prerenderização ou SSR para páginas públicas.
- [ ] Criar breadcrumbs.
- [ ] Monitorar Google Search Console.
- [ ] Corrigir títulos duplicados, links quebrados e páginas sem descrição.

### Conteúdo indexável

- [ ] Página pública de cada político.
- [ ] Página pública de cada caso documentado.
- [ ] Página pública de cada notícia capturada.
- [ ] Página pública de contratos relevantes.
- [ ] Textos introdutórios reais para cada seção.
- [ ] Glossário político, econômico e jurídico.
- [ ] Página de metodologia e página de fontes.

## 3. Funcionalidades gerais

- [ ] Busca global com filtros combináveis.
- [ ] Busca por nome, partido, cargo, estado, município, tema e período.
- [ ] Favoritos.
- [ ] Alertas personalizados.
- [ ] Comparação entre políticos.
- [ ] Comparação entre períodos econômicos.
- [ ] Exportação CSV, JSON e PDF.
- [ ] Compartilhamento por links permanentes.
- [ ] Impressão de dossiês.
- [ ] Modo de alto contraste.
- [ ] Controle de tamanho da fonte.
- [ ] PWA e cache offline de conteúdos já consultados.
- [ ] Central de ajuda.
- [ ] Página de correções e erratas.
- [ ] Sistema de denúncia de erro em dados.
- [ ] Feedback por página.
- [ ] Histórico de versões dos dados.

## 4. Página inicial

- [ ] Explicar o produto em poucos segundos.
- [ ] Mostrar números reais, data e fonte.
- [ ] Separar dado oficial, notícia, investigação e análise.
- [ ] Adicionar busca principal.
- [ ] Mostrar fontes principais.
- [ ] Mostrar última atualização.
- [ ] Mostrar indisponibilidade de integrações.
- [ ] Remover números vazios ou sem contexto.
- [ ] Criar seção “Como verificamos”.
- [ ] Criar seção “O que mudou hoje”.
- [ ] Destacar políticos, economia, contratos, votações e notícias.

## 5. Explorar

- [ ] Busca tolerante a acentos e variações de grafia.
- [ ] Filtros combináveis e persistidos na URL.
- [ ] Paginação real e ordenação.
- [ ] Busca por entidade, fonte e período.
- [ ] Indicação de origem em cada resultado.
- [ ] Estado vazio útil e explicativo.
- [ ] Cancelamento de requisições anteriores.
- [ ] Debounce e cache consistentes.
- [ ] Timeout e nova tentativa.
- [ ] Eliminar fila infinita ao filtrar.
- [ ] Links permanentes para resultados.

## 6. Políticos

### Perfis

- [ ] Linha do tempo política.
- [ ] Histórico de cargos e mandatos.
- [ ] Partido por período.
- [ ] Presença em plenário.
- [ ] Votações nominais.
- [ ] Projetos apresentados e relatorias.
- [ ] Gastos parlamentares e emendas.
- [ ] Patrimônio por eleição.
- [ ] Doações recebidas.
- [ ] Empresas relacionadas com evidência.
- [ ] Processos com status jurídico.
- [ ] Notícias vinculadas.
- [ ] Histórico de correções.
- [ ] Data individual de cada fonte.
- [ ] Grau de confiança por campo.

### Score de confiabilidade

- [ ] Exibir fórmula e pesos.
- [ ] Exibir fontes utilizadas.
- [ ] Exibir data de cálculo.
- [ ] Exibir cobertura e campos ausentes.
- [ ] Exibir divergências entre fontes.
- [ ] Exibir penalidades e intervalo de confiança.
- [ ] Exibir histórico do score.
- [ ] Explicar em linguagem simples.
- [ ] Permitir contestação de dados.
- [ ] Evitar interpretação moral ou acusatória.

### Privacidade e identidade

- [ ] Nunca exibir CPF completo.
- [ ] Não inferir idade, naturalidade ou ideologia sem declarar o método.
- [ ] Diferenciar dado declarado de dado calculado.
- [ ] Exibir “não localizado” quando não houver fonte.
- [ ] Exigir revisão para homônimos e vínculos sensíveis.

## 7. Votações

- [ ] Filtros por casa, partido, estado, tema e período.
- [ ] Detalhe de cada votação.
- [ ] Lista nominal completa.
- [ ] Separar ausência, obstrução e voto não registrado.
- [ ] Comparar bancadas.
- [ ] Histórico de mudança de voto.
- [ ] Exportação.
- [ ] Busca por matéria.
- [ ] Link direto para Câmara ou Senado.
- [ ] Aviso explícito de fonte indisponível.
- [ ] Nunca substituir voto ausente por valor padrão.

## 8. Notícias

- [ ] Criar página interna `/noticias`.
- [ ] Capturar título, resumo, fonte, data e URL original.
- [ ] Criar resumo próprio com atribuição.
- [ ] Não reproduzir conteúdo protegido.
- [ ] Deduplicar matérias.
- [ ] Agrupar matérias do mesmo evento.
- [ ] Extrair políticos, órgãos, empresas e locais.
- [ ] Mostrar correções e atualizações.
- [ ] Classificar fonte: oficial, jornalística, opinião ou descoberta.
- [ ] Usar status: notícia, monitoramento, pré-dossiê e dossiê revisado.
- [ ] Criar revisão editorial.
- [ ] Criar feed RSS e newsletter.
- [ ] Exibir data de coleta e data da publicação original.

## 9. Blog

- [ ] Criar `/blog`.
- [ ] Categorias e tags.
- [ ] Autores e revisão editorial.
- [ ] Data de publicação e atualização.
- [ ] Tempo estimado de leitura.
- [ ] Capa e sumário.
- [ ] Referências e artigos relacionados.
- [ ] SEO individual.
- [ ] RSS.
- [ ] Sitemap.
- [ ] Rascunho, revisão, publicação e agendamento.
- [ ] Histórico de versões.

Categorias iniciais:

- Como fiscalizar.
- Entenda o Congresso.
- Economia.
- Dados públicos.
- Guias de fontes.
- Metodologia.
- Políticas públicas.

## 10. Escândalos e dossiês

- [ ] Separar notícia, monitoramento, pré-dossiê e dossiê.
- [ ] Exigir revisão editorial para publicação.
- [ ] Exigir dois níveis de revisão em casos sensíveis.
- [ ] Registrar o revisor de cada informação.
- [ ] Separar fatos confirmados de alegações.
- [ ] Mostrar defesa e contraditório.
- [ ] Mostrar status processual atualizado.
- [ ] Associar documentos oficiais.
- [ ] Criar histórico de alterações.
- [ ] Criar contestação.
- [ ] Evitar fluxos financeiros inferidos.
- [ ] Nunca inventar envolvidos, valores ou documentos.
- [ ] Criar busca por pessoa, empresa, órgão e operação.
- [ ] Exibir presunção de inocência.
- [ ] Bloquear publicação sem vínculo político documentado.

## 11. Economia

- [ ] Mostrar data, horário, unidade e período de cada indicador.
- [ ] Separar valor oficial, mercado e estimativa.
- [ ] Mostrar metodologia e limitações.
- [ ] Histórico completo.
- [ ] Comparação entre fontes.
- [ ] Sinalizar divergências.
- [ ] Indicar quando IA não está disponível.
- [ ] Diferenciar regras de análise generativa.
- [ ] Guardar versões das análises.
- [ ] Exibir modelo e custo somente no admin.
- [ ] Simulador com aviso de que não é previsão.
- [ ] Alertas de inflação, juros, dólar e emprego.

## 12. Contratos

- [ ] Filtro por órgão, empresa, município, estado e valor.
- [ ] Busca por CNPJ.
- [ ] Histórico de aditivos.
- [ ] Situação do contrato.
- [ ] Licitação relacionada.
- [ ] Contratos cancelados.
- [ ] Fornecedores recorrentes.
- [ ] Detecção de duplicidade.
- [ ] Indicadores de concentração.
- [ ] Link para PNCP.
- [ ] Exportação e histórico de atualizações.
- [ ] Não classificar “risco” sem explicação e fonte.

## 13. Radar regional

- [ ] Seleção de estado e município.
- [ ] Dados por período.
- [ ] Comparação regional.
- [ ] Orçamento e contratos locais.
- [ ] Políticos eleitos.
- [ ] Notícias locais.
- [ ] Fontes estaduais e municipais.
- [ ] Data de atualização visível.
- [ ] Estado claro para regiões sem dados.
- [ ] Corrigir botões sem destino.
- [ ] Alternativa tabular para mapas.

## 14. Administração

### Módulos

- [ ] Usuários.
- [ ] Permissões.
- [ ] Sessões ativas.
- [ ] Auditoria.
- [ ] Fontes.
- [ ] Notícias.
- [ ] Pré-dossiês.
- [ ] Dossiês.
- [ ] Políticos.
- [ ] Contratos.
- [ ] Economia.
- [ ] Jobs.
- [ ] Erros de integração.
- [ ] Cache, banco, Redis e IA.
- [ ] Backups.
- [ ] LGPD.

### Recursos

- [ ] Aprovar, rejeitar e solicitar evidência.
- [ ] Comparar versões.
- [ ] Restaurar versão.
- [ ] Comentários internos.
- [ ] Atribuição de tarefas.
- [ ] Prazo de revisão.
- [ ] Motivo obrigatório para rejeição.
- [ ] Exportação de auditoria.
- [ ] Alertas de dados antigos.
- [ ] Detecção de registros sem fonte.
- [ ] Detecção de URLs quebradas.

## 15. API e rotas

- [ ] Padronizar erros.
- [ ] Versionar em `/api/v1`.
- [ ] Gerar documentação OpenAPI.
- [ ] Validar todos os parâmetros com Zod.
- [ ] Paginação consistente.
- [ ] Limite máximo em todas as listas.
- [ ] Timeout por integração externa.
- [ ] Retry com backoff.
- [ ] Circuit breaker.
- [ ] Request ID e correlação de logs.
- [ ] Health checks de aplicação, banco, Redis, fontes e IA.
- [ ] Nunca retornar stack trace.
- [ ] Nunca retornar detalhes internos do banco.

## 16. Interface e acessibilidade

- [ ] Aumentar textos pequenos.
- [ ] Melhorar contraste.
- [ ] Foco visível.
- [ ] Labels explícitos.
- [ ] Navegação por teclado.
- [ ] Compatibilidade com leitores de tela.
- [ ] Foco preso em modais.
- [ ] Escape para fechar modais.
- [ ] Rolagem independente em modais.
- [ ] Skeletons sem deslocamento de layout.
- [ ] Erros próximos aos campos.
- [ ] Paginação em vez de carregamento infinito agressivo.
- [ ] Estado de carregamento em todos os botões.
- [ ] Remover botões sem destino.
- [ ] Testes axe.
- [ ] Testes mobile, tablet e desktop.

## 17. Qualidade, CI e operação

- [ ] Testes de integração com PostgreSQL real.
- [ ] Testes E2E com Playwright.
- [ ] Testes de acessibilidade.
- [ ] Testes de carga.
- [ ] Testes de falha de APIs externas.
- [ ] Testes de autorização por rota.
- [ ] Typecheck, testes e build no CI.
- [ ] Audit de dependências.
- [ ] Secret scan.
- [ ] Lint e cobertura mínima.
- [ ] Ambiente de staging.
- [ ] Deploy com rollback.
- [ ] Migrations versionadas.
- [ ] Seed apenas em desenvolvimento.
- [ ] Dados demo impossíveis em produção.
- [ ] Feature flags para funcionalidades experimentais.

## 18. Roadmap de execução

### Fase 1 — obrigatório

1. Remover fallback administrativo por token.
2. ~~Tornar Redis obrigatório em produção.~~ Concluído em 2026-12-12, aguardando configuração do ambiente de produção.
3. Criar auditoria administrativa.
4. Configurar backup e restauração do PostgreSQL.
5. Criar sitemap, robots, canonical e metadados por rota.
6. Padronizar o nome oficial do produto.
7. Criar página interna de notícias.
8. Corrigir estados de erro e carregamento.
9. Validar todas as rotas com Zod.
10. Criar testes E2E.

### Fase 2 — produto

1. Blog.
2. Alertas personalizados.
3. Favoritos.
4. Comparação de políticos.
5. Exportações.
6. Histórico de versões.
7. Fila editorial completa.
8. Página de fontes e metodologia.
9. Radar regional completo.
10. Acessibilidade avançada.

### Fase 3 — inteligência

1. Grafo baseado somente em evidências.
2. Detecção de divergências entre fontes.
3. Atualização automática de notícias.
4. Resumos com citações.
5. Alertas de contratos.
6. Análise econômica histórica.
7. Detecção de dados desatualizados.
8. Confiabilidade por campo.
9. Painel operacional avançado.
10. Observabilidade e métricas públicas.

## Definição de pronto

Uma funcionalidade só deve ser considerada concluída quando possuir:

- implementação no frontend e backend;
- validação de entrada;
- autorização adequada;
- estados de carregamento, vazio e erro;
- fonte e data quando envolver dados;
- testes automatizados;
- documentação;
- acessibilidade básica;
- telemetria ou log operacional;
- revisão de segurança e privacidade.
