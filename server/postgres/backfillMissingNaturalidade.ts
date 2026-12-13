import "dotenv/config";
import axios from "axios";
import { cappedAxiosConfig } from "../security/safeUrl";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";
import { resolveSourceGovernance } from "./sourceGovernance";
import { StructuredDataSources, type SourceAttempt } from "../dossier/dossier-sources";

type PoliticianRow = {
  id: number;
  slug: string;
  source: string | null;
  source_house: string | null;
  source_url: string | null;
  external_id: string | null;
  display_name: string | null;
  full_name: string | null;
  office_title: string | null;
};

const HTTP = axios.create({
  timeout: 20000,
  ...cappedAxiosConfig(10 * 1024 * 1024),
  headers: {
    "User-Agent": "TransBrasil/1.0 (dados-publicos)",
  },
});

function toStringValue(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized : null;
}

function normalizeNaturalidade(value: string | null | undefined, uf?: string | null | undefined) {
  const city = toStringValue(value);
  const state = toStringValue(uf)?.toUpperCase();
  if (!city) {
    return null;
  }
  if (state && !city.toUpperCase().endsWith(` - ${state}`)) {
    return `${city} - ${state}`;
  }
  return city;
}

async function fetchCamaraNaturalidade(externalId: string) {
  const response = await HTTP.get(`https://www.camara.leg.br/deputados/${externalId}`);
  const html = String(response.data);
  const naturalidadeMatch = html.match(/<li><span>\s*Naturalidade:\s*<\/span>\s*([^<]+)<\/li>/i);
  const birthMatch = html.match(/<li><span>\s*Data de Nascimento:\s*<\/span>\s*([^<]+)<\/li>/i);

  return {
    naturalidade: normalizeNaturalidade(naturalidadeMatch?.[1]),
    nascimentoData: toStringValue(birthMatch?.[1]),
    sourceUrl: `https://www.camara.leg.br/deputados/${externalId}`,
  };
}

async function fetchSenadoNaturalidade(externalId: string) {
  const response = await HTTP.get(`https://legis.senado.leg.br/dadosabertos/senador/${externalId}`);
  const detail = response.data?.DetalheParlamentar?.Parlamentar;
  const basic = detail?.DadosBasicosParlamentar ?? {};
  const identificacao = detail?.IdentificacaoParlamentar ?? {};

  return {
    naturalidade: normalizeNaturalidade(basic?.Naturalidade, basic?.UfNaturalidade),
    nascimentoData: toStringValue(basic?.DataNascimento),
    sourceUrl:
      toStringValue(identificacao?.UrlPaginaParlamentar) ??
      `https://legis.senado.leg.br/dadosabertos/senador/${externalId}`,
  };
}

function pickStructuredAttempt(attempts: SourceAttempt[]) {
  return attempts.find((attempt) => attempt.field === "naturalidade" && attempt.found && toStringValue(attempt.value));
}

async function saveAttempt(row: PoliticianRow, attemptStatus: "success" | "failed", sourceName: string, sourceUrl: string | null, errorMessage: string | null) {
  const pool = getPgPool();
  await pool.query(
    `
      INSERT INTO politician_field_attempts (
        politician_id,
        field_key,
        attempt_status,
        source_name,
        source_url,
        error_message,
        attempted_at
      )
      VALUES ($1, 'naturalidade', $2, $3, $4, $5, now())
    `,
    [row.id, attemptStatus, sourceName, sourceUrl, errorMessage],
  );
}

async function saveFieldValue(row: PoliticianRow, fieldValue: unknown, source: Awaited<ReturnType<typeof resolveSourceGovernance>>, sourceUrl: string | null) {
  const pool = getPgPool();
  await pool.query(
    `
      INSERT INTO politician_field_values (
        politician_id,
        field_key,
        field_value_json,
        source_id,
        source_name,
        source_url,
        source_type,
        source_tier,
        source_weight,
        source_priority,
        conflict_status,
        is_verified,
        confidence_score,
        collected_at,
        updated_at,
        value_hash
      )
      VALUES (
        $1, 'naturalidade', $2::jsonb, $3, $4, $5, $6, $7, $8, $9, 'none', $10, $11, now(), now(), md5($2::text)
      )
      ON CONFLICT (politician_id, field_key, source_url) DO UPDATE SET
        field_value_json = EXCLUDED.field_value_json,
        source_id = EXCLUDED.source_id,
        source_name = EXCLUDED.source_name,
        source_type = EXCLUDED.source_type,
        source_tier = EXCLUDED.source_tier,
        source_weight = EXCLUDED.source_weight,
        source_priority = EXCLUDED.source_priority,
        is_verified = EXCLUDED.is_verified,
        confidence_score = EXCLUDED.confidence_score,
        updated_at = now(),
        value_hash = EXCLUDED.value_hash
    `,
    [
      row.id,
      JSON.stringify(fieldValue),
      source.sourceId,
      source.sourceName,
      sourceUrl,
      source.sourceType,
      source.sourceTier,
      source.reliabilityWeight,
      source.sourceTier === "A" ? 10 : source.sourceTier === "B" ? 20 : source.sourceTier === "C" ? 30 : 40,
      source.sourceTier === "A" || source.sourceTier === "B",
      Math.min(0.96, 0.55 + source.reliabilityWeight * 0.35),
    ],
  );
}

