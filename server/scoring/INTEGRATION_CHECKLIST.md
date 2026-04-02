# Checklist de Integração do Sistema de Scoring

Complete as etapas abaixo para integrar completamente o sistema de scoring no seu projeto.

## ✅ Fase 1: Setup do Banco de Dados

- [ ] **1.1** Verificar que as migrações foram aplicadas
  ```bash
  npm run typecheck -- server/scoring/scoring-schema.ts
  ```

- [ ] **1.2** No arquivo `server/index.ts`, adicionar setup de schema no início da função `createServer()`:
  ```typescript
  import { applyScoringSchemaMigrations } from "./scoring/scoring-schema";
  
  const db = new Database(DB_PATH);
  
  // Aplicar migrações
  try {
    applyScoringSchemaMigrations(db);
    console.log("✅ Schema de scoring aplicado");
  } catch (error) {
    console.error("⚠️ Erro ao aplicar schema:", error);
  }
  ```

- [ ] **1.3** Verificar nova estrutura no BD:
  ```sql
  PRAGMA table_info(politicians);
  -- Deve incluir: score_final, score_final_bruto, coverage_score, etc.
  
  SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'politician%';
  -- Deve incluir: politician_score_history, score_calculation_audit
  ```

---

## ✅ Fase 2: Integração de Rotas da API

- [ ] **2.1** No arquivo `server/index.ts`, adicionar middleware para disponibilizar `db` no `req`:
  ```typescript
  // Logo após criar app
  app.use((req: any, res, next) => {
    req.db = db;
    next();
  });
  ```

- [ ] **2.2** Importar e registrar rotas de scoring:
  ```typescript
  import { registerScoringRoutes } from "./scoring/scoring-routes";
  
  // Depois de criar o app
  registerScoringRoutes(app);
  ```

- [ ] **2.3** Testar endpoints:
  ```bash
  # Recalcular score de um político
  curl -X POST http://localhost:8080/api/politicos/fulano-silva/score/recalculate
  
  # Recuperar score
  curl http://localhost:8080/api/politicos/fulano-silva/score
  
  # Ver estatísticas
  curl http://localhost:8080/api/scoring/statistics
  ```

---

## ✅ Fase 3: Integração no Enriquecedor

- [ ] **3.1** No arquivo `server/dossier/dossier-enricher.ts`, adicionar import:
  ```typescript
  import { calculateProfileScoreWithAudit } from "../scoring/scoring-orchestrator";
  import { saveProfileScore } from "../scoring/scoring-persistence";
  ```

- [ ] **3.2** Após a função de enriquecimento completar, recalcular score:
  ```typescript
  // ... código de enriquecimento ...
  
  // Após enriquecer, recalcula score
  try {
    const input = {
      politician_slug: slug,
      politico_name: politician.display_name,
      fields: buildFieldsFromPolitician(politician),
    };
    
    const scoreResult = calculateProfileScoreWithAudit(input);
    saveProfileScore(db, slug, scoreResult.score_result, scoreResult);
    console.log(`✅ Score atualizado para ${slug}: ${scoreResult.score_result.score_final}`);
  } catch (error) {
    console.error(`⚠️ Erro ao recalcular score:`, error);
  }
  ```

- [ ] **3.3** Testar enriquecimento:
  ```bash
  npm run dev
  # Disparar enriquecimento para um político
  # Verificar que score foi calculado: SELECT score_final FROM politicians WHERE slug='...';
  ```

---

## ✅ Fase 4: Integração no Frontend

- [ ] **4.1** Verificar que `ScoringCard.tsx` está em `client/components/`:
  ```bash
  ls -la client/components/ScoringCard.tsx
  ```

- [ ] **4.2** No arquivo `client/pages/PoliticoProfile.tsx`, adicionar import e componente:
  ```typescript
  import { ScoringCard } from "@/components/ScoringCard";
  
  export default function PoliticoProfile() {
    const { slug } = useParams();
    
    return (
      <div className="space-y-6">
        {/* Outros componentes */}
        
        {/* Card de Score */}
        <ScoringCard slug={slug!} />
      </div>
    );
  }
  ```

- [ ] **4.3** Verificar que não há erros de compilação:
  ```bash
  npm run typecheck
  ```

- [ ] **4.4** Testar no browser:
  ```bash
  npm run dev
  # Navegar para perfil de um político
  # Deve aparecer o ScoringCard com score, breakdown, e auditoria
  ```

---

## ✅ Fase 5: Testes

- [ ] **5.1** Executar suite de testes:
  ```bash
  npm test -- server/scoring/scoring.spec.ts
  ```

