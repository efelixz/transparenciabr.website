// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  createPgImportReportRepository,
  normalizeImportReport,
  summarizeImportReports,
  withImportReport,
  type ImportReport,
  type ImportReportRepository,
} from "./importReports";
import { createLista5Rodada4Router } from "./routes";

function memoryRepo(): ImportReportRepository & { reports: ImportReport[] } {
  const reports: ImportReport[] = [];
  return {
    reports,
    async record(report) { reports.push(report); },
    async list({ limit, importer }) {
      return reports
        .filter((r) => !importer || r.importer === importer)
        .slice(-limit)
        .reverse();
    },
  };
}

describe("relatório de importação (item 17)", () => {
  it("registra ok com linhas/duração e partial quando há rejeição", async () => {
    const repo = memoryRepo();
    const counts = await withImportReport(repo, "tse:doacoes:2024", async () => ({
      rowsRead: 100, rowsInserted: 90, rowsUpdated: 5, rowsRejected: 5,
    }));
    expect(counts.rowsRead).toBe(100);
    expect(repo.reports[0]).toMatchObject({
      importer: "tse:doacoes:2024",
      status: "partial",
      rowsRead: 100,
      rowsRejected: 5,
      errorCode: null,
    });
    expect(repo.reports[0].durationMs).toBeGreaterThanOrEqual(0);

    await withImportReport(repo, "pncp:contratos", async () => ({
      rowsRead: 10, rowsInserted: 10, rowsUpdated: 0, rowsRejected: 0,
    }));
    expect(repo.reports[1].status).toBe("ok");
  });

  it("erro da importação é registrado com código sanitizado e relançado", async () => {
    const repo = memoryRepo();
    const failure = Object.assign(new Error("GET https://fonte.example?token=segredo falhou"), {
      code: "ECONNRESET",
      counts: { rowsRead: 40, rowsRejected: 2 },
    });
    await expect(
      withImportReport(repo, "camara:votos", async () => { throw failure; }),
    ).rejects.toBe(failure);
    expect(repo.reports[0]).toMatchObject({
      status: "error",
      errorCode: "ECONNRESET",
      rowsRead: 40,
      rowsRejected: 2,
    });
    expect(JSON.stringify(repo.reports[0])).not.toContain("segredo");
  });

  it("falha ao gravar o relatório não derruba a importação", async () => {
    const onReportError = vi.fn();
    const repo: ImportReportRepository = {
      async record() { throw Object.assign(new Error("sem tabela"), { code: "42P01" }); },
      async list() { return []; },
    };
    const counts = await withImportReport(
      repo, "senado:perfis",
      async () => ({ rowsRead: 1, rowsInserted: 1, rowsUpdated: 0, rowsRejected: 0 }),
      { onReportError },
    );
    expect(counts.rowsInserted).toBe(1);
    expect(onReportError).toHaveBeenCalledTimes(1);
  });

  it("normalize rejeita contagem negativa e importer fora do padrão; filtra detail sensível", () => {
    const base: ImportReport = {
      importer: "tse:bens:2022", status: "ok",
      rowsRead: 1, rowsInserted: 1, rowsUpdated: 0, rowsRejected: 0,
      startedAt: "2026-12-13T10:00:00Z", finishedAt: "2026-12-13T10:01:00Z",
      durationMs: 60_000, errorCode: null,
      details: { ano: 2022, apiKey: "segredo", sourceUrl: "https://x.example" },
    };
    expect(normalizeImportReport(base).details).toEqual({ ano: 2022 });
    expect(() => normalizeImportReport({ ...base, rowsRejected: -1 })).toThrow();
    expect(() => normalizeImportReport({ ...base, importer: "com espaço" })).toThrow();
    expect(() => normalizeImportReport({ ...base, finishedAt: "2026-12-13T09:00:00Z" })).toThrow();
  });

  it("repositório Postgres monta INSERT/SELECT parametrizados com limite saneado", async () => {
    const query = vi.fn(async (_sql: string, _params?: unknown[]) => ({ rows: [] as Array<Record<string, unknown>> }));
    const repo = createPgImportReportRepository(query);
    await repo.record(normalizeImportReport({
      importer: "pncp:contratos", status: "ok",
      rowsRead: 3, rowsInserted: 3, rowsUpdated: 0, rowsRejected: 0,
      startedAt: "2026-12-13T10:00:00Z", finishedAt: "2026-12-13T10:00:05Z",
      durationMs: 5_000, errorCode: null, details: {},
    }));
    expect(query.mock.calls[0][0]).toContain("INSERT INTO import_reports");
    await repo.list({ limit: 99999, importer: "pncp:contratos" });
    expect(query.mock.calls[1][1]).toEqual(["pncp:contratos", 500]);
  });

  it("resumo por importador usa a execução mais recente como última", () => {
    const mk = (importer: string, status: ImportReport["status"], finishedAt: string, rejected: number): ImportReport => ({
      importer, status, rowsRead: 10, rowsInserted: 10, rowsUpdated: 0, rowsRejected: rejected,
      startedAt: finishedAt, finishedAt, durationMs: 1, errorCode: null, details: {},
    });
    const summary = summarizeImportReports([
      mk("a", "error", "2026-12-13T12:00:00Z", 0),
      mk("b", "ok", "2026-12-13T11:00:00Z", 1),
      mk("a", "ok", "2026-12-12T12:00:00Z", 3),
    ]);
    expect(summary[0]).toMatchObject({ importer: "a", runs: 2, lastStatus: "error", errors: 1, rowsRejected: 3 });
    const comIdade = summarizeImportReports(
      [mk("a", "ok", "2026-12-13T11:00:00Z", 0)],
      new Date("2026-12-13T12:30:00Z"),
    );
    expect(comIdade[0].ageSeconds).toBe(5400);
    expect(summary[1]).toMatchObject({ importer: "b", runs: 1 });
  });
});