async function resolveNaturalidade(row: PoliticianRow) {
  const label = row.full_name || row.display_name || "";

  if (row.source === "camara_api" && row.external_id) {
    const official = await fetchCamaraNaturalidade(row.external_id);
    if (official.naturalidade) {
      const governance = await resolveSourceGovernance({
        source: "camara_api",
        sourceHouse: row.source_house,
        sourceUrl: official.sourceUrl,
      });
      return {
        fieldValue: official.naturalidade,
        sourceName: governance.sourceName,
        sourceUrl: official.sourceUrl,
        governance,
      };
    }
  }

  if (row.source === "senado_api" && row.external_id) {
    const official = await fetchSenadoNaturalidade(row.external_id);
    if (official.naturalidade) {
      const governance = await resolveSourceGovernance({
        source: "senado_api",
        sourceHouse: row.source_house,
        sourceUrl: official.sourceUrl,
      });
      return {
        fieldValue: official.naturalidade,
        sourceName: governance.sourceName,
        sourceUrl: official.sourceUrl,
        governance,
      };
    }
  }

  if (!label.trim()) {
    return null;
  }

  const attempts = [
    ...(await StructuredDataSources.searchWikidata(label)),
    ...(await StructuredDataSources.searchWikipedia(label)),
  ];
  const picked = pickStructuredAttempt(attempts);
  if (!picked) {
    return null;
  }

  const governance = await resolveSourceGovernance({
    source: picked.source,
    sourceUrl: picked.sourceUrl,
  });

  return {
    fieldValue: toStringValue(picked.value),
    sourceName: governance.sourceName,
    sourceUrl: picked.sourceUrl ?? governance.sourceUrl,
    governance,
  };
}

async function run() {
  const pool = getPgPool();
  const startId = Number(process.env.NATURALIDADE_BACKFILL_START_ID || 0);
  const endId = Number(process.env.NATURALIDADE_BACKFILL_END_ID || 0);
  const batchSize = Math.min(Math.max(Number(process.env.NATURALIDADE_BACKFILL_BATCH_SIZE || 200), 25), 1000);

  let processed = 0;
  let saved = 0;
  let failed = 0;
  let cursorId = startId > 0 ? startId - 1 : 0;

  try {
    while (true) {
      const params: unknown[] = [cursorId];
      let extraWhere = "";

      if (endId > 0) {
        params.push(endId);
        extraWhere += ` AND p.id <= $${params.length}`;
      }

      params.push(batchSize);

      const result = await pool.query<PoliticianRow>(
        `
          SELECT
            p.id,
            p.slug,
            p.source,
            p.source_house,
            p.source_url,
            p.external_id,
            p.display_name,
            p.full_name,
            p.office_title
          FROM politicians p
          LEFT JOIN politician_field_values pfv
            ON pfv.politician_id = p.id
           AND pfv.field_key = 'naturalidade'
          WHERE p.id > $1
            ${extraWhere}
            AND pfv.id IS NULL
          ORDER BY p.id ASC
          LIMIT $${params.length}
        `,
        params,
      );

      if (result.rows.length === 0) {
        break;
      }

      for (const row of result.rows) {
        cursorId = row.id;
        processed += 1;

        try {
          const resolved = await resolveNaturalidade(row);
          if (resolved?.fieldValue) {
            await saveFieldValue(row, resolved.fieldValue, resolved.governance, resolved.sourceUrl);
            await saveAttempt(row, "success", resolved.sourceName, resolved.sourceUrl, null);
            saved += 1;
          } else {
            await saveAttempt(
              row,
              "failed",
              row.source_house ?? row.source ?? "base_integrada",
              row.source_url,
              "Naturalidade nao localizada nas fontes conectadas desta rodada.",
            );
          }
        } catch (error) {
          failed += 1;
          await saveAttempt(
            row,
            "failed",
            row.source_house ?? row.source ?? "base_integrada",
            row.source_url,
            error instanceof Error ? error.message : "Falha ao resolver naturalidade",
          );
        }

        if (processed % 100 === 0) {
          console.log("[naturalidade-backfill] progresso", { processed, saved, failed, cursorId });
        }
      }
    }

    await bumpCacheNamespaceVersion("politicians");
    console.log("[naturalidade-backfill] concluido", { processed, saved, failed });
  } catch (error) {
    console.error("[naturalidade-backfill] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