- [ ] **5.2** Verificar que todos os 5 cenários passam:
  - ✅ Complete Profile (score 75-90, banda alta)
  - ✅ Partial Profile (score 50-70, banda media)
  - ✅ Low Coverage (score máx 59, banda baixa)
  - ✅ Missing Critical Fields (score < 60)
  - ✅ Strong Official Confirmation (bônus aplicado)

- [ ] **5.3** Executar teste de determinismo:
  ```bash
  npm test -- server/scoring/scoring.spec.ts -t "Determinism"
  ```

---

## ✅ Fase 6: Batch Recalculation (Opcional)

- [ ] **6.1** Se desejar recalcular todos os scores:
  ```bash
  curl -X POST http://localhost:8080/api/scoring/batch-recalculate \
    -H "Content-Type: application/json" \
    -d '{"limit": 100}'
  # Processa de 100 em 100
  ```

- [ ] **6.2** Monitorar progresso:
  ```bash
  curl http://localhost:8080/api/scoring/statistics
  # Deve aumentar "with_score" conforme processa
  ```

---

## ✅ Fase 7: Validação Final

- [ ] **7.1** Verificar que todos os módulos foram criados:
  ```bash
  ls -la server/scoring/
  # Deve ter: scoring-types.ts, scoring-config.ts, scoring-calculators.ts,
  #           scoring-orchestrator.ts, scoring-schema.ts, scoring-persistence.ts,
  #           scoring-routes.ts, scoring.spec.ts, examples.ts, INTEGRATION_GUIDE.md, README.md
  ```

- [ ] **7.2** Compilar TypeScript:
  ```bash
  npm run typecheck
  # Não deve haver erros
  ```

- [ ] **7.3** Testar alguns endpoints manualmente:
  ```bash
  # Listar políticos
  curl http://localhost:8080/api/politicos
  
  # Pegar um slug
  SLUG="fulano-silva"
  
  # Recalcular score
  curl -X POST http://localhost:8080/api/politicos/$SLUG/score/recalculate
  
  # Recuperar score
  curl http://localhost:8080/api/politicos/$SLUG/score
  
  # Ver histórico
  curl http://localhost:8080/api/politicos/$SLUG/score/history
  
  # Ver auditoria
  curl http://localhost:8080/api/politicos/$SLUG/score/audit
  
  # Estatísticas
  curl http://localhost:8080/api/scoring/statistics
  ```

- [ ] **7.4** Verificar front-end:
  ```bash
  # Navegar para http://localhost:5173/politicos/fulano-silva
  # Deve exibir ScoringCard com score, breakdown, e botão de recalcular
  ```

---

## ✅ Fase 8: Documentação

- [ ] **8.1** Ler `server/scoring/README.md` (visão geral)

- [ ] **8.2** Ler `server/scoring/INTEGRATION_GUIDE.md` (como integrar em outros places)

- [ ] **8.3** Consultar `server/scoring/examples.ts` para exemplos práticos

---

## ✅ Problemas Comuns

| Problema | Solução |
|----------|---------|
| `Cannot find module 'scoring'` | Verificar import paths: `./scoring/` vs `../scoring/` |
| `req.db is undefined` | Adicionar middleware que popula `req.db` antes das rotas |
| Score é sempre 0 | Verificar se migrações foram aplicadas: `PRAGMA table_info(politicians)` |
| Testes falham | Executar `npm install` e `npm run build` antes de testar |
| Front-end mostra erro 404 | Verificar que rotas foram registradas em `server/index.ts` |
| Score diferente esperado | Consultar auditoria: `GET /api/politicos/:slug/score/audit` |

---

## ✅ Próximos Passos

Após completar a integração:

1. **Montar jobs de recaluclo** - Executar batch-recalculate periodicamente
2. **Adicionar alertas** - Notificar quando score cai abaixo de threshold
3. **Gráficos** - Dashboard com trending de scores ao longo do tempo
4. **Comparação** - Score vs média municipal/estadual
5. **Export** - Gerar PDFs com scores e certificado digital

---

## ✅ Checklist Final

- [ ] Banco de dados migrado
- [ ] Rotas API registradas
- [ ] Enriquecedor recalcula scores
- [ ] Frontend exibe ScoringCard
- [ ] Testes passam
- [ ] Endpoints funcionam
- [ ] Browser renderiza sem erros
- [ ] Documentação lida e entendida

---

## 📞 Suporte

Se encontrar problemas:

1. Consulte `INTEGRATION_GUIDE.md` para detalhes técnicos
2. Verifique `README.md` para fórmulas e configuração
3. Rode `examples.ts` para ver como usar a API
4. Ative logs: `console.log()` em `scoring-*.ts`

**Status:** Sistema pronto para integração ✅
