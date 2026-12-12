# Score do perfil — metodologia, limitações e correção v2

Auditoria de clareza em 2026-12-12 diagnosticou os bugs da v1 (abaixo).
**A v2.0.0 foi implementada localmente na mesma data** (sem commit/push/deploy
e sem recálculo em banco de produção). A interface
(`client/components/ScoringCard.tsx` + `client/lib/score-explanation.ts`)
exibe os dois indicadores v2, a fórmula, os pesos e as limitações.

## Desenho v2.0.0 (implementado em `server/scoring/`)

Dois indicadores públicos **separados, não somados na interface**:

1. **Completude da coleta** (`completeness_score`, 0–100): cobertura ponderada
   de todos os campos avaliados. Multiplicador por status (confirmado/disponível
   ≈ integral, parcial 0,45, não coletado 0) e peso por campo publicado em
   `scoring-config.ts` (`FIELD_WEIGHTS`). Campos ausentes e parciais são
   nomeados (`missing_fields`/`partial_fields`). Peso 0 configurado é
   respeitado (`getFieldWeight`); campo duplicado conta uma vez.
2. **Confirmação** (`confirmation_score`, 0–100 ou `null`): só sobre campos
   **com dado**, cada um uma vez, fundindo 50% status de confirmação
   (cruzada 1,0; oficial 0,9; disponível 0,75; editorial 0,45; inferido 0,3;
   parcial 0,2) + 50% qualidade da **melhor fonte** do campo (oficial primária/
   eleitoral 1,0 … inferência de IA 0,15). Várias fontes no mesmo campo não
   inflam; campo com dado e sem fonte registrada contribui 0 na metade fonte
   (contado em `fields_without_source`). Sem nenhum campo com dado, o
   indicador é `null` — ausência, não zero. Campo não coletado reduz a
   completude, não a confirmação: sem dupla contagem entre os indicadores.

- **Integridade fora da nota.** Sem subscore (`integrity_risk_score: null`).
  Campos de integridade com dado viram `integrity_records`: lista factual com
  campo, status da coleta, fonte, URL e data de coleta quando registrados.
  Status processual só aparece quando a coleta o registra explicitamente
  (`procedural_status`); nunca é inferido por palavra-chave.
  Monitoramento ≠ investigação ≠ condenação, e ausência de registro não
  prova integridade.
- **Comportamento à parte.** `behavior_indicators` (presença em plenário,
  votações, uso de verba) só é emitido quando o campo já traz número real
  (primitivo ou objeto estruturado com chave conhecida), com fonte e período
  de referência quando registrados (`reference_period: null` = não informado
  na coleta). Texto livre ou objeto genérico não vira indicador. Nunca somado
  a completude/confirmação.
- **Confiança da leitura** (`score_confidence`) = menor entre completude e
  confirmação (0 se confirmação ausente). Não é somada a nada.
- **Composto legado** (`score_final`, compatibilidade de API/banco/ordenação,
  não é o destaque público) = completude × 50% + confirmação × 50%
  (confirmação ausente entra como 0 só aqui), menos penalidades (−3 por campo
  crítico não coletado; −0,8 por campo parcial relevante, máx. −20), **sem
  bônus**, com teto por completude aplicado **por último**
  (<25% → 59; <40% → 69; <60% → 79): nunca passa do teto.
  `score_final_bruto` é o valor antes de penalidades e teto.
- **Período**: `collection_period` traz a data de coleta mais antiga/recente
  registrada nas fontes; sem data registrada, declara isso explicitamente
  (retrato até `calculated_at`, sem janela fixa).
- **Versionamento e histórico**: `calculation_version: "v2.0.0"`. Cada cálculo
  insere novo registro em `politician_score_history` com o JSON de auditoria
  completo (de onde a API lê confirmação/registros/comportamento sem coluna
  nova); cálculos v1 permanecem no histórico. Na leitura
  (`GET /api/politicos/:slug/score`), score de versão anterior é recalculado
  e gravado como novo registro. `POST /api/scoring/batch-recalculate` agora
  processa perfis sem score **e** com versão antiga (lote de até 100/chamada).

