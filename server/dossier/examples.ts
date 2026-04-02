/**
 * Exemplos de uso do Sistema de Enriquecimento
 * Execute com: npx tsx server/dossier/examples.ts
 */

import { PoliticianDossierEnricher } from "./dossier-enricher";
import { FieldValidator, IntegrityScoreCalculator } from "./dossier-validation";
import { openDb } from "../db";

// ============================================================================
// EXEMPLO 1: Enriquecer um Político
// ============================================================================

async function example1_enrichSinglePolitician() {
  console.log("\n=== EXEMPLO 1: Enriquecer um Político ===\n");

  const enricher = new PoliticianDossierEnricher();

  try {
    // Busca primeiro político da base
    const db = openDb();
    const politician = db
      .prepare("SELECT slug FROM politicians LIMIT 1")
      .get() as any;

    if (!politician) {
      console.log("Nenhum político encontrado na base.");
      return;
    }

    const slug = politician.slug;
    console.log(`Enriquecendo: ${slug}...`);

    const result = await enricher.enrichPolitician(slug);

    console.log(`\nResultado:
- Campos enriquecidos: ${result.fieldsEnriched}/${result.fieldsTotal}
- Completude antes: ${(result.completionBefore * 100).toFixed(1)}%
- Completude após: ${(result.completionAfter * 100).toFixed(1)}%
- Ganho: ${((result.completionAfter - result.completionBefore) * 100).toFixed(1)}%
- Tempo: ${result.duration}ms

Integridade:
- Antes: ${result.integrityScoreBefore.overallScore.toFixed(2)} (${result.integrityScoreBefore.integrityLevel})
- Depois: ${result.integrityScoreAfter.overallScore.toFixed(2)} (${result.integrityScoreAfter.integrityLevel})
`);

    // Mostra campos enriquecidos
    const enrichedFields = result.logs.filter((l) => l.success);
    if (enrichedFields.length > 0) {
      console.log("Campos Enriquecidos:");
      for (const log of enrichedFields.slice(0, 5)) {
        console.log(
          `  - ${log.field}: "${log.newValue}" (confiança: ${(log.confidence * 100).toFixed(0)}%, método: ${log.method})`
        );
      }
    }
  } catch (error) {
    console.error("Erro:", error);
  }
}

// ============================================================================
// EXEMPLO 2: Enriquecer em Lote
// ============================================================================

async function example2_enrichBatch() {
  console.log("\n=== EXEMPLO 2: Enriquecer em Lote ===\n");

  const enricher = new PoliticianDossierEnricher();

  try {
    // Busca 5 políticos
    const db = openDb();
    const politicians = db
      .prepare("SELECT slug FROM politicians LIMIT 5")
      .all() as Array<{ slug: string }>;

    if (politicians.length === 0) {
      console.log("Nenhum político encontrado na base.");
      return;
    }

    const slugs = politicians.map((p) => p.slug);
    console.log(`Enriquecendo ${slugs.length} políticos com 2 concorrentes...\n`);

    const results = await enricher.enrichBatch(slugs, 2);

    // Estatísticas
    const enrichedCount = results.filter((r) => r.fieldsEnriched > 0).length;
    const totalFieldsEnriched = results.reduce(
      (sum, r) => sum + r.fieldsEnriched,
      0
    );
    const avgCompletionGain =
      results.reduce((sum, r) => sum + (r.completionAfter - r.completionBefore), 0) /
      results.length;

    console.log(`Resultados do Lote:
- Processados: ${results.length}
- Enriquecidos: ${enrichedCount}
- Total de campos preenchidos: ${totalFieldsEnriched}
- Ganho médio de completude: ${(avgCompletionGain * 100).toFixed(1)}%

Detalhamento por político:
`);

    for (const result of results) {
      console.log(
        `  ${result.slug}: ${result.fieldsEnriched} campos, +${((result.completionAfter - result.completionBefore) * 100).toFixed(1)}%`
      );
    }
  } catch (error) {
    console.error("Erro:", error);
  }
}

// ============================================================================
// EXEMPLO 3: Validação de Campos
// ============================================================================

async function example3_validateFields() {
  console.log("\n=== EXEMPLO 3: Validação de Campos ===\n");

  const testData = {
    email: "joao@camara.leg.br",
    email_invalid: "not-an-email",
    phone: "(11) 98765-4321",
    cpf: "123.456.789-10",
    cpf_valid: "111.444.777-35",
    date: "1980-05-15",
    url: "https://www.example.com",
    state: "SP",
  };

  console.log("Validando campos de exemplo:\n");

  for (const [field, value] of Object.entries(testData)) {
    if (value) {
      const validation = FieldValidator.validate(field, value);
      console.log(`${field}: "${value}"
  - Válido: ${validation.isValid ? "✓" : "✗"}
  - Confiança: ${(validation.confidenceScore * 100).toFixed(0)}%
  - Regras: ${validation.rules[0]?.error || "OK"}
`);
    }
  }
}

