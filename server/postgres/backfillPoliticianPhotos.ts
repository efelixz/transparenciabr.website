import "dotenv/config";
import { closePgPool, getPgPool } from "./client";
import { buildAvatarPhotoUrl } from "./avatarPhoto";
import { resolveOfficialPoliticianPhoto } from "./officialPhotoResolver";
import { fetchWikipediaPhotoByName } from "./wikipediaPhoto";

type MissingPhotoRow = {
  id: number;
  source: string | null;
  external_id: string | null;
  source_url: string | null;
  office_title: string | null;
  display_name: string | null;
  full_name: string | null;
  slug: string;
};

function parseTseCandidateContext(row: MissingPhotoRow) {
  if (!row.source || !row.source.startsWith("tse_consulta_cand_")) {
    return null;
  }

  const yearMatch = row.source.match(/tse_consulta_cand_(\d{4})$/);
  if (!yearMatch) {
    return null;
  }

  const externalId = (row.external_id || "").trim();
  if (!externalId) {
    return null;
  }

  const fragment = (row.source_url || "").split("#")[1] || "";
  const [electionCode, sgUe, cargoCode] = fragment.split("-");
  if (!electionCode || !sgUe) {
    return null;
  }

  return {
    year: Number(yearMatch[1]),
    electionCode,
    sgUe,
    cargoCode,
    candidateId: externalId,
  };
}

async function run() {
  const pool = getPgPool();
  const client = await pool.connect();

  let updated = 0;
  let lastId = 0;
  const batchSize = 1000;

  try {
    const missingPhotoPredicate = `
      photo_url IS NULL
      OR btrim(photo_url) = ''
      OR photo_url ILIKE 'https://ui-avatars.com/%'
      OR photo_url ILIKE 'data:image/svg+xml%'
    `;

    const before = await client.query<{ total: string }>(
      `
        SELECT COUNT(*)::text as total
        FROM politicians
        WHERE ${missingPhotoPredicate}
      `,
    );

    const missingBefore = Number(before.rows[0]?.total || 0);

    while (true) {
      const rowsResult = await client.query<MissingPhotoRow>(
        `
          SELECT id, source, external_id, source_url, display_name, full_name, slug
               , office_title
          FROM politicians
          WHERE (${missingPhotoPredicate})
            AND id > $1
          ORDER BY id ASC
          LIMIT $2
        `,
        [lastId, batchSize],
      );

      const rows = rowsResult.rows;
      if (rows.length === 0) {
        break;
      }

      const ids = rows.map((row) => row.id);
      const urls: string[] = [];

      for (const row of rows) {
        let photoUrl: string | null = null;
        const tseContext = parseTseCandidateContext(row);
        const officialPhoto = await resolveOfficialPoliticianPhoto({
          sourceHouse: row.source === "camara_api" ? "camara" : row.source === "senado_api" ? "senado" : row.source?.startsWith("tse_consulta_cand_") ? "tse" : null,
          source: row.source,
          sourceUrl: row.source_url,
          externalId: row.external_id,
          officeTitle: row.office_title,
          displayName: row.display_name,
          fullName: row.full_name,
          sourceIdentifiers: null,
        });

        if (officialPhoto) {
          photoUrl = officialPhoto;
        }

        if (!photoUrl) {
          const label = row.full_name || row.display_name || row.slug;
          const isTseRecord = Boolean(tseContext);
          const shouldTryWikipedia = !isTseRecord || row.source === "tse_consulta_cand_2022";
          photoUrl = shouldTryWikipedia
            ? (await fetchWikipediaPhotoByName(label)) ?? buildAvatarPhotoUrl(label)
            : buildAvatarPhotoUrl(label);
        }

        urls.push(photoUrl);
      }

      await client.query(
        `
          UPDATE politicians p
          SET photo_url = u.photo_url,
              updated_at = now()
          FROM (
            SELECT
              UNNEST($1::bigint[]) AS id,
              UNNEST($2::text[]) AS photo_url
          ) u
          WHERE p.id = u.id
        `,
        [ids, urls],
      );

      updated += rows.length;
      lastId = rows[rows.length - 1]?.id ?? lastId;
    }

    const after = await client.query<{ total: string }>(
      `
        SELECT COUNT(*)::text as total
        FROM politicians
        WHERE ${missingPhotoPredicate}
      `,
    );

    const missingAfter = Number(after.rows[0]?.total || 0);

    console.log("[postgres] backfill de fotos concluido", {
      missingBefore,
      updated,
      missingAfter,
    });
  } catch (error) {
    console.error("[postgres] falha no backfill de fotos:", error);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePgPool();
  }
}

void run();
