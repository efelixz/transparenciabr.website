# Arquitetura do Sistema de Scoring

## Visão Geral

```
┌─────────────────────────────────────────────────────────────────────┐
│                    SISTEMA DE SCORING GLOBAL                        │
├─────────────────────────────────────────────────────────────────────┤
│                                                                       │
│  INPUT: Dados de um Político                                         │
│         └─> full_name, patrimonio, processos, etc.                  │
│                                                                       │
│  CAMADA 1: VALIDAÇÃO                                                │
│         └─> validateProfileScoreInput()                             │
│                                                                       │
│  CAMADA 2: CALCULADORES (Funções Puras)                            │
│         ├─> calculateCoverageScore()         [Cobertura: 30%]       │
│         ├─> calculateSourceQualityScore()    [Qualidade: 25%]       │
│         ├─> calculateEvidenceScore()         [Evidência: 20%]       │
│         ├─> calculateIntegrityRiskScore()    [Risco: 25%]          │
│         └─> calculateScoreConfidence()       [Meta-score]           │
│                                                                       │
│  CAMADA 3: ORQUESTRADOR                                             │
│         └─> calculateProfileScore()                                 │
│             ├─> Aplica caps por cobertura                           │
│             ├─> Calcula penalidades                                 │
│             ├─> Aplica bônus oficiais                               │
│             ├─> Determina bandas                                    │
│             └─> Gera auditoria completa                             │
│                                                                       │
│  CAMADA 4: PERSISTÊNCIA                                             │
│         └─> saveProfileScore()                                      │
│             ├─> Atualiza politicians table                          │
│             ├─> Insere em politician_score_history                  │
│             └─> Registra em score_calculation_audit                 │
│                                                                       │
│  CAMADA 5: EXPOSIÇÃO (API/Frontend)                                │
│         ├─> GET /api/politicos/:slug/score                          │
│         ├─> POST /api/politicos/:slug/score/recalculate             │
│         ├─> GET /api/politicos/:slug/score/history                  │
│         ├─> GET /api/politicos/:slug/score/audit                    │
│         ├─> GET /api/scoring/statistics                             │
│         ├─> POST /api/scoring/batch-recalculate                     │
│         └─> React Component: <ScoringCard />                        │
│                                                                       │
│  OUTPUT: Score de 0-100 com breakdown completo                      │
│          └─> score_final, score_band, score_confidence              │
│             coverage_score, source_quality_score, etc.              │
│                                                                       │
└─────────────────────────────────────────────────────────────────────┘
```

## Fluxo de Dados

```
┌─────────────────┐
│ Dados Político  │
│ (DB: Table)     │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────┐
│ validateProfileScoreInput()      │
│ Valida estrutura e campos       │
└────────┬────────────────────────┘
         │ Input válido
         ▼
┌─────────────────────────────────────────────────────┐
│ CALCULADORES (Pipeline)                             │
│ ┌──────────────────────────────────────────────┐   │
│ │ 1. calculateCoverageScore()                  │   │
│ │    Input: fields {}                          │   │
│ │    Output: CoverageScoreBreakdown            │   │
│ │    └─> raw_coverage, weighted_coverage       │   │
│ └──────────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────────┐   │
│ │ 2. calculateSourceQualityScore()             │   │
│ │    Input: fields com source_type, quality    │   │
│ │    Output: SourceQualityBreakdown            │   │
│ │    └─> score, weak_source_ratio              │   │
│ └──────────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────────┐   │
│ │ 3. calculateEvidenceScore()                  │   │
│ │    Input: fields                             │   │
│ │    Output: EvidenceBreakdown                 │   │
│ │    └─> confirmations, cross_confirmed       │   │
│ └──────────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────────┐   │
│ │ 4. calculateIntegrityRiskScore()             │   │
│ │    Input: fields com risk indicators         │   │
│ │    Output: IntegrityRiskBreakdown            │   │
│ │    └─> score, alert_count, alert_density    │   │
│ └──────────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────────┐   │
│ │ 5. calculateScoreConfidence()                │   │
│ │    Input: coverage, quality, evidence, risk  │   │
│ │    Output: number (0-100)                    │   │
│ │    └─> Confidence score                      │   │
│ └──────────────────────────────────────────────┘   │
└────────┬────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│ calculateProfileScore()                 │
│                                         │
│ 10-step orchestration:                 │
│ 1. Combina 4 componentes (Raw Score)   │
│ 2. Aplica cap por cobertura            │
│ 3. Conta campos críticos faltando      │
│ 4. Calcula penalidades                 │
│ 5. Calcula bônus oficiais              │
│ 6. Aplica ajustes                      │
│ 7. Clamp 0-100                         │
│ 8. Calcula confiança final             │
│ 9. Determina bandas (baixa/media/alta) │
│ 10. Retorna ProfileScoreResult          │
└────────┬────────────────────────────────┘
         │
         ▼
┌────────────────────────────────────────────┐
│ calculateProfileScoreWithAudit()           │
│                                            │
│ Gera ScoreCalculationAudit com:           │
│ - Breakdowns de cada componente           │
│ - Campos analisados                       │
│ - Fontes usadas                           │
│ - Passos intermediários                   │
│ - Timestamp e versão                      │
└────────┬─────────────────────────────────┘
         │
         ▼
┌────────────────────────────────────────────┐
│ saveProfileScore()                         │
│                                            │
│ Salva em 3 tabelas:                       │
│ 1. politicians (score_final, bandas, etc) │
│ 2. politician_score_history (histórico)   │
│ 3. score_calculation_audit (auditoria)    │
└────────┬─────────────────────────────────┘
         │
         ▼
┌────────────────────────────────────────────┐
│ API + Frontend                             │
│                                            │
│ GET  /api/politicos/:slug/score            │
│ POST /api/politicos/:slug/score/recalculate│
│ GET  /api/politicos/:slug/score/history    │
│ GET  /api/politicos/:slug/score/audit      │
│ GET  /api/scoring/statistics               │
│ POST /api/scoring/batch-recalculate        │
│                                            │
│ <ScoringCard slug={slug} />               │
└─────────────────────────────────────────────┘
```

