# Índice do Sistema de Scoring

## 📑 Índice Rápido

| Arquivo | Tipo | Linhas | Propósito |
|---------|------|--------|----------|
| [scoring-types.ts](#scoring-typests) | TypeScript | 330+ | Interfaces e enums |
| [scoring-config.ts](#scoring-configts) | TypeScript | 200+ | Configuração centralizada |
| [scoring-calculators.ts](#scoring-calculatorsts) | TypeScript | 320+ | 5 funções puras de cálculo |
| [scoring-orchestrator.ts](#scoring-orchestratorts) | TypeScript | 350+ | Orquestrador principal |
| [scoring-schema.ts](#scoring-schemats) | TypeScript | 150+ | Migrações do BD |
| [scoring-persistence.ts](#scoring-persistencets) | TypeScript | 280+ | Save/get/list scores |
| [scoring-routes.ts](#scoring-routests) | TypeScript | 320+ | 6 endpoints da API |
| [scoring.spec.ts](#scoring-spects) | TypeScript | 350+ | Testes (5 cenários) |
| [examples.ts](#examplests) | TypeScript | 400+ | 9 exemplos práticos |
| [index.ts](#indexts) | TypeScript | 80+ | Barrel export |
| [ScoringCard.tsx](#scoringcardtsx) | React | 450+ | Componente UI |
| [README.md](#readmemd) | Markdown | 300+ | Documentação completa |
| [INTEGRATION_GUIDE.md](#integration-guidemd) | Markdown | 250+ | Como integrar |
| [INTEGRATION_CHECKLIST.md](#integration-checklistmd) | Markdown | 150+ | Passo a passo |
| [QUICKSTART.md](#quickstartmd) | Markdown | 200+ | Setup 5 minutos |
| [ARCHITECTURE.md](#architecturemd) | Markdown | 250+ | Diagramas e fluxos |
| [INDEX.md](#indexmd) | Markdown | Este arquivo | Índice de arquivos |

---

## 📋 Documentação Detalhada

### scoring-types.ts

**Propósito:** Definição de todos os tipos TypeScript usados no sistema.

**Contém:**
- `FieldStatus` enum (11 valores: available, official_confirmed, etc)
- `SourceType` enum (11 tipos de fonte)
- `ScoreBand` enum (baixa, media, alta)
- `ConfidenceBand` enum (baixa, media, alta)
- `ProfileField` interface
- `FieldSource` interface
- `ProfileScoreInput` interface
- `ProfileScoreResult` interface
- `CoverageScoreBreakdown` interface
- `SourceQualityBreakdown` interface
- `EvidenceBreakdown` interface
- `IntegrityRiskBreakdown` interface
- `ScoreCalculationAudit` interface

**Importar de:**
```typescript
import { ProfileScoreInput, ProfileScoreResult } from './scoring-types';
```

---

### scoring-config.ts

**Propósito:** Configuração centralizada de todos os pesos, thresholds e regras.

**Contém:**
- `FIELD_WEIGHTS` object (27 campos com pesos)
- `CRITICAL_FIELDS` array (8 campos obrigatórios)
- `INTEGRITY_FIELDS` array (11 campos de risco)
- `INTEGRITY_FIELD_WEIGHTS` object (pesos de risco)
- `INTEGRITY_SUBSCORES` object (5 níveis de risco)
- `DEFAULT_SCORE_CONFIG` object
  - `weights`: componentes do score
  - `caps`: limites máximos por cobertura
  - `penalties`: cálculo de penalidades
  - `bonus`: cálculo de bônus
- `SCORE_DISCLAIMER` string

**Para customizar:**
```typescript
import { DEFAULT_SCORE_CONFIG } from './scoring-config';
// Alterar pesos, caps, etc.
```

---

### scoring-calculators.ts

**Propósito:** 5 funções puras para calcular cada componente do score.

**Contém:**
- `calculateCoverageScore(fields)` → CoverageScoreBreakdown
  - Calcula % de campos preenchidos com pesos
  - Retorna raw_coverage, weighted_coverage

- `calculateSourceQualityScore(fields)` → SourceQualityBreakdown
  - Analisa qualidade das fontes
  - Penaliza se > 40% fontes fracas (-10) ou > 70% (-18)
  - Retorna score 0-100

- `calculateEvidenceScore(fields)` → EvidenceBreakdown
  - Conta confirmações cruzadas
  - Conta confirmações oficiais
  - Retorna score 0-100

- `calculateIntegrityRiskScore(fields)` → IntegrityRiskBreakdown
  - Avalia campos de risco (investigações, processos, etc)
  - Retorna score 0-100

- `calculateScoreConfidence(coverage, quality, evidence, integrity)` → number
  - Meta-score da confiabilidade do cálculo
  - Fórmula: coverage×0.45 + quality×0.30 + evidence×0.25

**Usar:**
```typescript
import { calculateCoverageScore } from './scoring-calculators';
const breakdown = calculateCoverageScore(fields);
```

---

### scoring-orchestrator.ts

**Propósito:** Coordena os 5 calculadores e aplica regras finais.

**Contém:**
- `calculateProfileScore(input)` → ProfileScoreResult
  - 10-step orchestration
  - Aplica caps, penalidades, bônus
  - Retorna score final + metadata

- `calculateProfileScoreWithAudit(input)` → {score_result, breakdowns, audit}
  - Mesmo que acima mas com auditoria completa
  - Registra cada passo intermediário
  - Retorna ScoreCalculationAudit

- `validateProfileScoreInput(input)` → {valid, errors}
  - Valida estrutura do input
  - Verifica campos obrigatórios

- `buildScoreSummaryForDisplay(result)` → string
  - Descrição legível do score para UI

**Usar:**
```typescript
import { calculateProfileScoreWithAudit } from './scoring-orchestrator';
const { score_result, audit } = calculateProfileScoreWithAudit(input);
```

---

### scoring-schema.ts

**Propósito:** Migrações do banco de dados.

**Contém:**
- `SCORING_SCHEMA_ADDITIONS` string (SQL migrations)
  - Adiciona 13 colunas à tabela `politicians`
  - Cria tabela `politician_score_history`
  - Cria tabela `score_calculation_audit`
  - Adiciona índices

- `applyScoringSchemaMigrations(db)` → void
  - Executa migrations no BD
  - Safe (idempotent)

**Usar no server init:**
```typescript
import { applyScoringSchemaMigrations } from './scoring/scoring-schema';
const db = new Database(DB_PATH);
applyScoringSchemaMigrations(db);
```

---

### scoring-persistence.ts

**Propósito:** Salva e recupera scores do banco.

**Contém:**
- `saveProfileScore(db, slug, result, audit)` → {success, error?}
- `getProfileScore(db, slug)` → ProfileScoreResult | null
- `getProfileScoreHistory(db, slug, limit?)` → Array
- `getScoreAudit(db, slug)` → ScoreCalculationAudit | null
- `listPoliticiansWithoutScore(db, limit?)` → Array
- `getScoringStatistics(db)` → {total, with_score, average, distribution}
- `cleanupOldScores(db, daysToKeep?)` → {deleted}

**Usar:**
```typescript
import { saveProfileScore, getProfileScore } from './scoring-persistence';
saveProfileScore(db, "fulano-silva", scoreResult, audit);
const score = getProfileScore(db, "fulano-silva");
```

---

### scoring-routes.ts

**Propósito:** Endpoints HTTP para expor a API.

**Contém Handlers:**
- `getScoreRoute` → GET /api/politicos/:slug/score
- `recalculateScoreRoute` → POST /api/politicos/:slug/score/recalculate
- `getScoreHistoryRoute` → GET /api/politicos/:slug/score/history
- `getScoreAuditRoute` → GET /api/politicos/:slug/score/audit
- `getScoringStatsRoute` → GET /api/scoring/statistics
- `batchRecalculateRoute` → POST /api/scoring/batch-recalculate
- `registerScoringRoutes(app)` → Helper para registrar todas

**Usar:**
```typescript
import { registerScoringRoutes } from './scoring-routes';
registerScoringRoutes(app);
```

---

### scoring.spec.ts

**Propósito:** Testes unitários da lógica de scoring.

**Cenários Testados:**
1. **Complete Profile** - Score esperado 75-90, banda alta
2. **Partial Profile** - Score esperado 50-70, banda media
3. **Low Coverage** - Score máximo 59, banda baixa
4. **Missing Critical Fields** - Score < 60, penalidades aplicadas
5. **Official Confirmations** - Bônus de +6 a +20 aplicado
6. **Determinism** - Mesmo input sempre gera mesmo output
7. **Coverage Calculation** - Fórmula de cobertura correta
8. **Source Quality** - Penalidades por fontes fracas
9. **Evidence** - Recompensa confirmações
10. **Confidence** - Cálculo de confiança correto

**Rodar:**
```bash
npm test -- server/scoring/scoring.spec.ts
```

---

### examples.ts

**Propósito:** 9 exemplos práticos de como usar a API.

**Exemplos:**
1. `setupScoringDatabase()` - Setup inicial
2. `calculateSingleProfileScore()` - Calcular 1 político
3. `calculateBatchScores()` - Calcular lote
4. `displayProfileScore()` - Exibir score formatado
5. `displayScoreHistory()` - Exibir histórico
6. `displayScoreAudit()` - Exibir auditoria
7. `displayScoringStatistics()` - Exibir estatísticas
8. `findPoliticiansWithoutScore()` - Listar sem score
9. `runFullDemo()` - Demo completo

**Usar:**
```typescript
import { calculateSingleProfileScore } from './scoring/examples';
calculateSingleProfileScore(db, "fulano-silva");
```

---

### index.ts

**Propósito:** Barrel export para facilitar imports.

**Facilita:**
```typescript
// Em vez de:
import { calculateProfileScore } from "./scoring/scoring-orchestrator";

// Você pode fazer:
import { calculateProfileScore } from "./scoring";
```

---

### ScoringCard.tsx

**Propósito:** Componente React para exibir score.

**Props:**
- `slug: string` (required) - Slug do político
- `onRefresh?: ()=>void` (optional) - Callback ao recalcular

**Renderiza:**
- Card com score final em grande
- Badge de banda (baixa/media/alta)
- Componentes do score (coverage, quality, evidence, integrity)
- Badge de "preliminar" se confiança baixa
- Botão de recalcular
- Botão de ver auditoria
- Disclaimer obrigatório

**Usar:**
```typescript
import { ScoringCard } from "@/components/ScoringCard";

<ScoringCard slug="fulano-silva" onRefresh={() => reloadPage()} />
```

---

### README.md

**Propósito:** Documentação completa do sistema.

**Contém:**
- Visão geral
- Características principais
- Estrutura de arquivos
- Fórmulas de cálculo (todas 5)
- Bandas de score
- Campos críticos (8)
- Campos de risco (11)
- Uso da API (5 endpoints)
- Uso do React Component
- Exemplos de score completo
- Exemplos de auditoria
- Testes (5 cenários)
- Integração com BD
- Design patterns
- Garantias legais
- Performance
- Troubleshooting
- Versioning

**Ler quando:** Precisar entender profundamente o sistema

---

### INTEGRATION_GUIDE.md

**Propósito:** Como integrar em diferentes parts do projeto.

**Seções:**
1. Setup do BD (migrations)
2. Registrar rotas API
3. Integrar com endpoint de político
4. Integrar com enriquecedor
5. Usar no frontend
6. Customizar aparência
7. Fluxo de atualização automática
8. Configuração de pesos
9. Monitoramento
10. Troubleshooting

**Ler quando:** Integrando no seu projeto

---

### INTEGRATION_CHECKLIST.md

**Propósito:** Checklist passo-a-passo de integração.

**8 Fases:**
1. Setup do BD
2. Rotas API
3. Enriquecedor
4. Frontend
5. Testes
6. Batch recalculate
7. Validação final
8. Documentação

**Usar quando:** Seguir um processo estruturado

---

### QUICKSTART.md

**Propósito:** Setup em 5 minutos.

**Contém:**
- O que foi entregue (11 arquivos)
- 5 passos para começar
- 5 fórmulas principais
- Caps e bandas
- Endpoints da API
- Estrutura de score
- Customização básica
- Testes
- Troubleshooting

**Ler quando:** Quiser começar rápido

---

### ARCHITECTURE.md

**Propósito:** Diagramas e fluxos da arquitetura.

**Contém:**
- Visão geral em ASCII
- Fluxo de dados
- Estrutura de diretórios
- Fluxo de integração
- Dependências entre módulos
- Fórmula visual
- Estados possíveis
- Exemplo de score completo

**Ler quando:** Quiser  visualizar a arquitetura

---

### INDEX.md (Este arquivo)

**Propósito:** Índice detalhado de todos os arquivos.

**Organizado por:**
- Tipo (TypeScript, React, Markdown)
- Propósito
- Conteúdo
- Como usar

---

## 🎯 Guia de Leitura por Caso de Uso

### "Quero começar AGORA!"
→ Ler: **QUICKSTART.md** (5 min)

### "Quero entender tudo"
→ Ler em ordem: README.md → ARCHITECTURE.md → INTEGRATION_GUIDE.md

### "Preciso integrar"
→ Ler: **INTEGRATION_CHECKLIST.md** + INTEGRATION_GUIDE.md

### "Encontrei um bug"
→ Olhar: scoring.spec.ts (entender comportamento esperado)
→ Então: ARCHITECTURE.md (ver fluxo)

### "Quero customizar os pesos"
→ Editar: **scoring-config.ts**
→ Referência: README.md (seção Fórmulas)

### "Quero usar a API diretamente"
→ Ler: **INTEGRATION_GUIDE.md** (seção Endpoints)
→ Referência: examples.ts

### "Quero usar o React Component"
→ Import: `ScoringCard` from "@/components/ScoringCard"
→ Props: slug (required), onRefresh (optional)

---

## 📊 Resumo Estatístico

| Métrica | Valor |
|---------|-------|
| Total de arquivos criados | 17 |
| Linhas de código TypeScript | ~2700 |
| Linhas de documentação | ~1200 |
| Testes unitários | 12+ |
| Exemplos práticos | 9 |
| Endpoints da API | 6 |
| Interfaces definidas | 15+ |
| Enums definidos | 4 |

---

## 🚀 Checklist de Leitura Recomendada

- [ ] QUICKSTART.md (5 min)
- [ ] ARCHITECTURE.md (10 min)
- [ ] README.md (15 min)
- [ ] INTEGRATION_CHECKLIST.md (5 min)
- [ ] examples.ts (5 min)

**Total:** ~40 minutos para entender tudo

---

## 📞 Como Usar Este Índice

1. **Procure o arquivo** na tabela no topo
2. **Clique no link** para ir para a seção detalhada
3. **Leia a descrição** do que o arquivo faz
4. **Veja os exemplos** de como usar
5. **Consulte quando** e onde ler cada arquivo

---

**Status:** Índice completo ✅
**Última Atualização:** Hoje
**Versão Sistema:** v1.0.0
