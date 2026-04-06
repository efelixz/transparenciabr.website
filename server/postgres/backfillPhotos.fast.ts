import "dotenv/config";
import { closePgPool, getPgPool } from "./client";
import { buildAvatarPhotoUrl } from "./avatarPhoto";
import { resolveOfficialPoliticianPhoto } from "./officialPhotoResolver";
import { fetchWikipediaPhotoByName } from "./wikipediaPhoto";

type Row = {
  id: number;
  slug: string;
  source: string | null;
  external_id: string | null;
  source_url: string | null;
  display_name: string | null;
  full_name: string | null;
};

function parseTseContext(row: Row) {
  if (!row.source?.startsWith("tse_consulta_cand_")) return null;
  const yearMatch = row.source.match(/tse_consulta_cand_(\d{4})$/);
  if (!yearMatch || !row.external_id?.trim()) return null;

  const fragment = (row.source_url || "").split("#")[1] || "";
  const [electionCode, sgUe, cargoCode] = fragment.split("-");
  if (!electionCode || !sgUe) return null;

  return {
    year: Number(yearMatch[1]),
    electionCode,
    sgUe,
    cargoCode,
    candidateId: row.external_id.trim(),
  };
}

async function updateBatch(client: any, ids: number[], urls: string[]) {
  if (ids.length === 0) return;
  await client.query(
    `UPDATE politicians SET photo_url = u.photo_url, updated_at = now()
     FROM (SELECT UNNEST($1::bigint[]) AS id, UNNEST($2::text[]) AS photo_url) u
     WHERE politicians.id = u.id`,
    [ids, urls],
  );
}

async function main() {
  const pool = getPgPool();
  const client = await pool.connect();
  let updated = 0;
  let processed = 0;

  try {
    const predicate = `photo_url IS NULL OR photo_url ILIKE 'https://ui-avatars.com/%' OR photo_url ILIKE 'data:image/svg+xml%'`;
    
    const before = await client.query(
      `SELECT COUNT(*)::text as total FROM politicians WHERE ${predicate}`,
    );
    const missingBefore = Number(before.rows[0]?.total || 0);
    console.log(`[backfill] Iniciando: ${missingBefore} políticos sem foto`);

    // Process in batches with parallel TSE lookups
    let lastId = 0;
    const batchSize = 100;
    const parallelism = 10; // Process 10 concurrent requests

    while (true) {
      const rowsResult = await client.query<Row>(
        `SELECT id, slug, source, external_id, source_url, display_name, full_name
         FROM politicians
         WHERE (${predicate}) AND id > $1
         ORDER BY id ASC LIMIT $2`,
        [lastId, batchSize],
      );

      if (rowsResult.rows.length === 0) break;

      const rows = rowsResult.rows;
      const ids: number[] = [];
      const urls: string[] = [];

      // Process with parallelism
      for (let i = 0; i < rows.length; i += parallelism) {
        const chunk = rows.slice(i, i + parallelism);
        const promises = chunk.map(async (row) => {
          let photoUrl: string | null = null;
          const tseCtx = parseTseContext(row);
          const officialPhoto = await resolveOfficialPoliticianPhoto({
            sourceHouse: row.source?.includes("camara") ? "camara" : row.source?.includes("senado") ? "senado" : row.source?.startsWith("tse_consulta_cand_") ? "tse" : null,
            source: row.source,
            sourceUrl: row.source_url,
            externalId: row.external_id,
            officeTitle: null,
            displayName: row.display_name,
            fullName: row.full_name,
            sourceIdentifiers: null,
          });

          if (officialPhoto) {
            photoUrl = officialPhoto;
          }

          if (!photoUrl) {
            const label = row.full_name || row.display_name || row.slug;
            photoUrl = tseCtx
              ? buildAvatarPhotoUrl(label)
              : (await fetchWikipediaPhotoByName(label)) ?? buildAvatarPhotoUrl(label);
          }

          return { id: row.id, photoUrl };
        });

        const results = await Promise.all(promises);
        for (const result of results) {
          ids.push(result.id);
          urls.push(result.photoUrl);
        }
      }

      await updateBatch(client, ids, urls);
      updated += rows.length;
      processed += rows.length;
      lastId = rows[rows.length - 1]?.id ?? lastId;

      if (processed % 1000 === 0) {
        console.log(`[backfill] Processados: ${processed}/${missingBefore}`);
      }
    }

    const after = await client.query(
      `SELECT COUNT(*)::text as total FROM politicians WHERE ${predicate}`,
    );
    const missingAfter = Number(after.rows[0]?.total || 0);

    console.log(`[backfill] Concluído! Resultado:`, {
      missingBefore,
      updated,
      missingAfter,
    });
  } catch (error) {
    console.error("[backfill] Erro:", error);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePgPool();
  }
}

main();
