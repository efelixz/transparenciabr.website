/**
 * Exemplo prático de uso completo do sistema de scoring
 */

import Database from "better-sqlite3";
import { calculateProfileScoreWithAudit, validateProfileScoreInput } from "./scoring-orchestrator";
import type { ProfileField, ProfileScoreInput } from "./scoring-types";
import {
  getProfileScore,
  getProfileScoreHistory,
  getScoreAudit,
  getScoringStatistics,
  listPoliticiansWithoutScore,
  saveProfileScore,
} from "./scoring-persistence";
import { applyScoringSchemaMigrations } from "./scoring-schema";

function mkField(fieldKey: string, value: unknown, sourceName: string): ProfileField {
  const isMissing = value === null || value === undefined || (typeof value === "string" && value.trim() === "");

  return {
    field_key: fieldKey,
    field_label: fieldKey.replace(/_/g, " "),
    status: isMissing ? "not_found" : "available",
    value: isMissing ? null : (value as string | number | boolean),
    weight: 1,
    is_critical: [
      "patrimonio_tse",
      "processos",
      "historico_investigacoes",
      "contratos_publicos",
      "uso_verba_publica",
      "empresas_ligadas",
      "doacoes_recebidas",
      "desempenho_eleitoral",
    ].includes(fieldKey),
    is_integrity_field: [
      "processos",
      "historico_investigacoes",
      "movimentacoes_financeiras_suspeitas",
      "privilegios_regalias",
      "deteccao_proxy_empresa_fachada",
    ].includes(fieldKey),
    sources: isMissing
      ? []
      : [
          {
            source_type: "official_secondary",
            source_name: sourceName,
          },
        ],
  };
}

function buildExampleFields(politician: any): ProfileField[] {
  return [
    mkField("nome_completo", politician.full_name ?? politician.display_name, "Base local"),
    mkField("id_publico", politician.external_id ?? politician.slug, "Base local"),
    mkField("cargo_principal", politician.office_title, "Base local"),
    mkField("partido", politician.party_acronym ?? politician.party_name, "Base local"),
    mkField("regiao", politician.region, "Base local"),
    mkField("patrimonio_tse", politician.patrimonio_tse ?? politician.patrimonio_total_declarado, "TSE"),
    mkField("processos", politician.processos ?? politician.processos_count, "Bases judiciais"),
    mkField(
      "historico_investigacoes",
      politician.historico_investigacoes ?? politician.investigacoes ?? politician.investigacoes_count,
      "Bases judiciais"
    ),
    mkField("empresas_ligadas", politician.empresas ?? politician.id_receita_cnpj_relacionado, "Receita"),
    mkField("doacoes_recebidas", politician.doacoes ?? politician.receita_total, "TSE"),
    mkField("desempenho_eleitoral", politician.desempenho ?? politician.total_votos, "TSE"),
    mkField("contratos_publicos", politician.contratos, "Portal da Transparência"),
    mkField("uso_verba_publica", politician.verba, "Portal da Transparência"),
  ];
}

// =============================================================================
// EXEMPLO 1: Setup Inicial do Banco
// =============================================================================

export function setupScoringDatabase(dbPath: string) {
  console.log(`📊 Inicializando sistema de scoring...`);

  const db = new Database(dbPath);

  try {
    // Aplica migrações
    applyScoringSchemaMigrations(db);
    console.log("✅ Schema de scoring aplicado com sucesso");
  } catch (error) {
    console.error("❌ Erro ao aplicar schema:", error);
    throw error;
  }

  return db;
}

// =============================================================================
// EXEMPLO 2: Calcular Score de um Político Individual
// =============================================================================

