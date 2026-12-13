/**
 * Lista 5, item 17 — relatório de importação.
 *
 * Modelo único para todo importador registrar o que fez: linhas lidas,
 * inseridas, atualizadas e rejeitadas, duração e desfecho. Hoje cada
 * importador grava um JSON solto em sync_state com formato próprio; este
 * módulo é o registro consultável (tabela import_reports, rota admin em
 * ./routes.ts) para responder "a coleta de ontem rodou? quantas linhas
 * rejeitou?" sem ler log de container.
 *
 * Ligado nos importadores do ciclo automático (server/postgres/
 * autoSync.ts: políticos, executivo, cargos, legislativo, votos, PNCP).
 * Importadores manuais (TSE, CGU, DataJud...) adotam na manutenção de
 * cada um, ex.:
 *
 *   const repo = createPgImportReportRepository((sql, p) => pool.query(sql, p));
 *   await withImportReport(repo, "tse:doacoes:2024", async () => {
 *     ...importa...
 *     return { rowsRead, rowsInserted, rowsUpdated, rowsRejected };
 *   });
 *
 * Falha ao gravar o relatório nunca derruba a importação (o dado importa
 * mais que o recibo), mas é devolvida em `reportError` para quem chama
 * logar. Erro da importação em si é registrado com código sanitizado —
 * nunca a mensagem crua, que pode conter URL/credencial de provedor.
 */

export type ImportStatus = "ok" | "partial" | "error";

export type ImportCounts = {
  rowsRead: number;
  rowsInserted: number;
  rowsUpdated: number;
  rowsRejected: number;
};

export type ImportReport = ImportCounts & {
  id?: number;
  importer: string;
  status: ImportStatus;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  /** Código curto e sanitizado (ex.: "ECONNRESET", "http_503"); nunca mensagem crua. */
  errorCode: string | null;
  /** Metadados não sensíveis do importador (ano, UF, fonte pública). */
  details: Record<string, string | number | boolean | null>;
};

export interface ImportReportRepository {
  record(report: ImportReport): Promise<void>;
  list(options: { limit: number; importer?: string }): Promise<ImportReport[]>;
}

const IMPORTER_PATTERN = /^[a-z0-9][a-z0-9:_-]{1,80}$/i;

function nonNegativeInt(value: unknown, field: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`relatório de importação: ${field} deve ser inteiro >= 0`);
  }
  return Math.floor(parsed);
}

/** Valida/normaliza um relatório antes de gravar. Lança em entrada inválida. */
export function normalizeImportReport(input: ImportReport): ImportReport {
  if (!IMPORTER_PATTERN.test(input.importer ?? "")) {
    throw new Error("relatório de importação: importer inválido (use slug tipo 'tse:doacoes:2024')");
  }
  if (!["ok", "partial", "error"].includes(input.status)) {
    throw new Error("relatório de importação: status deve ser ok|partial|error");
  }
  const startedAt = new Date(input.startedAt);
  const finishedAt = new Date(input.finishedAt);
  if (Number.isNaN(startedAt.getTime()) || Number.isNaN(finishedAt.getTime())) {
    throw new Error("relatório de importação: startedAt/finishedAt inválidos");
  }
  if (finishedAt < startedAt) {
    throw new Error("relatório de importação: finishedAt anterior a startedAt");
  }
  const details: ImportReport["details"] = {};
  for (const [key, value] of Object.entries(input.details ?? {})) {
    if (/pass|secret|token|key|url|cpf|email/i.test(key)) continue; // nunca gravar sensível
    if (typeof value === "string") details[key] = value.slice(0, 200);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      details[key] = value;
    }
  }
  return {
    ...(input.id ? { id: input.id } : {}),
    importer: input.importer,
    status: input.status,
    rowsRead: nonNegativeInt(input.rowsRead, "rowsRead"),
    rowsInserted: nonNegativeInt(input.rowsInserted, "rowsInserted"),
    rowsUpdated: nonNegativeInt(input.rowsUpdated, "rowsUpdated"),
    rowsRejected: nonNegativeInt(input.rowsRejected, "rowsRejected"),
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: nonNegativeInt(input.durationMs, "durationMs"),
    errorCode: input.errorCode ? String(input.errorCode).slice(0, 60).replace(/[^\w.-]/g, "_") : null,
    details,
  };
}

/** Extrai só um código seguro do erro; a mensagem crua não é registrada. */
export function sanitizeErrorCode(error: unknown): string {
  const code = (error as { code?: unknown })?.code;
  if (typeof code === "string" && code) return code.slice(0, 60);
  const name = (error as { name?: unknown })?.name;
  return typeof name === "string" && name ? name.slice(0, 60) : "erro_desconhecido";
}

/**
 * Roda a importação cronometrando e registrando o relatório ao final —
 * inclusive quando ela lança (status "error", contagens zeradas ou as
 * parciais que o importador anexar em `error.counts`). O erro original é
 * relançado: registrar não esconde falha.
 */