## Estrutura de Directórios

```
server/
├── scoring/
│   ├── index.ts                 (Barrel export)
│   │
│   ├── Tipos & Config
│   ├─ scoring-types.ts          (15+ interfaces)
│   ├─ scoring-config.ts         (Pesos, thresholds)
│   │
│   ├── Lógica Pura
│   ├─ scoring-calculators.ts    (5 calculadores)
│   ├─ scoring-orchestrator.ts   (Orquestrador)
│   │
│   ├── BD & Persistência
│   ├─ scoring-schema.ts         (Migrações)
│   ├─ scoring-persistence.ts    (Save/get/list)
│   │
│   ├── API
│   ├─ scoring-routes.ts         (6 endpoints)
│   │
│   ├── Testes & Exemplos
│   ├─ scoring.spec.ts           (5 cenários)
│   ├─ examples.ts               (9 exemplos)
│   │
│   └── Documentação
│       ├─ README.md              (Completo)
│       ├─ INTEGRATION_GUIDE.md   (Como integrar)
│       ├─ INTEGRATION_CHECKLIST.md (Passo a passo)
│       └─ QUICKSTART.md          (5 min setup)
│
client/
├── components/
│   └── ScoringCard.tsx          (React Component)
```

## Fluxo de Integração

```
┌──────────────────────────────────────────────────────────┐
│ 1. SETUP DO BANCO                                        │
│                                                           │
│ server/index.ts:                                         │
│ import { applyScoringSchemaMigrations } from "..."      │
│                                                           │
│ const db = new Database(DB_PATH);                        │
│ applyScoringSchemaMigrations(db);                        │
└──────────────────────────────────────────────────────────┘
          ▼
┌──────────────────────────────────────────────────────────┐
│ 2. REGISTRAR ROTAS                                       │
│                                                           │
│ server/index.ts:                                         │
│ import { registerScoringRoutes } from "..."             │
│                                                           │
│ app.use((req, res, next) => {                           │
│   req.db = db;  // Middleware                           │
│   next();                                                │
│ });                                                      │
│                                                           │
│ registerScoringRoutes(app);                              │
└──────────────────────────────────────────────────────────┘
          ▼
┌──────────────────────────────────────────────────────────┐
│ 3. INTEGRAR COM ENRIQUECEDOR                            │
│                                                           │
│ server/dossier/dossier-enricher.ts:                      │
│ import { calculateProfileScoreWithAudit } from "..."    │
│ import { saveProfileScore } from "..."                  │
│                                                           │
│ // Após enriquecimento:                                  │
│ const scoreResult = calculateProfileScoreWithAudit(...) │
│ saveProfileScore(db, slug, result, audit)              │
└──────────────────────────────────────────────────────────┘
          ▼
┌──────────────────────────────────────────────────────────┐
│ 4. USAR NO FRONTEND                                      │
│                                                           │
│ client/pages/PoliticoProfile.tsx:                        │
│ import { ScoringCard } from "@/components/ScoringCard"  │
│                                                           │
│ <ScoringCard slug={slug!} />                            │
└──────────────────────────────────────────────────────────┘
```

