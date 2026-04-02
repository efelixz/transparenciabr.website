# Sistema de Scoring - Guia de Integração

## Visão Geral

O sistema de Scoring foi implementado de forma modular em `/server/scoring/` e fornece:

1. **Tipos de Dados** (`scoring-types.ts`) - Definições de interfaces e enums
2. **Configuração** (`scoring-config.ts`) - Pesos, campos críticos, thresholds
3. **Calculadores** (`scoring-calculators.ts`) - Funções puras para cálculo dos 5 componentes
4. **Orquestrador** (`scoring-orchestrator.ts`) - Função principal que coordena tudo
5. **Persistência** (`scoring-persistence.ts`) - Salva/recupera scores do BD
6. **Rotas API** (`scoring-routes.ts`) - Endpoints HTTP para exposição
7. **Componente React** (`ScoringCard.tsx`) - UI para exibição

## Integração no Servidor

### 1. Aplicar Migrações do BD

No arquivo `server/index.ts`, logo após inicializar o banco:

```typescript
import Database from "better-sqlite3";
import { applyScoringSchemaMigrations } from "./scoring/scoring-schema";

const db = new Database(DB_PATH);

// Aplica migrações do schema
try {
  applyScoringSchemaMigrations(db);
  console.log("✅ Schema de scoring aplicado com sucesso");
} catch (error) {
  console.error("⚠️ Erro ao aplicar schema de scoring:", error);
}
```

### 2. Registrar Rotas de Score

No arquivo `server/index.ts`, função `createServer()`:

```typescript
import { registerScoringRoutes } from "./scoring/scoring-routes";

// ... resto do código ...

const app = express();

// Middleware para disponibilizar db no request
app.use((req, res, next) => {
  req.db = db;
  next();
});

// Registrar rotas de scoring
registerScoringRoutes(app);

// ... outras rotas ...
```

### 3. Associar Scores ao Endpoint de Político

No arquivo `server/routes/politicians.ts`, ao recuperar um político:

```typescript
import { getProfileScore, getScoreAudit } from "../scoring/scoring-persistence";

export const getPoliticianRoute: RequestHandler = (req, res) => {
  const { slug } = req.params;
  const db = req.db;

  // Recupera dados do político
  const getPoliticianStmt = db.prepare("SELECT * FROM politicians WHERE slug = ?");
  const politician = getPoliticianStmt.get(slug);

  if (!politician) {
    res.status(404).json({ error: "Político não encontrado" });
    return;
  }

  // Recupera score (se existir)
  const score = getProfileScore(db, slug);
  const audit = score ? getScoreAudit(db, slug) : null;

  res.json({
    success: true,
    data: {
      politician: {
        ...politician,
        score: score || {
          score_final: 0,
          score_band: "baixa",
          score_label: "nao_calculado",
        },
      },
      audit: audit || null,
    },
  });
};
```

## Integração no Enriquecedor de Dados

No arquivo `server/dossier/dossier-enricher.ts`, após enriquecer um político:

```typescript
import { calculateProfileScoreWithAudit } from "../scoring/scoring-orchestrator";
import { saveProfileScore } from "../scoring/scoring-persistence";

export async function enrichPoliticianProfile(
  db: Database,
  slug: string
): Promise<void> {
  // ... código de enriquecimento existente ...

  // Após enriquecimento, recalcula score
  const getPoliticianStmt = db.prepare("SELECT * FROM politicians WHERE slug = ?");
  const politician = getPoliticianStmt.get(slug) as any;

  if (politician) {
    try {
      const input: any = {
        politician_slug: slug,
        politico_name: politician.display_name || "",
        fields: {
          full_name: { present: !!politician.full_name },
          patrimonio_tse: { present: !!politician.patrimonio_tse },
          processos: { present: !!politician.processos },
          investigacoes: { present: !!politician.investigacoes },
          empresas: { present: !!politician.empresas },
          doacoes: { present: !!politician.doacoes },
          desempenho: { present: !!politician.desempenho },
          contratos: { present: !!politician.contratos },
          verba: { present: !!politician.verba },
        },
      };

      const scoreResult = calculateProfileScoreWithAudit(input);
      saveProfileScore(db, slug, scoreResult.score_result, scoreResult);
      
      console.log(`✅ Score recalculado para ${slug}: ${scoreResult.score_result.score_final}`);
    } catch (error) {
      console.error(`⚠️ Erro ao calcular score para ${slug}:`, error);
    }
  }
}
```

## Endpoints da API

### GET /api/politicos/:slug/score

Recupera o score atual de um político.

**Resposta:**
```json
{
  "success": true,
  "data": {
    "slug": "fulano-silva",
    "score_final": 75,
    "score_final_bruto": 72,
    "coverage_score": 85,
    "source_quality_score": 80,
    "evidence_score": 78,
    "integrity_risk_score": 65,
    "score_confidence": 82,
    "score_band": "alta",
    "confidence_band": "alta",
    "score_label": "confirmada",
    "critical_missing_count": 0,
    "partial_count": 1,
    "calculation_version": "v1.0.0",
    "calculated_at": "2024-01-15T10:30:00Z"
  }
}
```