export function calculateSingleProfileScore(db: Database, slug: string) {
  console.log(`\n📍 Calculando score para: ${slug}`);

  // Recupera dados do político
  const stmt = db.prepare("SELECT * FROM politicians WHERE slug = ?");
  const politician = stmt.get(slug) as any;

  if (!politician) {
    console.error(`❌ Político ${slug} não encontrado`);
    return null;
  }

  // Prepara input do score
  const input: ProfileScoreInput = {
    politician_slug: slug,
    fields: buildExampleFields(politician),
  };

  // Valida input
  const validation = validateProfileScoreInput(input);
  if (!validation.valid) {
    console.error(`❌ Input inválido: ${validation.errors.join("; ")}`);
    return null;
  }

  // Calcula com auditoria
  const scoreResult = calculateProfileScoreWithAudit(input);

  // Salva no BD
  const saveResult = saveProfileScore(db, slug, scoreResult.score_result, scoreResult);

  if (!saveResult.success) {
    console.error(`❌ Erro ao salvar: ${saveResult.error}`);
    return null;
  }

  // Exibe resultado
  const band = scoreResult.score_result.score_band.toUpperCase();
  const confidence = scoreResult.score_result.score_confidence.toFixed(1);

  console.log(`✅ Score calculado com sucesso!`);
  console.log(`   Score: ${scoreResult.score_result.score_final} (${band})`);
  console.log(`   Confiança: ${confidence}%`);
  console.log(`   Cobertura: ${scoreResult.coverage_breakdown.raw_coverage.toFixed(1)}%`);
  console.log(`   Qualidade: ${scoreResult.source_quality_breakdown.score.toFixed(0)}`);
  console.log(`   Evidência: ${scoreResult.evidence_breakdown.score.toFixed(0)}`);
  console.log(`   Risco: ${scoreResult.integrity_risk_breakdown.score.toFixed(0)}`);

  return scoreResult;
}

// =============================================================================
// EXEMPLO 3: Calcular em Lote
// =============================================================================

export function calculateBatchScores(db: Database, limit: number = 100) {
  console.log(`\n📊 Iniciando batch recalculate (limite: ${limit})...`);

  // Recupera top N políticos sem score em ordem de importância
  const stmt = db.prepare(`
    SELECT slug, display_name 
    FROM politicians
    WHERE score_final IS NULL
    ORDER BY votos DESC, ano_eleicao DESC
    LIMIT ?
  `);

  const politicians = stmt.all(limit) as Array<any>;

  if (politicians.length === 0) {
    console.log("✅ Nenhum político sem score para processar");
    return { processed: 0, failed: 0, errors: [] };
  }

  let processed = 0;
  let failed = 0;
  const errors: Array<{ slug: string; error: string }> = [];

  for (let i = 0; i < politicians.length; i++) {
    const p = politicians[i];

    try {
      process.stdout.write(
        `⏳ [${i + 1}/${politicians.length}] ${p.display_name.substring(0, 30)}... `
      );

      const result = calculateSingleProfileScore(db, p.slug);

      if (result) {
        processed++;
        process.stdout.write("✅\n");
      } else {
        failed++;
        process.stdout.write("❌\n");
        errors.push({ slug: p.slug, error: "Cálculo falhou" });
      }
    } catch (error) {
      failed++;
      process.stdout.write("❌\n");
      const msg = error instanceof Error ? error.message : "Erro desconhecido";
      errors.push({ slug: p.slug, error: msg });
    }
  }

  const percentage = ((processed / politicians.length) * 100).toFixed(1);
  console.log(
    `\n📊 Resultado: ${processed}/${politicians.length} (${percentage}%) - ${failed} erros`
  );

  return { processed, failed, errors };
}

// =============================================================================
// EXEMPLO 4: Recuperar e Exibir Score
// =============================================================================

export function displayProfileScore(db: Database, slug: string) {
  console.log(`\n📋 Score de ${slug}:`);

  const score = getProfileScore(db, slug);

  if (!score) {
    console.log("❌ Score não encontrado");
    return;
  }

  console.log(`
┌─────────────────────────────────────┐
│  ÍNDICE DE LEGITIMIDADE             │
├─────────────────────────────────────┤
│ Score Final: ${score.score_final.toString().padStart(3)} / 100           │
│ Banda: ${score.score_band.padEnd(28)} │
│ Confiança: ${score.score_confidence.toFixed(1)}%${" ".repeat(24)} │
├─────────────────────────────────────┤
│ Cobertura: ${score.coverage_score.toString().padStart(3)}% (${score.fields_with_data}/${score.fields_total} campos) │
│ Qualidade: ${score.source_quality_score.toString().padStart(3)} (credibilidade)      │
│ Evidência: ${score.evidence_score.toString().padStart(3)} (confirmações) │
│ Integridade: ${score.integrity_risk_score.toString().padStart(2)} (anomalias)        │
├─────────────────────────────────────┤
│ Campos Críticos Faltando: ${score.critical_missing_count}        │
│ Campos Parciais: ${score.partial_count}                 │
│ Última Atualização: ${score.last_calculation}        │
└─────────────────────────────────────┘
  `);
}