## Dependências Entre Módulos

```
┌─────────────────────────────────────────────┐
│ scoring-types.ts                            │
│ (Types & Enums - Base de Tudo)             │
└──────────────┬──────────────────────────────┘
               │
    ┌──────────┴──────────┐
    │                     │
    ▼                     ▼
┌──────────────┐  ┌──────────────────────┐
│ scoring-     │  │ scoring-config.ts    │
│ config.ts    │  │ (Usa FIELD_WEIGHTS,  │
└──────────────┘  │  CRITICAL_FIELDS)    │
    │             └──────────────────────┘
    │                     │
    └──────────┬──────────┘
               │
               ▼
┌──────────────────────────────────────────────┐
│ scoring-calculators.ts                      │
│ (5 calculadores usando config)              │
└──────────────┬───────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────┐
│ scoring-orchestrator.ts                     │
│ (Coordena calculadores)                    │
└──────────────┬───────────────────────────────┘
               │
    ┌──────────┴──────────┐
    │                     │
    ▼                     ▼
┌──────────────┐  ┌──────────────────────┐
│ scoring-     │  │ scoring-routes.ts    │
│ persistence  │  │ (Expõe via HTTP)    │
│ .ts          │  └──────────────────────┘
└──────────────┘

React:
ScoringCard.tsx
└─> Chama scoring-routes.ts via fetch()
```

## Fórmula Visual

```
Score = (C₁ × 0.30) + (C₂ × 0.25) + (C₃ × 0.20) + (C₄ × 0.25)

Onde:
  C₁ = Coverage Score          [0-100]
  C₂ = Source Quality Score    [0-100]
  C₃ = Evidence Score          [0-100]
  C₄ = Integrity Risk Score    [0-100]

Raw Score = Combinação acima [0-100]

Com Penalidades:
  P = (N_críticos × 3) + min(20, N_parciais × 0.8)
  
Com Bônus:
  B = min(20, bonus_oficial + bonus_confirmações)

Ajustado = max(0, min(100, Raw - P + B))

Com Caps:
  Se Coverage < 25%  → max(Ajustado, 59)
  Se Coverage < 60%  → max(Ajustado, 69)
  Se Coverage ≥ 60%  → Ajustado (sem cap)

Final Score = Clamp(0, 100)

Confiança = (Coverage × 0.45) + (Quality × 0.30) + (Evidence × 0.25)
```

## Estados Possíveis

```
┌─────────────────────────────────────────────────────────┐
│ SCORE FINAL                                             │
├─────────────────────────────────────────────────────────┤
│ 0-40     │ BANDA BAIXA     │ 🔴 Dados insuficientes     │
│ 41-69    │ BANDA MÉDIA     │ 🟡 Parcialmente confirmado │
│ 70-100   │ BANDA ALTA      │ 🟢 Bem documentado         │
├─────────────────────────────────────────────────────────┤
│ CONFIANÇA                                               │
├─────────────────────────────────────────────────────────┤
│ < 40%    │ CONFIANÇA BAIXA │ ⚠️ Não confiar muito       │
│ 40-70%   │ CONFIANÇA MÉDIA │ ⏳ Parcialmente confiável  │
│ ≥ 70%    │ CONFIANÇA ALTA  │ ✓ Muito confiável        │
└─────────────────────────────────────────────────────────┘
```

## Exemplo de Score Completo

```json
{
  "score_final": 78,                          // 0-100
  "score_final_bruto": 74,                    // Sem caps
  "coverage_score": 85,                       // Campos preenchidos
  "source_quality_score": 80,                 // Credibilidade
  "evidence_score": 75,                       // Confirmações
  "integrity_risk_score": 65,                 // Anomalias
  "score_confidence": 82.5,                   // Meta-score
  "score_band": "alta",                       // Category
  "confidence_band": "alta",                  // Confiança category
  "score_label": "bem_confirmada",            // Descrição
  "critical_missing_count": 1,                // Campos críticos faltando
  "partial_count": 2,                         // Campos parciais
  "calculation_version": "v1.0.0",            // Versão
  "calculated_at": "2024-01-15T10:30:00Z",   // Quando foi calculado
  "cap": {
    "cap_applied": false,
    "cap_reason": null,
    "cap_value": 100
  },
  "penalties_and_bonus": {
    "critical_missing_penalty": 3,            // -3 pontos
    "partial_penalty": 1.6,                   // -1.6 pontos
    "official_bonus": 6,                      // +6 pontos
    "total_adjustments": 1.4                  // Net
  },
  "fields_total": 27,
  "fields_with_data": 23
}
```

---

**Status:** Arquitetura finalizada e documentada ✅