export async function withImportReport<T extends ImportCounts>(
  repo: ImportReportRepository,
  importer: string,
  run: () => Promise<T>,
  options: {
    details?: ImportReport["details"];
    now?: () => Date;
    onReportError?: (error: unknown) => void;
  } = {},
): Promise<T> {
  const now = options.now ?? (() => new Date());
  const startedAt = now();
  const startedMono = process.hrtime.bigint();
  const finish = async (status: ImportStatus, counts: ImportCounts, errorCode: string | null) => {
    const finishedAt = now();
    try {
      await repo.record(
        normalizeImportReport({
          importer,
          status,
          ...counts,
          startedAt: startedAt.toISOString(),
          finishedAt: finishedAt.toISOString(),
          durationMs: Math.round(Number(process.hrtime.bigint() - startedMono) / 1e6),
          errorCode,
          details: options.details ?? {},
        }),
      );
    } catch (reportError) {
      options.onReportError?.(reportError);
    }
  };

  try {
    const counts = await run();
    const status: ImportStatus = counts.rowsRejected > 0 ? "partial" : "ok";
    await finish(status, counts, null);
    return counts;
  } catch (error) {
    const partial = (error as { counts?: Partial<ImportCounts> })?.counts;
    await finish(
      "error",
      {
        rowsRead: partial?.rowsRead ?? 0,
        rowsInserted: partial?.rowsInserted ?? 0,
        rowsUpdated: partial?.rowsUpdated ?? 0,
        rowsRejected: partial?.rowsRejected ?? 0,
      },
      sanitizeErrorCode(error),
    );
    throw error;
  }
}

type QueryFn = (
  sql: string,
  params?: unknown[],
) => Promise<{ rows: Array<Record<string, unknown>> }>;

function rowToReport(row: Record<string, unknown>): ImportReport {
  return normalizeImportReport({
    id: Number(row.id),
    importer: String(row.importer),
    status: row.status as ImportStatus,
    rowsRead: Number(row.rows_read),
    rowsInserted: Number(row.rows_inserted),
    rowsUpdated: Number(row.rows_updated),
    rowsRejected: Number(row.rows_rejected),
    startedAt: new Date(row.started_at as string).toISOString(),
    finishedAt: new Date(row.finished_at as string).toISOString(),
    durationMs: Number(row.duration_ms),
    errorCode: (row.error_code as string | null) ?? null,
    details: (row.details as ImportReport["details"]) ?? {},
  });
}

export function createPgImportReportRepository(query: QueryFn): ImportReportRepository {
  return {
    async record(report) {
      const normalized = normalizeImportReport(report);
      await query(
        `INSERT INTO import_reports
           (importer, status, rows_read, rows_inserted, rows_updated, rows_rejected,
            started_at, finished_at, duration_ms, error_code, details)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)`,
        [
          normalized.importer,
          normalized.status,
          normalized.rowsRead,
          normalized.rowsInserted,
          normalized.rowsUpdated,
          normalized.rowsRejected,
          normalized.startedAt,
          normalized.finishedAt,
          normalized.durationMs,
          normalized.errorCode,
          JSON.stringify(normalized.details),
        ],
      );
    },
    async list({ limit, importer }) {
      const safeLimit = Math.max(1, Math.min(Math.floor(limit) || 50, 500));
      const { rows } = importer
        ? await query(
            `SELECT * FROM import_reports WHERE importer = $1
             ORDER BY finished_at DESC LIMIT $2`,
            [importer, safeLimit],
          )
        : await query(
            `SELECT * FROM import_reports ORDER BY finished_at DESC LIMIT $1`,
            [safeLimit],
          );
      return rows.map(rowToReport);
    },
  };
}

/**
 * Resumo por importador a partir da janela listada (última execução +
 * totais + idade da última execução, p/ o admin ver dado velho por fonte
 * sem fazer conta de cabeça). Idade negativa (relógio) vira 0.
 */
export function summarizeImportReports(reports: ImportReport[], now: Date = new Date()) {
  const byImporter = new Map<
    string,
    {
      importer: string;
      runs: number;
      lastStatus: ImportStatus;
      lastFinishedAt: string;
      ageSeconds: number;
      rowsRead: number;
      rowsRejected: number;
      errors: number;
    }
  >();
  // reports vem do mais recente para o mais antigo.
  for (const report of reports) {
    const entry = byImporter.get(report.importer);
    if (!entry) {
      byImporter.set(report.importer, {
        importer: report.importer,
        runs: 1,
        lastStatus: report.status,
        lastFinishedAt: report.finishedAt,
        ageSeconds: Math.max(
          0,
          Math.round((now.getTime() - new Date(report.finishedAt).getTime()) / 1000),
        ),
        rowsRead: report.rowsRead,
        rowsRejected: report.rowsRejected,
        errors: report.status === "error" ? 1 : 0,
      });
    } else {
      entry.runs += 1;
      entry.rowsRead += report.rowsRead;
      entry.rowsRejected += report.rowsRejected;
      if (report.status === "error") entry.errors += 1;
    }
  }
  return [...byImporter.values()].sort((a, b) => b.lastFinishedAt.localeCompare(a.lastFinishedAt));
}

/** true quando o erro é "tabela ainda não migrada" (42P01), não falha real. */
export function isMissingImportReportsTable(error: unknown): boolean {
  return (error as { code?: unknown })?.code === "42P01";
}