// ============================================================================
// EXEMPLO 4: Score de Integridade
// ============================================================================

async function example4_integrityScore() {
  console.log("\n=== EXEMPLO 4: Score de Integridade ===\n");

  const db = openDb();
  const politician = db
    .prepare("SELECT * FROM politicians LIMIT 1")
    .get() as any;

  if (!politician) {
    console.log("Nenhum político encontrado.");
    return;
  }

  const score = IntegrityScoreCalculator.calculateScore(politician);

  console.log(`Político: ${politician.display_name}

Score de Integridade: ${(score.overallScore * 100).toFixed(1)}%
Nível: ${score.integrityLevel}

Campos:
- Total validados: ${score.fieldsValidated}
- Válidos: ${score.fieldsValid}
- Completude: ${(score.completionPercentage * 100).toFixed(1)}%

Distribuição por Confiança:
- Alta (> 0.8): ${score.fieldsByConfidence.high}
- Média (0.5-0.8): ${score.fieldsByConfidence.medium}
- Baixa (< 0.5): ${score.fieldsByConfidence.low}
`);

  if (score.anomalies.length > 0) {
    console.log("Anomalias Detectadas:");
    for (const anomaly of score.anomalies) {
      console.log(`  ⚠️ ${anomaly}`);
    }
  }

  if (score.recommendations.length > 0) {
    console.log("\nRecomendações:");
    for (const rec of score.recommendations) {
      console.log(`  💡 ${rec}`);
    }
  }
}

// ============================================================================
// EXEMPLO 5: Status de Preenchimento
// ============================================================================

function example5_fillingStatus() {
  console.log("\n=== EXEMPLO 5: Status de Preenchimento ===\n");

  const db = openDb();

  const fields = [
    "full_name",
    "email",
    "website",
    "data_nascimento",
    "naturalidade_municipio",
    "naturalidade_estado",
    "instagram_url",
    "facebook_url",
  ];

  console.log("Status de Preenchimento dos Campos:\n");
  console.log(
    "Campo".padEnd(30) +
      "Total".padStart(10) +
      "Preenchido".padStart(15) +
      "Percentual".padStart(12)
  );
  console.log("-".repeat(67));

  let totalFields = 0;
  let totalFilled = 0;

  for (const field of fields) {
    try {
      const result = db
        .prepare(
          `SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN ${field} IS NOT NULL AND ${field} != '' THEN 1 ELSE 0 END) as filled
        FROM politicians`
        )
        .get() as any;

      const total = result.total || 0;
      const filled = result.filled || 0;
      const percentage = total > 0 ? ((filled / total) * 100).toFixed(1) : "0.0";

      console.log(
        field.padEnd(30) +
          String(total).padStart(10) +
          String(filled).padStart(15) +
          `${percentage}%`.padStart(11)
      );

      totalFields += total;
      totalFilled += filled;
    } catch (error) {
      console.log(field.padEnd(30) + "ERRO".padStart(20));
    }
  }

  console.log("-".repeat(67));
  const overallPercentage =
    totalFields > 0 ? ((totalFilled / totalFields) * 100).toFixed(1) : "0.0";
  console.log(
    "TOTAL".padEnd(30) +
      String(totalFields).padStart(10) +
      String(totalFilled).padStart(15) +
      `${overallPercentage}%`.padStart(11)
  );
}

// ============================================================================
// EXECUÇÃO
// ============================================================================

async function main() {
  console.log("╔════════════════════════════════════════════════════════════╗");
  console.log("║  Exemplos de Uso do Sistema de Enriquecimento              ║");
  console.log("╚════════════════════════════════════════════════════════════╝");

  const args = process.argv.slice(2);
  const example = args[0] || "all";

  try {
    if (example === "1" || example === "all") {
      await example1_enrichSinglePolitician();
    }

    if (example === "2" || example === "all") {
      await example2_enrichBatch();
    }

    if (example === "3" || example === "all") {
      await example3_validateFields();
    }

    if (example === "4" || example === "all") {
      await example4_integrityScore();
    }

    if (example === "5" || example === "all") {
      example5_fillingStatus();
    }
  } catch (error) {
    console.error("\nErro durante execução:", error);
  }

  console.log("\n✅ Exemplos concluídos\n");
  process.exit(0);
}

main();

/**
 * Para executar os exemplos:
 *
 * # Todos os exemplos
 * npx tsx server/dossier/examples.ts
 *
 * # Exemplo específico
 * npx tsx server/dossier/examples.ts 1  # Enriquecer um político
 * npx tsx server/dossier/examples.ts 2  # Enriquecer em lote
 * npx tsx server/dossier/examples.ts 3  # Validação
 * npx tsx server/dossier/examples.ts 4  # Score de integridade
 * npx tsx server/dossier/examples.ts 5  # Status de preenchimento
 */
