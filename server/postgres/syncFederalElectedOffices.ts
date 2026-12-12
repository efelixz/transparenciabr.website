import "dotenv/config";
import { pathToFileURL } from "node:url";
import { closePgPool, getPgPool } from "./client";

export async function syncFederalElectedOffices() {
  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `
        DELETE FROM elected_offices_current
        WHERE office_code IN ('deputado_federal', 'senador')
      `,
    );

    await client.query(
      `
        INSERT INTO elected_offices_current (
          politician_slug,
          politician_id,
          source_house,
          source,
          office_code,
          office_title,
          office_scope,
          office_level,
          jurisdiction_code,
          jurisdiction_name,
          state,
          election_year,
          election_status,
          is_active,
          updated_at
        )
        SELECT
          p.slug,
          p.id,
          p.source_house,
          p.source,
          'deputado_federal',
          'Deputado Federal',
          'federal',
          'legislativo',
          COALESCE(p.state, 'BR'),
          COALESCE(p.state, 'Brasil'),
          p.state,
          NULL,
          'em_exercicio',
          1,
          now()
        FROM politicians p
        WHERE p.source_house = 'camara'
      `,
    );

    await client.query(
      `
        INSERT INTO elected_offices_current (
          politician_slug,
          politician_id,
          source_house,
          source,
          office_code,
          office_title,
          office_scope,
          office_level,
          jurisdiction_code,
          jurisdiction_name,
          state,
          election_year,
          election_status,
          is_active,
          updated_at
        )
        SELECT
          p.slug,
          p.id,
          p.source_house,
          p.source,
          'senador',
          'Senador',
          'federal',
          'legislativo',
          COALESCE(p.state, 'BR'),
          COALESCE(p.state, 'Brasil'),
          p.state,
          NULL,
          'em_exercicio',
          1,
          now()
        FROM politicians p
        WHERE p.source_house = 'senado'
      `,
    );

    const countsResult = await client.query<{
      office_code: string;
      covered_total: string;
    }>(
      `
        SELECT office_code, COUNT(*)::text AS covered_total
        FROM elected_offices_current
        WHERE is_active = 1
          AND office_code IN ('deputado_federal', 'senador')
        GROUP BY office_code
      `,
    );

    const counts = new Map<string, number>(
      countsResult.rows.map((row) => [row.office_code, Number(row.covered_total || 0)]),
    );

    const deputadoCovered = counts.get("deputado_federal") ?? 0;
    const senadorCovered = counts.get("senador") ?? 0;

    await client.query(
      `
        INSERT INTO elected_office_coverage (
          office_code,
          office_title,
          office_scope,
          office_level,
          target_total,
          covered_total,
          missing_total,
          status,
          source_summary,
          notes,
          updated_at
        )
        VALUES
          (
            'deputado_federal',
            'Deputado Federal',
            'federal',
            'legislativo',
            513,
            $1,
            GREATEST(513 - $1, 0),
            CASE WHEN $1 >= 513 THEN 'complete' ELSE 'partial' END,
            'camara_api',
            'Meta constitucional fixa: 513 cadeiras. Cobertura menor que a meta é gap, não meta menor.',
            now()
          ),
          (
            'senador',
            'Senador',
            'federal',
            'legislativo',
            81,
            $2,
            GREATEST(81 - $2, 0),
            CASE WHEN $2 >= 81 THEN 'complete' ELSE 'partial' END,
            'senado_api',
            'Meta constitucional fixa: 81 cadeiras (3 por UF). Cobertura menor que a meta é gap, não meta menor.',
            now()
          )
        ON CONFLICT (office_code)
        DO UPDATE SET
          target_total = EXCLUDED.target_total,
          covered_total = EXCLUDED.covered_total,
          missing_total = EXCLUDED.missing_total,
          status = EXCLUDED.status,
          source_summary = EXCLUDED.source_summary,
          notes = EXCLUDED.notes,
          updated_at = now()
      `,
      [deputadoCovered, senadorCovered],
    );

    await client.query("COMMIT");

    const summary = {
      deputadoFederal: deputadoCovered,
      senador: senadorCovered,
    };
    console.log("[postgres] sync federal elected offices concluido", summary);
    return summary;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function run() {
  try {
    await syncFederalElectedOffices();
  } catch (error) {
    console.error("[postgres] falha no sync federal elected offices:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

if (process.argv[1]?.endsWith("syncFederalElectedOffices.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void run();
}
