import "dotenv/config";
/**
 * Importa um CSV de remunerações de servidores obtido de fonte oficial.
 *
 * Uso: pnpm db:pg:import:remuneracao caminho/arquivo.csv --fonte=https://url-oficial
 *
 * Colunas obrigatórias (cabeçalho; separador ";" ou ","):
 *   periodo;esfera;orgao;nome;cargo;remuneracao_bruta;indenizacoes
 * periodo: AAAA-MM. esfera: executivo | legislativo | judiciario | ministerio_publico.
 * Valores: "46.366,19" ou "46366.19". Indenizações podem ficar em branco.
 *
 * Nenhum dado é inventado: sem arquivo real, a tabela continua vazia.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { parse } from "csv-parse/sync";
import { closePgPool, getPgPool } from "./client";
import { parseMoneyToCents, parsePeriod, SPHERES } from "../supersalary/parse";

const REQUIRED = ["periodo", "esfera", "orgao", "nome", "cargo", "remuneracao_bruta", "indenizacoes"] as const;

export interface RemunerationRow {
  period: string;
  sphere: string;
  organization: string;
  personName: string;
  roleTitle: string;
  grossCents: number;
  indemnityCents: number;
}

export function parseRemunerationCsv(content: string): RemunerationRow[] {
  const delimiter = content.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
  const records = parse(content, { columns: true, delimiter, skip_empty_lines: true, trim: true, bom: true }) as Record<string, string>[];
  if (records.length === 0) throw new Error("O arquivo não tem linhas de dados.");
  const headers = Object.keys(records[0]);
  const missing = REQUIRED.filter((column) => !headers.includes(column));
  if (missing.length > 0) throw new Error(`Colunas ausentes: ${missing.join(", ")}`);

  return records.map((record, index) => {
    const line = index + 2;
    const sphere = record.esfera;
    if (!(SPHERES as readonly string[]).includes(sphere)) throw new Error(`Linha ${line}: esfera inválida "${sphere}".`);
    if (!record.nome || !record.orgao) throw new Error(`Linha ${line}: nome e órgão são obrigatórios.`);
    try {
      return {
        period: parsePeriod(record.periodo),
        sphere,
        organization: record.orgao,
        personName: record.nome,
        roleTitle: record.cargo ?? "",
        grossCents: parseMoneyToCents(record.remuneracao_bruta),
        indemnityCents: parseMoneyToCents(record.indenizacoes ?? ""),
      };
    } catch (error) {
      throw new Error(`Linha ${line}: ${(error as Error).message}`);
    }
  });
}

async function run() {
  const [filePath, ...rest] = process.argv.slice(2);
  const sourceArg = rest.find((value) => value.startsWith("--fonte="));
  const sourceUrl = sourceArg?.slice("--fonte=".length) ?? "";
  if (!filePath || !/^https:\/\//.test(sourceUrl)) {
    throw new Error("Informe o arquivo e a URL oficial: pnpm db:pg:import:remuneracao arquivo.csv --fonte=https://...");
  }
  const content = fs.readFileSync(filePath, "utf8");
  const sourceSha256 = crypto.createHash("sha256").update(content).digest("hex");
  const rows = parseRemunerationCsv(content);

  const pool = getPgPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const row of rows) {
      await client.query(
        `INSERT INTO remuneration_records (period, sphere, organization, person_name, role_title, gross_cents, indemnity_cents, source_url, source_sha256)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (period, organization, person_name, role_title)
         DO UPDATE SET gross_cents = EXCLUDED.gross_cents, indemnity_cents = EXCLUDED.indemnity_cents,
                       source_url = EXCLUDED.source_url, source_sha256 = EXCLUDED.source_sha256, collected_at = now()`,
        [row.period, row.sphere, row.organization, row.personName, row.roleTitle, row.grossCents, row.indemnityCents, sourceUrl, sourceSha256],
      );
    }
    await client.query("COMMIT");
    console.log(`[remuneracao] ${rows.length} registros gravados. SHA-256 do arquivo: ${sourceSha256}`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await closePgPool();
  }
}

if (process.argv[1]?.includes("importRemuneration")) {
  run().catch((error) => {
    console.error("[remuneracao] falha na importação:", (error as Error).message);
    process.exitCode = 1;
  });
}