// =============================================================================
// EXEMPLO 5: Ver Histórico de Scores
// =============================================================================

export function displayScoreHistory(db: Database, slug: string) {
  console.log(`\n📈 Histórico de scores para ${slug}:`);

  const history = getProfileScoreHistory(db, slug, 10);

  if (history.length === 0) {
    console.log("❌ Nenhum histórico disponível");
    return;
  }

  console.log(`\nÚltimos ${history.length} cálculos:\n`);
  console.log(`Data                     | Score | Banda   | Confiança`);
  console.log(`─────────────────────────┼───────┼─────────┼──────────`);

  for (const record of history) {
    const date = new Date(record.calculated_at).toLocaleDateString("pt-BR");
    const score = record.score_final.toString().padStart(3);
    const band = record.score_band.padEnd(7);
    const confidence = record.score_confidence.toFixed(1).padStart(5);

    console.log(`${date} | ${score}   | ${band} | ${confidence}%`);
  }
}

// =============================================================================
// EXEMPLO 6: Ver Auditoria Completa
// =============================================================================

export function displayScoreAudit(db: Database, slug: string) {
  console.log(`\n🔍 Auditoria de cálculo para ${slug}:`);

  const audit = getScoreAudit(db, slug);

  if (!audit) {
    console.log("❌ Auditoria não encontrada");
    return;
  }

  console.log(`
┌──────────────────────────────────────┐
│ BREAKDOWN DO CÁLCULO                 │
├──────────────────────────────────────┤
│ COBERTURA                            │
│   Bruta: ${audit.coverage_breakdown.raw_coverage.toFixed(1)}%                  │
│   Ponderada: ${audit.coverage_breakdown.weighted_coverage.toFixed(1)}%            │
│   Peso Total: ${audit.coverage_breakdown.total_weight.toFixed(2)}            │
│   Peso Preenchido: ${audit.coverage_breakdown.filled_weight.toFixed(2)}         │
├──────────────────────────────────────┤
│ QUALIDADE DE FONTE                   │
│   Score: ${audit.source_quality_breakdown.score.toFixed(0)}                    │
│   Taxa Fontes Fracas: ${(audit.source_quality_breakdown.weak_source_ratio * 100).toFixed(1)}%      │
│   Penalidade Aplicada: ${audit.source_quality_breakdown.penalty_applied.toFixed(1)}          │
├──────────────────────────────────────┤
│ EVIDÊNCIA                            │
│   Score: ${audit.evidence_breakdown.score.toFixed(0)}                    │
│   Confirmações Cruzadas: ${audit.evidence_breakdown.cross_confirmed_count}            │
│   Confirmações Oficiais: ${audit.evidence_breakdown.official_confirmed_count}           │
├──────────────────────────────────────┤
│ RISCO DE INTEGRIDADE                 │
│   Score: ${audit.integrity_risk_breakdown.score.toFixed(0)}                    │
│   Alertas: ${audit.integrity_risk_breakdown.alert_count}                    │
│   Densidade: ${(audit.integrity_risk_breakdown.alert_density * 100).toFixed(1)}%                │
├──────────────────────────────────────┤
│ RESULTADO FINAL                      │
│   Score: ${audit.score_result.score_final.toFixed(0)}                   │
│   Confiança: ${audit.score_result.score_confidence.toFixed(1)}%                │
│   Campos Totais: ${audit.score_result.fields_total}                      │
│   Campos com Dados: ${audit.score_result.fields_with_data}                 │
└──────────────────────────────────────┘
  `);
}

// =============================================================================
// EXEMPLO 7: Estatísticas Globais
// =============================================================================

