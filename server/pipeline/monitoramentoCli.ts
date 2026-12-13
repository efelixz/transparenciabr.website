import { getPgPool } from "../postgres/client";
import { CURATED_SCANDAL_DOSSIERS } from "../data/curatedScandalDossiers";
import { collectScandalMonitoring } from "../routes/scandalMonitoring";

/**
 * Caminho executável pós-deploy para monitoramento e dossiês documentados
 * (ver docs/OPERACAO_MONITORAMENTO_NOTICIAS.md). Idempotente:
 *
 *   pnpm scandals:monitoramento:coletar   # coleta GDELT/Google Notícias e
 *                                         # persiste na fila editorial
 *   pnpm scandals:dossies:seed            # semeia os dossiês documentados
 *                                         # na fila editorial
 *   pnpm scandals:monitoramento:tudo      # os dois
 *
 * Nada aqui promove item: monitoramento continua "notícia não confirmada"
 * (não é acusação) e dossiê semeado entra como `curated_dossier` com o
 * reviewStatus original (aguardando_revisao_dupla, publicavelComoDossie
 * false). Sair de monitoramento continua exigindo o gate editorial
 * (documento primário + vínculo + contraditório + revisão dupla).
 * Reexecutar o seed não sobrescreve progresso editorial já registrado
 * (ON CONFLICT DO NOTHING).
 */

export interface SeedResult {
  inseridos: number;
  jaExistiam: number;
  total: number;
}

type Queryable = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

export async function seedCuratedDossiers(pool: Queryable = getPgPool() as Queryable): Promise<SeedResult> {
  let inseridos = 0;
  for (const dossier of CURATED_SCANDAL_DOSSIERS) {
    const result = await pool.query(
      `INSERT INTO scandal_editorial_queue (slug, item_type, item_id, severity, payload_json)
       VALUES ($1, 'curated_dossier', $2, 'info', $3::jsonb)
       ON CONFLICT (slug, item_type, item_id) DO NOTHING
       RETURNING id`,
      [dossier.id, dossier.id, JSON.stringify(dossier)],
    );
    if (result.rows.length > 0) inseridos += 1;
  }
  return { inseridos, jaExistiam: CURATED_SCANDAL_DOSSIERS.length - inseridos, total: CURATED_SCANDAL_DOSSIERS.length };
}

async function main() {
  const comando = process.argv[2] ?? "tudo";
  if (!["coletar", "seed-dossies", "tudo"].includes(comando)) {
    console.error(`Comando desconhecido: ${comando}. Use coletar | seed-dossies | tudo.`);
    process.exitCode = 2;
    return;
  }
  if (comando === "coletar" || comando === "tudo") {
    const snapshot = await collectScandalMonitoring();
    console.log(JSON.stringify({ monitoramento: { itens: snapshot.items.length, coletadoEm: snapshot.collectedAt } }));
  }
  if (comando === "seed-dossies" || comando === "tudo") {
    const seed = await seedCuratedDossiers();
    console.log(JSON.stringify({ dossiesDocumentados: seed }));
  }
  await getPgPool().end();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error("[monitoramento-cli] falha:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
