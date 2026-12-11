# TRANSPARENCIABR: plataforma de transparência pública (revisão do texto do TCC)

> Versão revisada do documento "PANOPTICON CÍVICO: ecossistema autônomo de inteligência investigativa…". O projeto foi renomeado para **TRANSPARENCIABR** (URL oficial: **https://transparenciabr.website**). A arquitetura é diferente da descrita no texto original: o backend é Node/TypeScript (não Python/FastAPI), não há Ollama nem ChromaDB, e os agentes são regras determinísticas. Este documento descreve o código do repositório `efelixz/transparenciabr.website` (veja também a documentação consolidada completa em `docs/DOCUMENTACAO_COMPLETA_TCC.md`).

## 1. Resumo executivo

O TRANSPARENCIABR é uma plataforma de tecnologia cívica (CivicTech), desenvolvida como protótipo, que consolida dados públicos de fontes oficiais, como a Câmara dos Deputados, o Senado Federal, o TSE, o Portal da Transparência/CGU, o PNCP, o CNJ (DataJud), o SICONFI e assembleias legislativas estaduais. Ela oferece páginas de consulta sobre políticos, votações, contratos, casos de escândalos, indicadores regionais e economia, além de quatro ferramentas de análise: auditoria de remunerações acima do teto, simulador de recuperação de desvios, agentes de análise com minutas e geração de dossiês em PDF com envio por e-mail ou WhatsApp.

O sistema não faz julgamentos automáticos. Os registros são tratados como dados públicos com data de coleta e fonte. Eleito não significa em exercício, notícia não significa condenação e data de coleta não é data do fato. Os alertas de remuneração são de triagem e exigem verificação humana.

## 2. Stack tecnológico

### 2.1 Frontend
- **Linguagem:** TypeScript, com HTML e CSS (Tailwind CSS 3).
- **Framework:** React 18, empacotado com Vite 8.
- **Roteamento:** React Router 7.
- **Dados no cliente:** TanStack Query, além de chamadas `fetch` diretas nas páginas novas.
- **Componentes:** Radix UI, shadcn/ui (`components.json`), Lucide React.
- **Visualização:** Recharts e D3 para gráficos; Leaflet e React Leaflet para mapas; react-force-graph-2d para o grafo de casos de escândalos; Three.js em componentes específicos.

### 2.2 Backend
- **Ambiente:** Node.js 22.12 ou superior, com TypeScript em modo estrito (`"strict": true`). Scripts executados com `tsx` em desenvolvimento e empacotados em ESM (`dist/server/*.mjs`) para produção.
- **Servidor HTTP:** Express 5, com Helmet/CSP, `trust proxy`, redirecionamento `HTTP -> HTTPS`, proteção CSRF, `express-rate-limit` e validação com Zod.
- **Autenticação e Conta:** senhas com `scrypt` e salt individual; sessões com token aleatório em cookie `HttpOnly; Secure; SameSite=Lax`, hash SHA-256 no banco, expiração em 12 horas, `GET /api/auth/me`, recuperação real de senha por e-mail (`password_reset_tokens`) e persistência de perfil e configurações no PostgreSQL. Perfis de acesso: `user` e `admin`. As rotas de geração de dossiês, envio, análise, moderação de IA e backfill exigem `admin`.
- **Geração de PDF:** PDFKit, com duplo hash SHA-256.
- **Envio:** Nodemailer para e-mail (SMTP) e a API Cloud do WhatsApp (Meta) por chamada HTTP.
- **Ingestão de dados:** scripts manuais em `server/postgres/*` (`pnpm db:pg:*`) e **sincronização automatizada** via container `worker` (`server/worker.ts` + `server/postgres/autoSync.ts`) com carga inicial automática em banco vazio e atualização diária agendada às `09:00` e `20:00` (`America/Sao_Paulo`) com lock distribuído no PostgreSQL.

### 2.3 Dados e infraestrutura
- **URL oficial de produção:** https://transparenciabr.website
- **Banco principal:** PostgreSQL 17, acessado pelo driver `pg`. O sistema opera exclusivamente em modo PostgreSQL.
- **Cache:** Redis 7 (ativo em produção via `docker-compose.prod.yml` em rede interna privada com senha).
- **Grafo e Busca dedicada:** Neo4j e OpenSearch opcionais (`NEO4J_ENABLED=false` e `OPENSEARCH_ENABLED=false` por padrão).
- **IA:** `@google/generative-ai` (Gemini) ou OpenRouter, para a análise narrativa existente, com fallback determinístico e fila de moderação editorial no `/admin`. Os agentes da seção 4.2 não usam esses provedores.
- **Contêiner e Produção:** `Dockerfile` multi-stage não-root (`USER node` + `HEALTHCHECK`), `docker-compose.prod.yml` isolado (`web`, `worker`, `postgres`, `redis`) e implantação em Contabo Cloud VPS 6 (12 GB RAM, 6 vCPU, Ubuntu 24.04 LTS) gerenciada pelo Coolify/Traefik.
- **Testes:** Vitest e Testing Library. O comando `pnpm test` executa **45 arquivos de teste com 151 testes**, complementados por `scripts/verify-prod-bundle.mjs` (dependências, isolamento `client -> server` e varredura de segredos) e `scripts/smoke-prod-server.mjs` (9 cenários ao vivo contra o bundle de produção).
- **Integração contínua:** workflow em `.github/workflows/ci.yml`, que executa instalação congelada, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm verify:bundle`, `pnpm test:smoke:prod` e `pnpm audit --prod`.

### 2.4 Tecnologias do texto original que não fazem parte do projeto
- Python, FastAPI, NetworkX, Pandas e NumPy: **não utilizados**.
- Ollama com Llama 3 ou Mistral, executado localmente: **não utilizado**. Os agentes são regras determinísticas, sem modelo de linguagem.
- ChromaDB para indexação vetorial: **não utilizado**.
- Vis.js e React Flow: substituídos por react-force-graph-2d e D3.

## 3. Mapa de páginas e telas (frontend)

As rotas abaixo estão definidas em `client/App.tsx`.

| Rota | Função |
|---|---|
| `/` | Página inicial, com busca e entrada para as áreas principais. |
| `/explorar` | Exploração de dados. |
| `/politicos` e `/politicos/:id` | Lista de políticos e perfil individual, com dados de atuação, votos, alertas e enriquecimento. |
| `/votacoes` e `/votacoes/:id` | Lista de votações e detalhe de cada votação. |
| `/radar-regional` | Indicadores comparados por Unidade da Federação. |
| `/verificador` | Ferramenta de verificação. |
| `/economia` | Fontes econômicas oficiais e análise diária. |
| `/contratos` | Catálogo de contratos publicados no PNCP. |
| `/supersalarios` | Remunerações comparadas ao teto constitucional de referência (F03). |
| `/simulador` | Simulador de recuperação de desvios com premissas informadas (F04). |
| `/dossies` | Área administrativa: análise, geração de PDF, download e envio (F02 e F05). |
| `/escandalos` e `/escandalos/:id` | Casos com linha do tempo, documentos, evidências e grafo de envolvidos. |
| `/login`, `/criar-conta`, `/recuperar-conta` | Autenticação. |
| `/dashboard`, `/perfil`, `/configuracoes` | Área do usuário autenticado. |
| `/admin` e `/admin/backfill` | Operação, acessível somente a administradores. |
| `/termos` e `/privacidade` | Textos jurídicos. |

## 4. Funcionalidades

### 4.1 Funcionalidades já existentes
- **Busca e exploração de políticos**, com perfil detalhado, votos e alertas.
- **Votações** consultadas a partir das fontes da Câmara e do Senado.
- **Escândalos**: estrutura de casos, linha do tempo e grafo de envolvidos. Os dados de demonstração ficam desativados por padrão.
- **Radar regional**: indicadores por estado.
- **Economia**: sete séries oficiais e uma análise por dia.
- **Contratos (PNCP)**: importação por intervalo de datas, de no máximo 31 dias.
- **Registros do DataJud**: importação apenas de referências documentais já revisadas.
- **Engajamento**: reações e comentários, com sessão autenticada.
- **Operação e administração**: status de infraestrutura, métricas de cache e de IA, e enriquecimento de dossiês.
- **Pontuação de confiabilidade** (módulo de scoring).
- **Verificação de saúde**: `GET /api/health` responde 200 quando a aplicação e o PostgreSQL estão disponíveis, e 503 quando o banco está degradado.

### 4.2 Funcionalidades do texto original, implementadas nesta revisão

**F01: Motor de ingestão e cruzamento de dados (Risk Scoring).** *Parcial.* A ingestão de fontes oficiais existe e há a pontuação de confiabilidade. O módulo societário simulado foi removido. Foram criadas as tabelas de empresas, sócios e vínculos e a regra de correspondência em `server/societario/matching.ts`, com testes. A regra só sugere um vínculo quando nome e seis dígitos centrais do CPF batem com um único candidato do TSE; casos ambíguos ficam sem vínculo. **Ainda não há dados de empresas carregados:** a base de sócios da Receita Federal não pôde ser acessada a partir deste computador. O Risk Score de 0 a 100 não foi implementado.

**F02: Enxame de agentes de análise.** *Implementado com regras, sem modelo de linguagem.* Endpoint `POST /api/agentes/analise` (administrador), em `server/agents/swarm.ts`:
- **Agente Auditor:** lista os registros importados cujo total (bruta + indenizações) ultrapassa o teto, do maior excedente para o menor, com fonte de cada um.
- **Agente Jurídico:** monta uma minuta com fatos, fundamento de referência e encaminhamento. A minuta não afirma irregularidade e traz aviso de revisão obrigatória.
- **Agente Internacional:** lê `server/agents/reference-registry.json`. O arquivo está vazio, então o agente informa que não há referências verificadas. Nenhuma comparação com leis estrangeiras é feita automaticamente.
O original previa Ollama local e agentes com modelo de linguagem. Essa parte não foi implementada.

**F03: Auditoria de supersalários.** *Implementado para dados importados.* Tabela `remuneration_records`, importador `pnpm db:pg:import:remuneracao arquivo.csv --fonte=https://...` (exige URL oficial e registra o SHA-256 do arquivo) e a página `/supersalarios`. O teto de referência é R$ 46.366,19, subsídio dos ministros do STF, conforme notícias do STF e cartilha CNJ/CNMP consultadas em 2026. A constante fica em `server/supersalary/ceiling.ts` e deve ser conferida no Diário Oficial antes de qualquer conclusão. **Não há dados carregados no banco de desenvolvimento**: a página mostra que não há registros até que um arquivo oficial seja importado.

**F04: Simulador de recuperação de desvios.** *Implementado como projeção aritmética.* Endpoint `POST /api/simulador` e página `/simulador`. O usuário informa desvio anual, taxa de recuperação, custo de implantação, horizonte e crescimento. O sistema calcula três cenários (taxa × 0,5, × 1 e × 1,25, limitada a 100%) e o ano de retorno. A página diz que não é previsão. Não há benchmarks internacionais nem projeção de impacto no orçamento: o original previa isso, mas não há dados para sustentar essa análise.

**F05: Geração de dossiê em PDF e envio.** *Implementado, com envio dependente de configuração.*
- Cada dossiê é gerado em PDF (PDFKit) e guardado no banco com dois hashes: o SHA-256 do conteúdo, impresso no próprio PDF, e o SHA-256 do arquivo inteiro, que acompanha o download no cabeçalho `X-Content-SHA256`. Os dois hashes são separados para evitar que o arquivo contenha o próprio hash.
- **E-mail:** usa SMTP configurado por `SMTP_HOST`, `SMTP_FROM`, `SMTP_PORT`, `SMTP_USER` e `SMTP_PASS`. Sem essas variáveis, nada é enviado e o registro fica como "não configurado".
- **WhatsApp:** usa a API Cloud da Meta, com `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID`. Fora da janela de 24 horas, a Meta exige modelo de mensagem aprovado; o sistema não cria modelos e registra a recusa da API.
- Os destinatários são validados e gravados mascarados no registro de envio.

### 4.3 Referências legais

- **Brasil (referência principal):** Lei 12.527/2011 (Lei de Acesso à Informação). O art. 5º estabelece o dever do Estado de garantir o acesso à informação. Fonte: https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm
- **Comparação estrangeira:** Estônia, Public Information Act (texto consolidado de 16/01/2016). O § 4(1) obriga os detentores de informação a garantir o acesso às informações que possuem, nas condições previstas em lei. Fonte: https://www.wipo.int/wipolex/en/legislation/details/16467. Leitura feita em tradução em inglês; o texto oficial, em estoniano, não foi consultado nesta revisão.
- **Estados Unidos:** Freedom of Information Act, 5 U.S.C. § 552. O § 552(a)(3)(A) determina que cada agência deve disponibilizar prontamente os registros solicitados a qualquer pessoa. Fonte: https://www.justice.gov/oip/freedom-information-act-5-usc-552 (texto oficial do Departamento de Justiça, lido verbatim).
- A Coreia do Sul foi retirada do escopo: a lei não foi verificada em fonte oficial, e o foco do projeto é o Brasil.

## 5. Requisitos do protótipo

| ID | Requisito | Critério de aceite | Prioridade | Situação |
|---|---|---|---|---|
| R01 | Motor de dados e pontuação | Processar dados públicos e apresentar a pontuação de confiabilidade; grafo de vínculos a partir de dados reais. | Alta | Parcial: pontuação implementada; grafo societário não. |
| R02 | Análise assistida | Gerar análise com validação; sem provedor, usar regras e identificar a fonte da análise. | Alta | Implementado. Agentes por regras; análise narrativa com provedor de nuvem quando há chave. |
| R03 | Auditoria de supersalários | Processar remunerações públicas e sinalizar total acima do teto. | Alta | Implementado para dados importados. Depende de arquivo oficial. |
| R04 | Simulador e contraindicações | Projetar a recuperação com premissas explícitas, usando dados fiscais oficiais como base. | Média | Parcial: simulador usa a receita arrecadada até o bimestre de cada UF (SICONFI, 2024 a 2026, 27 estados). Comparação com leis estrangeiras: Estônia e Estados Unidos, verificadas em fonte oficial ou WIPO Lex. Contraindicações modeladas como premissas: resistência institucional (reduz a taxa de recuperação) e custo operacional anual. |
| R05 | Dispersão multicanal | Gerar PDF com hash e enviá-lo por e-mail ou WhatsApp. | Alta | Implementado. Envio depende de credenciais SMTP ou da API do WhatsApp. |

## 6. Resultados de testes

| Teste | Procedimento | Resultado esperado | Resultado obtido | Situação |
|---|---|---|---|---|
| T01 | Executar `pnpm test`. | Todos os testes passam. | **45 arquivos e 151 testes aprovados** (100%), mais **9/9 cenários** no `smoke-prod-server.mjs` e validação de isolamento/segredos no `verify-prod-bundle.mjs`. | Atende |
| T02 | Executar `pnpm typecheck` e `pnpm build`. | Sem erros. | Typecheck em `"strict": true` com código de saída 0; build de cliente e 4 entrypoints de servidor concluído. | Atende |
| T03 | Consultar `GET /api/health` com o PostgreSQL local ativo. | Resposta 200. | 200. | Atende |
| T04 | Consultar `GET /api/supersalarios` e `POST /api/simulador`. | 200 com dados ou com resultado de cálculo. | 200 em ambos. O supersalário retorna lista vazia porque não há dados importados. | Atende |
| T05 | Consultar `GET /api/dossies` sem sessão. | Recusa para visitantes. | 401. | Atende |
| T06 | Importar CSV oficial de remunerações e verificar alerta de teto. | Registro acima do teto sinalizado com fonte. | Coberto por testes de unidade do parser e do cálculo. Não executado contra o banco com dados reais, porque não há arquivo oficial importado. | Parcial |
| T07 | Gerar dossiê com sessão de administrador e enviá-lo. | PDF com hash e envio validado. | PDF e hashes cobertos por testes de unidade. O envio por e-mail foi testado com um servidor SMTP local: a mensagem chegou com o PDF em anexo. Não executado: envio pelo Gmail (aguarda credenciais), envio por WhatsApp e geração pela rota com sessão de administrador. | Parcial |

Os resultados de desempenho do texto original (grafo em 1,4 s, alerta em menos de 2 s, supersalário em menos de 1,8 s) não foram medidos nesta versão e não devem ser citados.

## 7. Limitações declaradas

- A atualização automática diária (09:00 e 20:00 BRT) cobre fontes federais, PNCP e indicadores econômicos; importações massivas de arquivos externos (como CSVs de remunerações e base societária da Receita Federal) continuam dependendo de carga dedicada.
- Sem importação de arquivo oficial de remunerações, a auditoria de supersalários não tem registros.
- O teto usado é um valor de referência. Verbas indenizatórias só ficam fora do teto quando a lei as exclui, e isso exige análise caso a caso.
- Os agentes não usam modelo de linguagem e não fazem comparação automática com leis estrangeiras. O registro de referências precisa de entradas revisadas por uma pessoa.
- A minuta jurídica não substitui parecer de profissional habilitado.
- O envio por WhatsApp depende de conta comercial verificada na Meta e, fora da janela de 24 horas, de modelo aprovado.
- A análise narrativa com IA envia o conteúdo ao provedor configurado (Gemini ou OpenRouter). O texto original afirmava processamento local sem envio a terceiros; essa afirmação não se aplica à versão atual.
- A plataforma não classifica registros como irregularidade. Contratos publicados e registros judiciais são apresentados com fonte, período e data de coleta.
- Os perfis de usuário são `user` e `admin`. Os perfis "Cidadão Auditor", "Jornalista Investigativo" e "Pesquisador" do texto original não existem no sistema.

## 8. Referências do repositório

- Documentação técnica: `README.md`
- Rotas do frontend: `client/App.tsx`
- Rotas do backend: `server/index.ts`, `server/routes/transparencyTools.ts`
- Teto e cálculo: `server/supersalary/ceiling.ts`
- Agentes: `server/agents/swarm.ts`
- Simulador: `server/simulator/policy-simulator.ts`
- PDF e envio: `server/dossier-export/pdf.ts`, `server/dispatch/channels.ts`
- Importador de remunerações: `server/postgres/importRemuneration.ts`
- Pipeline de IA narrativa: `server/ai/ai-summarizer.ts` e `server/ai/narrative-summary.ts`
