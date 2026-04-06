import "dotenv/config";
import axios from "axios";
import AdmZip from "adm-zip";
import { closePgPool, getPgPool } from "./client";
import { closeRedisClient, bumpCacheNamespaceVersion } from "../cache/redis";

type TargetPolitician = {
  id: number;
  external_id: string;
};

type TseBioRecord = {
  externalId: string;
  email: string | null;
  birthState: string | null;
  birthDate: string | null;
  occupation: string | null;
};

const TSE_2024_URL = "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2024.zip";

function normalizeNullable(value: string | undefined | null) {
  const normalized = (value || "").trim();
  if (
    !normalized ||
    normalized === "#NULO" ||
    normalized === "-1" ||
    normalized === "-4" ||
    normalized === "NÃƒO DIVULGÃVEL"
  ) {
    return null;
  }
  return normalized;
}

function normalizeEmail(value: string | undefined | null) {
  const normalized = normalizeNullable(value);
  if (!normalized) {
    return null;
  }
  if (!normalized.includes("@")) {
    return null;
  }
  if (normalized.toUpperCase().includes("DIVULG")) {
    return null;
  }
  return normalized;
}

function splitCsvLine(line: string) {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ";" && !inQuotes) {
      fields.push(current);
      current = "";
      continue;
    }

    current += ch;
  }

  fields.push(current);
  return fields;
}

async function downloadZipBuffer() {
  const response = await axios.get<ArrayBuffer>(TSE_2024_URL, {
    responseType: "arraybuffer",
    timeout: 300000,
    headers: {
      "User-Agent": "TransBrasil/1.0",
      Accept: "application/zip, application/octet-stream",
    },
    maxContentLength: 250 * 1024 * 1024,
  });

  return Buffer.from(response.data);
}

async function loadTargetExternalIds(startId: number, endId: number) {
  const pool = getPgPool();
  const result = await pool.query<TargetPolitician>(
    `
      SELECT id, external_id
      FROM politicians
      WHERE source = 'tse_consulta_cand_2024'
        AND external_id IS NOT NULL
        AND ($1::int = 0 OR id >= $1)
        AND ($2::int = 0 OR id <= $2)
      ORDER BY id ASC
    `,
    [startId, endId],
  );

  return result.rows;
}

function buildWorkSection(occupation: string, sourceUrl: string | null) {
  return {
    status: "available",
    resumo: "Ocupacao declarada na candidatura integrada do TSE 2024.",
    itens: [
      {
        label: "Ocupacao declarada ao TSE",
        value: occupation,
        descricao: "Informacao biografica declarada no registro eleitoral de 2024.",
        url: sourceUrl,
        origemDados: "TSE 2024",
        confiabilidade: "alta",
      },
    ],
  };
}

async function run() {
  const pool = getPgPool();
  const startId = Number(process.env.TSE_2024_BIO_START_ID || 0);
  const endId = Number(process.env.TSE_2024_BIO_END_ID || 0);
  const batchSize = Math.min(Math.max(Number(process.env.TSE_2024_BIO_BATCH_SIZE || 500), 50), 2000);
  let updated = 0;

  try {
    const targets = await loadTargetExternalIds(startId, endId);
    const targetIds = new Set(targets.map((row) => row.external_id));
    if (targetIds.size === 0) {
      console.log("[tse-2024-bio] nenhum politico alvo encontrado", { startId, endId });
      return;
    }

    const zipBuffer = await downloadZipBuffer();
    const zip = new AdmZip(zipBuffer);
    const entries = zip.getEntries().filter((entry) => /^consulta_cand_2024_[A-Z]{2}\.csv$/i.test(entry.entryName));
    const records = new Map<string, TseBioRecord>();

    for (const entry of entries) {
      const content = entry.getData().toString("latin1");
      const lines = content.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) {
        continue;
      }

      const header = splitCsvLine(lines[0]);
      const index: Record<string, number> = Object.fromEntries(
        header.map((field, i) => [field.replace(/^"|"$/g, ""), i]),
      );

      const required = ["SQ_CANDIDATO", "DS_EMAIL", "SG_UF_NASCIMENTO", "DT_NASCIMENTO", "DS_OCUPACAO"];
      if (!required.every((field) => Number.isInteger(index[field]))) {
        continue;
      }

      for (let i = 1; i < lines.length; i += 1) {
        const columns = splitCsvLine(lines[i]);
        const externalId = normalizeNullable(columns[index.SQ_CANDIDATO]);
        if (!externalId || !targetIds.has(externalId)) {
          continue;
        }

        records.set(externalId, {
          externalId,
          email: normalizeEmail(columns[index.DS_EMAIL]),
          birthState: normalizeNullable(columns[index.SG_UF_NASCIMENTO]),
          birthDate: normalizeNullable(columns[index.DT_NASCIMENTO]),
          occupation: normalizeNullable(columns[index.DS_OCUPACAO]),
        });
      }
    }

    const matched = [...records.values()];
    for (let i = 0; i < matched.length; i += batchSize) {
      const chunk = matched.slice(i, i + batchSize);
      const values: unknown[] = [];
      const tuples: string[] = [];

      for (const row of chunk) {
        const base = values.length;
        values.push(row.externalId, row.email, row.birthState, row.birthDate, row.occupation);
        tuples.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`);
      }

      await pool.query(
        `
          UPDATE politicians p
          SET
            email = COALESCE(NULLIF(p.email, ''), v.email),
            detail_json = jsonb_strip_nulls(
              COALESCE(p.detail_json, '{}'::jsonb)
              || CASE
                  WHEN v.birth_date IS NOT NULL THEN jsonb_build_object('dataNascimento', v.birth_date)
                  ELSE '{}'::jsonb
                 END
              || CASE
                  WHEN v.birth_state IS NOT NULL THEN jsonb_build_object(
                    'estadoNascimento', v.birth_state,
                    'naturalidade', v.birth_state
                  )
                  ELSE '{}'::jsonb
                 END
              || CASE
                  WHEN v.occupation IS NOT NULL THEN jsonb_build_object(
                    'historicoDeTrabalho',
                    jsonb_build_object(
                      'status', 'available',
                      'resumo', 'Ocupacao declarada na candidatura integrada do TSE 2024.',
                      'itens', jsonb_build_array(
                        jsonb_build_object(
                          'label', 'Ocupacao declarada ao TSE',
                          'value', v.occupation,
                          'descricao', 'Informacao biografica declarada no registro eleitoral de 2024.',
                          'url', p.source_url,
                          'origemDados', 'TSE 2024',
                          'confiabilidade', 'alta'
                        )
                      )
                    )
                  )
                  ELSE '{}'::jsonb
                 END
            ),
            updated_at = now()
          FROM (
            VALUES ${tuples.join(",")}
          ) AS v(external_id, email, birth_state, birth_date, occupation)
          WHERE p.source = 'tse_consulta_cand_2024'
            AND p.external_id = v.external_id
        `,
        values,
      );

      updated += chunk.length;
      if (updated % 1000 === 0) {
        console.log("[tse-2024-bio] progresso", { updated, totalMatched: matched.length });
      }
    }

    await bumpCacheNamespaceVersion("politicians");
    console.log("[tse-2024-bio] concluido", {
      targets: targetIds.size,
      matched: records.size,
      updated,
      startId,
      endId,
    });
  } catch (error) {
    console.error("[tse-2024-bio] erro fatal:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
