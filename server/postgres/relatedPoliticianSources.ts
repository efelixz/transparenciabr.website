import { getPgPool } from "./client";
import type { PoliticianDetailSynthesisRow } from "./politicianDetailSynthesis";

type RelatedPoliticianRow = PoliticianDetailSynthesisRow & {
  id: number;
};

const SQL_TRANSLITERATION_FROM =
  "ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ";
const SQL_TRANSLITERATION_TO = "AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn";

function normalizedSql(expression: string) {
  return `regexp_replace(translate(lower(coalesce(${expression}, '')), '${SQL_TRANSLITERATION_FROM}', '${SQL_TRANSLITERATION_TO}'), '[^a-z0-9]+', '', 'g')`;
}

function samePersonSql(leftAlias: string, rightAlias: string) {
  return `(
    ${normalizedSql(`coalesce(${leftAlias}.full_name, ${leftAlias}.display_name, '')`)} = ${normalizedSql(`coalesce(${rightAlias}.full_name, ${rightAlias}.display_name, '')`)}
    OR (
      ${normalizedSql(`coalesce(${leftAlias}.display_name, '')`)} <> ''
      AND ${normalizedSql(`coalesce(${leftAlias}.display_name, '')`)} = ${normalizedSql(`coalesce(${rightAlias}.display_name, '')`)}
    )
  )`;
}

function officePrioritySql(alias: string) {
  return `CASE ${normalizedSql(`${alias}.office_title`)}
    WHEN 'presidente' THEN 0
    WHEN 'vicepresidente' THEN 1
    WHEN 'governador' THEN 2
    WHEN 'senador' THEN 3
    WHEN 'ministro' THEN 4
    WHEN 'ministra' THEN 4
    WHEN 'deputadofederal' THEN 5
    WHEN 'deputadoestadual' THEN 6
    ELSE 9
  END`;
}

function sourcePrioritySql(alias: string) {
  return `CASE
    WHEN ${alias}.source = 'notable_seed' THEN 0
    WHEN ${alias}.source = 'camara_api' THEN 1
    WHEN ${alias}.source = 'senado_api' THEN 2
    WHEN ${alias}.source = 'tse_consulta_cand_2022' THEN 3
    WHEN ${alias}.source = 'tse_consulta_cand_2024' THEN 4
    ELSE 5
  END`;
}

export async function getRelatedPoliticianSourcesById(politicianId: number): Promise<RelatedPoliticianRow[]> {
  const pool = getPgPool();
  const targetResult = await pool.query<{
    id: number;
    full_name: string | null;
    display_name: string | null;
    office_title: string | null;
    source: string | null;
  }>(
    `
      SELECT id, full_name, display_name, office_title, source
      FROM politicians
      WHERE id = $1
      LIMIT 1
    `,
    [politicianId],
  );

  const target = targetResult.rows[0];
  if (!target) {
    return [];
  }

  const result = await pool.query<RelatedPoliticianRow>(
    `
      SELECT
        id,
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
        electoral_state,
        photo_url,
        email,
        website,
        current_status,
        source_url,
        score_risco,
        nivel_risco,
        ideologia,
        resumo,
        social_profiles_json,
        latest_news_json,
        detail_json,
        updated_at
      FROM politicians
      WHERE id = $1
         OR ${normalizedSql("coalesce(full_name, display_name, '')")} IN (
           ${normalizedSql("$2")},
           ${normalizedSql("$3")}
         )
         OR ${normalizedSql("coalesce(display_name, '')")} IN (
           ${normalizedSql("$2")},
           ${normalizedSql("$3")}
         )
      ORDER BY
        ${sourcePrioritySql("politicians")} ASC,
        ${officePrioritySql("politicians")} ASC,
        updated_at DESC NULLS LAST,
        slug ASC
    `,
    [politicianId, target.full_name ?? "", target.display_name ?? ""],
  );

  return result.rows;
}
