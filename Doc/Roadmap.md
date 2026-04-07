# Roadmap TRANSPARÊNCIABR — Plano de Desenvolvimento

O propósito principal da arquitetura deste projeto é consolidar dados de parlamentares, votações, contratos e indicadores públicos em uma base PostgreSQL própria com cache em Redis, permitindo uma navegação super rápida, segura estruturalmente e altamente amigável ao usuário.

---

## ✅ O Que Já Foi Concluído (Histórico e Atual)

| Item Finalizado | Status |
|---|---|
| Navbar redesenhada (logo + Shield, links com active state, busca inline) | ✅ Concluído |
| Filtros inline em Políticos, Votações, Explorar | ✅ Concluído |
| Cadastro: Form de estado (UF) em cascata para Cidades (IBGE) | ✅ Concluído |
| Components da UI (Select, Inputs) convertidos para dark mode com `bg-card` | ✅ Concluído |
| RadarRegional: Listagem de 27 estados e grade 2x2 com espaçamentos otimizados | ✅ Concluído |
| Sistema Universal de Engajamento (Like / Dislike e Comentários nas rotas) | ✅ Concluído |
| **Integrações de Políticos:** Ingestão da API da Câmara e Senado | ✅ Concluído |
| **Backend Dossiê TSE:** Importação de Doações e Patrimônio (2022/2024 via ZIP) | ✅ Concluído |
| **Correção de Fotos Estaduais:** Engine de busca limitando `site:dominios_oficiais` | ✅ Concluído |
| **Apoio ao Usuário:** Botão de Reportar/Sugerir nativo no Dossiê do parlamentar | ✅ Concluído |
| **Framework de Scraper Regional:** Orchestrador \`importStateAssemblyData.ts\` base | ✅ Concluído |

---

## 🔵 Fase 1 — Backend & Integração de Dados
> *Fase focada em trazer dados reais dos órgãos oficiais para alimentar os robôs de atualização.*

- [x] **Câmara dos Deputados** — API integrada via script Postgres (`dadosabertos.camara.leg.br`).
- [x] **Senado Federal** — API integrada via script Postgres (`legis.senado.leg.br`).
- [x] **TSE** — Base de Candidatos, Patrimônio Declarado e Receitas (2022/2024).
- [x] **Portal da Transparência (CGU)** — Gastos, contratos, servidores punidos (CEIS/CNEP).
- [x] **PNCP** — Contratos e licitações públicas oficiais (Robô Sincronizado).
- [x] **CNJ DataJud** — Processos judiciais envolvendo os pesquisados (Robô Sincronizado).
- [x] **SICONFI** — Dados econômicos estaduais (Tesouro Nacional) integrados ao Radar.
- [x] **News API / RSS** — G1, Folha, Estadão (Buscador semântico de notícias implementado mas precisa agendar crons).
- [x] **Jobs Automáticos:** Dashboard de Admin monitorando execução em background via PostgreSQL.

## 🟡 Fase 2 — Sistema de Engajamento (CONCLUÍDO)
- [x] Tabela `reactions` e `comments` funcional.
- [x] Renderização atrelada à Autenticação (apenas logados votam).
- [x] Prevenção de duplicação: 1 voto por pessoa em `targetType/targetId`.

## 🟠 Fase 3 — Dossiê Completo do Político
- **3.1 Dados Básicos & Políticos**
  - [x] Nome, nascimento, estado, ID TSE.
  - [x] Mandatos e histórico de cargos.
  - [x] Presença em Plenário e Votação (`politicianVotesAdapter`).
- **3.2 Operações Financeiras**
  - [x] Patrimônio declarado e agrupado por ano.
  - [x] Doações e financiamentos recebidos.
  - [x] Histórico de cargos corporativos ("Empresas ligadas").
  - [x] Licitações assinadas na região de atuação (Integração PNCP).
- **3.3 Risco e Integridade** (CONCLUÍDO)
  - [x] Varredura do DataJud (Processos ativos).
  - [x] Consulta do CPF no Portal da Transparência (CEIS/CNEP integrada).
- **3.4 IA no Dossiê**
  - [x] Score de confiabilidade (cálculo unificado multi-fator).
  - [ ] Refinamento do "Resumo Automático" via Gemini/OpenAI (Foco Atual).

## 🔴 Fase 4 — Escândalos e CPIs (BACKEND CONCLUÍDO)
- [x] API de Escândalos ligada à base real.
- [ ] Tela de **Estrutura de Casos** (UI avançada com Linha do tempo).
- [ ] **Grafos de Conexão:** Visualização interativa de rede política/empresarial.

## 🗺️ Fase 5 — Radar Regional Interativo (CONCLUÍDO)
- [x] Mapa `Leaflet` integrado com navegação UF.
- [x] Indicadores macro reais (Saúde, Educação, Segurança) vindos do SICONFI/Tesouro via robô.

---

### 🚀 Próximo Passo Orientado (O que vamos fazer agora):
Com a infraestrutura de dados finalizada (2303 políticos monitorados), o foco agora é a **Fase 3.4**: Implementar o motor de **IA de Enriquecimento Semântico**. Vamos transformar os dados brutos de processos e contratos em um **Resumo Narrativo em Linguagem Natural** para o cidadão.