describe("rota admin de relatórios (item 17)", () => {
  async function callRouter(deps: Parameters<typeof createLista5Rodada4Router>[0], query = "") {
    const router = createLista5Rodada4Router(deps);
    const layer = (router as any).stack.find((l: any) => l.route?.path === "/admin/importacoes/relatorios");
    const handlers = layer.route.stack.map((s: any) => s.handle);
    const req: any = { query: Object.fromEntries(new URLSearchParams(query)), headers: {} };
    const res: any = {
      statusCode: 200, body: null, headers: {} as Record<string, string>,
      status(code: number) { this.statusCode = code; return this; },
      json(payload: unknown) { this.body = payload; return this; },
      setHeader(k: string, v: string) { this.headers[k] = v; },
    };
    // Executa a cadeia guard -> handler como o Express faria.
    await new Promise<void>((resolve, reject) => {
      let index = 0;
      const next = (error?: unknown) => {
        if (error) return reject(error);
        const handler = handlers[index++];
        if (!handler) return resolve();
        Promise.resolve(handler(req, res, next)).then(() => {
          if (res.body !== null || res.statusCode !== 200) resolve();
        }, reject);
      };
      next();
    });
    return res;
  }

  it("anônimo recebe 401 do requireAdmin real (sem tocar o banco)", async () => {
    const repo = memoryRepo();
    const res = await callRouter({ importReports: repo });
    expect(res.statusCode).toBe(401);
  });

  it("admin lista relatórios + resumo; vazio traz lacuna honesta", async () => {
    const repo = memoryRepo();
    const pass = (_req: any, _res: any, next: any) => next();
    let res = await callRouter({ importReports: repo, adminGuard: pass });
    expect(res.body).toMatchObject({ relatorios: [], resumo: [] });
    expect(res.body.lacuna).toContain("nenhum relatório");

    await withImportReport(repo, "tse:bens:2022", async () => ({
      rowsRead: 5, rowsInserted: 5, rowsUpdated: 0, rowsRejected: 0,
    }));
    res = await callRouter({ importReports: repo, adminGuard: pass }, "limite=10");
    expect(res.body.relatorios).toHaveLength(1);
    expect(res.body.resumo[0]).toMatchObject({ importer: "tse:bens:2022", lastStatus: "ok" });
    expect(res.body.lacuna).toBeNull();
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });

  it("tabela não migrada vira lacuna, não 500", async () => {
    const repo: ImportReportRepository = {
      async record() {},
      async list() { throw Object.assign(new Error("relation import_reports does not exist"), { code: "42P01" }); },
    };
    const pass = (_req: any, _res: any, next: any) => next();
    const res = await callRouter({ importReports: repo, adminGuard: pass });
    expect(res.statusCode).toBe(200);
    expect(res.body.lacuna).toContain("não migrada");
  });
});