### Compatibilidade de API

Mantidos: `score_final`, `score_final_bruto`, `coverage_score`
(= completude), `source_quality_score`/`evidence_score` (as duas metades da
confirmação), `score_confidence`, bandas, `cap`, `penalties_and_bonus`
(`official_bonus` sempre 0), `critical_missing_count`, `partial_count`,
`fields_total/with_data`, `calculation_version`, `calculated_at`.
Novos: `completeness_score`, `confirmation_score`, `missing_fields`,
`partial_fields`, `integrity_records`, `behavior_indicators`,
`collection_period`.
**Quebra documentada**: `integrity_risk_score`, `source_quality_score`,
`evidence_score` e `confirmation_score` podem ser `null` (antes números
fabricados/quase constantes). Consumidores devem tratar `null` como ausência.

## Fórmula anterior (v1.0.0) e por que foi substituída

- Nota bruta = cobertura × 30% + qualidade das fontes × 25% + evidência × 20% +
  integridade × 25%. Teto por cobertura aplicado **antes** de penalidades e
  bônus (até +20), que podiam furar o teto; `score_final_bruto` guardava o
  valor já com teto.
- **Integridade quase constante**: a escala de subscores
  (`sem_alerta/alerta_leve/...`) nunca casava com os status reais
  (`available/partial/...`); resultado quase sempre 50, ou 85 sem campo de
  integridade — perfil sem coleta parecia "íntegro". Palavra-chave no texto
  ("alerta/investigação/processo") virava "alerta leve".
- **Qualidade das fontes inflável**: somava todas as fontes do campo;
  taxa de fontes fracas podia passar de 100%.
- **Dupla/tripla contagem**: cobertura, evidência e confiança derivavam dos
  mesmos status.
- **Peso zero virava peso um** em `getFieldWeight` (`(... ?? 1) || 1`).
- **Rótulo moral**: faixas de "legitimidade" transformavam completude de
  coleta em julgamento da pessoa.

## Limitações que continuam valendo na v2

- Pesos dos campos e multiplicadores de status são escolha editorial
  publicada, não medida objetiva de importância.
- A confirmação depende da qualidade do registro de fontes: fonte não
  registrada penaliza mesmo se o dado estiver certo; status "oficial
  confirmado" depende do coletor ter classificado bem.
- Sem status jurídico estruturado por campo, a lista de integridade não
  distingue monitoramento/investigação/condenação — exibe "não classificado
  na coleta" até a coleta registrar isso.
- Comportamento só aparece onde já há número estruturado; presença/votações/
  gastos com período e fonte confiáveis exigem coleta dedicada.
- Os indicadores medem a coleta, não a pessoa: não são legitimidade, culpa,
  inocência nem recomendação de voto.

## Pendências

- **Recálculo em lote pós-deploy** (decisão/ação de Jefferson): rodar
  `POST /api/scoring/batch-recalculate` repetidamente (100/chamada) ou
  aguardar o recálculo preguiçoso na leitura de cada perfil. O script
  `server/postgres/backfillAllPoliticianScores.ts` (fora da área de scoring)
  só seleciona scores nulos — não recalcula v1; ajustar se for o caminho.
- Decisão de Jefferson: manter o composto legado `score_final` só para
  compatibilidade/ordenação ou removê-lo da API numa v3; e se os pesos
  50/50 e os pesos por campo refletem a linha editorial.
- Coleta: registrar `collected_at`, `reference_period` e status processual
  estruturado nas fontes para a lista factual e o comportamento ficarem
  completos.
- Revisar `contato@transbrasil.org` em `client/pages/PoliticoProfile.tsx`
  (marca antiga vs. `contato@transparenciabr.com.br` dos Termos) e
  `User-Agent: TransBrasil/1.0` nos coletores — fora da área desta frente.
