import "dotenv/config";
import { readFile } from "node:fs/promises";
import { closePgPool, getPgPool } from "./client";
import { buildAvatarPhotoUrl } from "./avatarPhoto";

type NotableFigureSeed = {
  id: string;
  displayName: string;
  fullName?: string;
  officeTitle?: string;
  partyAcronym?: string;
  partyName?: string;
  currentStatus?: string;
  state?: string;
  region?: string;
  summary?: string;
  sourceUrl?: string;
};

type ImportRow = {
  slug: string;
  source: string;
  externalId: string;
  sourceHouse: string;
  displayName: string;
  fullName: string;
  officeTitle: string | null;
  partyAcronym: string | null;
  partyName: string | null;
  state: string | null;
  region: string | null;
  currentStatus: string | null;
  resumo: string | null;
  sourceUrl: string | null;
  photoUrl: string;
};

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function toOfficeTitle(value?: string) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

async function readSeed(): Promise<NotableFigureSeed[]> {
  const seedUrl = new URL("../data/notable_public_figures_seed.json", import.meta.url);
  const content = await readFile(seedUrl, "utf-8");
  const parsed = JSON.parse(content) as NotableFigureSeed[];

  if (!Array.isArray(parsed)) {
    throw new Error("Seed de figuras publicas invalido: JSON nao contem array.");
  }

  return parsed;
}

function mapRows(items: NotableFigureSeed[]): ImportRow[] {
  return items
    .filter((item) => Boolean(item?.id && item?.displayName))
    .map((item) => {
      const displayName = item.displayName.trim();
      const fullName = (item.fullName || displayName).trim();
      const stableId = item.id.trim();

      return {
        slug: `notable-${stableId}-${slugify(displayName)}`,
        source: "notable_seed",
        externalId: stableId,
        sourceHouse: "editorial",
        displayName,
        fullName,
        officeTitle: toOfficeTitle(item.officeTitle),
        partyAcronym: item.partyAcronym?.trim() || null,
        partyName: item.partyName?.trim() || null,
        state: item.state?.trim().slice(0, 2) || null,
        region: item.region?.trim() || null,
        currentStatus: item.currentStatus?.trim() || null,
        resumo: item.summary?.trim() || null,
        sourceUrl: item.sourceUrl?.trim() || null,
        photoUrl: buildAvatarPhotoUrl(displayName),
      };
    });
}

async function upsertRows(rows: ImportRow[]) {
  if (rows.length === 0) {
    return { insertedOrUpdated: 0 };
  }

  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    for (const row of rows) {
      await client.query(
        `
          INSERT INTO politicians (
            slug,
            source,
            external_id,
            source_house,
            display_name,
            full_name,
            office_title,
            party_acronym,
            party_name,
            state,
            region,
            current_status,
            resumo,
            source_url,
            photo_url,
            updated_at
          )
          VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now()
          )
          ON CONFLICT (slug)
          DO UPDATE SET
            source = EXCLUDED.source,
            external_id = EXCLUDED.external_id,
            source_house = EXCLUDED.source_house,
            display_name = EXCLUDED.display_name,
            full_name = EXCLUDED.full_name,
            office_title = EXCLUDED.office_title,
            party_acronym = EXCLUDED.party_acronym,
            party_name = EXCLUDED.party_name,
            state = EXCLUDED.state,
            region = EXCLUDED.region,
            current_status = EXCLUDED.current_status,
            resumo = EXCLUDED.resumo,
            source_url = EXCLUDED.source_url,
            photo_url = CASE
              WHEN politicians.photo_url IS NULL
                OR politicians.photo_url ILIKE 'https://ui-avatars.com/%'
                OR politicians.photo_url ILIKE 'data:image/svg+xml%'
              THEN EXCLUDED.photo_url
              ELSE politicians.photo_url
            END,
            updated_at = now()
        `,
        [
          row.slug,
          row.source,
          row.externalId,
          row.sourceHouse,
          row.displayName,
          row.fullName,
          row.officeTitle,
          row.partyAcronym,
          row.partyName,
          row.state,
          row.region,
          row.currentStatus,
          row.resumo,
          row.sourceUrl,
          row.photoUrl,
        ],
      );
    }

    await client.query("COMMIT");
    return { insertedOrUpdated: rows.length };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function run() {
  try {
    const items = await readSeed();
    const rows = mapRows(items);

    const uniqueBySlug = new Map<string, ImportRow>();
    for (const row of rows) {
      uniqueBySlug.set(row.slug, row);
    }

    const result = await upsertRows([...uniqueBySlug.values()]);

    console.log("[postgres] importacao de figuras publicas concluida", {
      seedItems: items.length,
      upserted: result.insertedOrUpdated,
    });
  } catch (error) {
    console.error("[postgres] falha na importacao de figuras publicas:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

void run();