export function displayScoringStatistics(db: Database) {
  console.log(`\n📊 Estatísticas Globais de Scoring:`);

  const stats = getScoringStatistics(db);

  const percWith = ((stats.with_score / stats.total_politicians) * 100).toFixed(1);
  const percWithout = ((stats.without_score / stats.total_politicians) * 100).toFixed(1);

  console.log(`
┌────────────────────────────────────┐
│ COBERTURA                          │
├────────────────────────────────────┤
│ Total de Políticos: ${stats.total_politicians.toString().padStart(8)}      │
│ Com Score: ${stats.with_score.toString().padStart(8)} (${percWith.padStart(5)}%)     │
│ Sem Score: ${stats.without_score.toString().padStart(8)} (${percWithout.padStart(5)}%)     │
├────────────────────────────────────┤
│ ESTATÍSTICAS                       │
├────────────────────────────────────┤
│ Score Médio: ${stats.average_score.toFixed(1).padStart(9)}/100          │
│                                    │
│ DISTRIBUIÇÃO POR BANDA             │
│ Baixa (0-40): ${(stats.distribution.baixa || 0).toString().padStart(8)} políticos │
│ Média (41-69): ${(stats.distribution.media || 0).toString().padStart(7)} políticos │
│ Alta (70+): ${(stats.distribution.alta || 0).toString().padStart(9)} políticos │
└────────────────────────────────────┘
  `);
}

// =============================================================================
// EXEMPLO 8: Encontrar Políticos Sem Score
// =============================================================================

export function findPoliticiansWithoutScore(db: Database, limit: number = 20) {
  console.log(`\n🔍 Políticos sem score (primeiros ${limit}):`);

  const politicians = listPoliticiansWithoutScore(db, limit);

  if (politicians.length === 0) {
    console.log("✅ Todos os políticos têm score!");
    return;
  }

  console.log(
    `\nEncontrados ${politicians.length} políticos sem score:\n`
  );
  console.log(`#  | Nome                               | Slug`);
  console.log(`───┼────────────────────────────────────┼─────────────────────────`);

  for (let i = 0; i < politicians.length; i++) {
    const name = politicians[i].display_name.substring(0, 35).padEnd(35);
    console.log(`${(i + 1).toString().padStart(2)}  | ${name} | ${politicians[i].slug}`);
  }
}

// =============================================================================
// EXEMPLO 9: Script de Teste Completo
// =============================================================================

export function runFullDemo(db: Database) {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║          DEMO COMPLETO DO SISTEMA DE SCORING              ║
╚════════════════════════════════════════════════════════════╝
  `);

  // 1. Recupera um político aleatório
  const stmt = db.prepare("SELECT slug FROM politicians LIMIT 1");
  const row = stmt.get() as any;

  if (!row) {
    console.error("❌ Nenhum político encontrado no banco");
    return;
  }

  const testSlug = row.slug;

  // 2. Calcula score individual
  console.log("\n1️⃣ CALCULANDO SCORE INDIVIDUAL");
  console.log("─".repeat(50));
  calculateSingleProfileScore(db, testSlug);

  // 3. Exibe score
  console.log("\n2️⃣ EXIBINDO SCORE");
  console.log("─".repeat(50));
  displayProfileScore(db, testSlug);

  // 4. Exibe histórico
  console.log("\n3️⃣ HISTÓRICO");
  console.log("─".repeat(50));
  displayScoreHistory(db, testSlug);

  // 5. Exibe auditoria
  console.log("\n4️⃣ AUDITORIA COMPLETA");
  console.log("─".repeat(50));
  displayScoreAudit(db, testSlug);

  // 6. Estatísticas
  console.log("\n5️⃣ ESTATÍSTICAS GLOBAIS");
  console.log("─".repeat(50));
  displayScoringStatistics(db);

  // 7. Políticos sem score
  console.log("\n6️⃣ POLÍTICOS SEM SCORE");
  console.log("─".repeat(50));
  findPoliticiansWithoutScore(db, 5);

  console.log(`
╔════════════════════════════════════════════════════════════╗
║                 DEMO FINALIZADA COM SUCESSO               ║
╚════════════════════════════════════════════════════════════╝
  `);
}
