import "dotenv/config";
import { getPgPool, closePgPool } from "./postgres/client";

async function main() {
  const pool = getPgPool();
  const client = await pool.connect();

  try {
    // Count politicians with missing/avatar photos
    const missing = await client.query(
      `
        SELECT COUNT(*) as count
        FROM politicians
        WHERE photo_url IS NULL
          OR btrim(photo_url) = ''
          OR photo_url ILIKE 'https://ui-avatars.com/%'
          OR photo_url ILIKE 'data:image/svg+xml%'
      `
    );

    // Count politicians with valid photos
    const valid = await client.query(
      `
        SELECT COUNT(*) as count
        FROM politicians
        WHERE photo_url IS NOT NULL
          AND btrim(photo_url) != ''
          AND photo_url NOT ILIKE 'https://ui-avatars.com/%'
          AND photo_url NOT ILIKE 'data:image/svg+xml%'
      `
    );

    // Count total
    const total = await client.query(`SELECT COUNT(*) as count FROM politicians`);

    console.log("[photos] Status:", {
      totalPoliticians: total.rows[0]?.count,
      withPhotos: valid.rows[0]?.count,
      missingPhotos: missing.rows[0]?.count,
      percentage: Math.round((Number(valid.rows[0]?.count) / Number(total.rows[0]?.count)) * 100) + "%",
    });

    // Sample some TSE politicians
    const tseSample = await client.query(
      `
        SELECT id, slug, source, external_id, photo_url
        FROM politicians
        WHERE source LIKE 'tse_consulta_cand_%'
        LIMIT 5
      `
    );

    console.log("[photos] TSE Sample:", tseSample.rows.map(r => ({
      slug: r.slug,
      hasPhotoUrl: !!r.photo_url,
      isAvatar: r.photo_url?.includes('ui-avatars.com'),
    })));

  } finally {
    client.release();
    await closePgPool();
  }
}

main().catch(err => {
  console.error("[photos] Error:", err);
  process.exit(1);
});