### POST /api/politicos/:slug/score/recalculate

Força recalculação do score.

**Resposta:**
```json
{
  "success": true,
  "data": { /* ProfileScoreResult */ },
  "audit_summary": {
    "coverage": 85,
    "quality": 80,
    "evidence": 78,
    "integrity": 65,
    "confidence": 82,
    "cap_applied": false
  }
}
```

### GET /api/politicos/:slug/score/history

Recupera histórico de scores (últimos 10 ou limite especificado).

**Query Parameters:**
- `limit` (opcional, default=10, max=100)

**Resposta:**
```json
{
  "success": true,
  "data": [ /* Array de histórico */ ],
  "count": 5
}
```

### GET /api/politicos/:slug/score/audit

Recupera auditoria completa do cálculo.

**Resposta:**
```json
{
  "success": true,
  "data": {
    "coverage_breakdown": { /* ... */ },
    "source_quality_breakdown": { /* ... */ },
    "evidence_breakdown": { /* ... */ },
    "integrity_risk_breakdown": { /* ... */ },
    "score_result": { /* ... */ }
  }
}
```

### GET /api/scoring/statistics

Recupera estatísticas globais de scoring.

**Resposta:**
```json
{
  "success": true,
  "data": {
    "total_politicians": 1250,
    "with_score": 980,
    "without_score": 270,
    "average_score": 72.5,
    "distribution": {
      "baixa": 150,
      "media": 630,
      "alta": 200
    }
  }
}
```

### POST /api/scoring/batch-recalculate

Recalcula scores em lote.

**Body:**
```json
{
  "limit": 50
}
```

**Resposta:**
```json
{
  "success": true,
  "message": "Processados 50 de 50",
  "processed": 50,
  "total": 50,
  "errors": []
}
```

## Integração no Frontend

### Usando o Componente ScoringCard

No arquivo `client/pages/PoliticoProfile.tsx`:

```typescript
import { ScoringCard } from "@/components/ScoringCard";

export default function PoliticoProfile() {
  const { slug } = useParams();

  return (
    <div className="space-y-6">
      {/* Outros componentes */}
      
      {/* Score Card */}
      <ScoringCard 
        slug={slug!} 
        onRefresh={() => {
          // Callback quando score é recalculado
          console.log("Score atualizado!");
        }}
      />
    </div>
  );
}
```

### Customizar Aparência

O componente aceita classes customizadas via `cn()`:

```typescript
<ScoringCard 
  slug={slug}
  className="max-w-2xl"
/>
```

## Fluxo de Atualização Automática

Para garantir que scores sejam sempre recalculados quando dados mudam:

1. **Ao enriquecer dados** (enricher) → Recalcula score automaticamente
2. **Manual via API** → POST `/api/politicos/:slug/score/recalculate`
3. **Em lote** → POST `/api/scoring/batch-recalculate` para processar múltiplos

## Configuração de Pesos

Todos os pesos, thresholds e penalidades estão centralizados em:

```typescript
// server/scoring/scoring-config.ts

export const FIELD_WEIGHTS = { /* 27 campos */ };
export const CRITICAL_FIELDS = [ /* 8 campos */ ];
export const INTEGRITY_FIELDS = [ /* 11 campos */ ];
export const DEFAULT_SCORE_CONFIG = {
  weights: {
    coverage: 0.30,
    source_quality: 0.25,
    evidence: 0.20,
    integrity_risk: 0.25,
  },
  caps: { low: 59, medium: 69, high: 79 },
  penalties: { critical: 3, partial: 0.8 },
  bonus: { official: 6, confirmations: 8, max: 20 },
};
```

Para customizar, edite `/server/scoring/scoring-config.ts` e reinicie o servidor.

## Monitoramento

### Ver Estatísticas

```bash
curl http://localhost:8080/api/scoring/statistics
```

### Recalcular Todos os Scores

```bash
curl -X POST http://localhost:8080/api/scoring/batch-recalculate \
  -H "Content-Type: application/json" \
  -d '{"limit": 1000}'
```

### Consultar Auditoria

```bash
curl http://localhost:8080/api/politicos/fulano-silva/score/audit
```

## Troubleshooting

### Score não aparece
- Verifique se as migrações foram aplicadas: `SELECT * FROM score_calculation_audit LIMIT 1`
- Forçe recalculação: `POST /api/politicos/:slug/score/recalculate`

### Score diferente esperado
- Consulte auditoria completa: `GET /api/politicos/:slug/score/audit`
- Verifique configuração: `scoring-config.ts`

### Performance lenta
- Batch-recalculate processa 50 de uma vez
- Use índices no BD nas colunas `score_band`, `score_confidence`

## Próximas Melhorias

1. **Cache** - Armazenar scores em cache com TTL
2. **Alertas** - Notificar quando score cai abaixo de threshold
3. **Trending** - Acompanhar mudanças históricas de score
4. **Comparação** - Comparar score com média por partido/região
5. **Export** - CSV/JSON com scores para análise
