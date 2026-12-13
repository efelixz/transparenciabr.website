import { describe, expect, it, vi } from "vitest";
import {
  coberturaMonitoramento,
  createScandalMonitoringHandler,
  extractEntities,
  extractOfficialLinks,
  type MonitoringSnapshot,
} from "./scandalMonitoring";

describe("monitoramento jornalístico", () => {
  it("extrai entidades institucionais sem transformar menção em acusação", () => {
    const entities = extractEntities("PF e CVM acompanham o Banco Master; um senador pediu esclarecimentos.");
    expect(entities.map((item) => item.name)).toEqual(expect.arrayContaining(["PF", "CVM", "Banco Master", "senador"]));
  });

  it("aceita apenas links de fontes oficiais conhecidas", () => {
    const links = extractOfficialLinks("https://www.gov.br/cvm/noticia https://example.com/noticia https://www.mpf.mp.br/arquivo");
    expect(links).toEqual(["https://www.gov.br/cvm/noticia", "https://www.mpf.mp.br/arquivo"]);
  });
});

function fakeRes() {
  const res: any = {
    headers: {} as Record<string, string>,
    body: undefined as any,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    json(payload: unknown) { this.body = payload; return this; },
  };
  return res;
}

const snapshot = (items: any[] = [{ title: "Matéria", link: "https://example.com/a" }]): MonitoringSnapshot => ({
  items,
  collectedAt: "2026-12-13T12:00:00.000Z",
});

describe("GET /api/escandalos/monitoramento (leitura separada da coleta)", () => {
  it("não bloqueia em coleta lenta: responde 'coletando' de imediato", async () => {
    const handler = createScandalMonitoringHandler({
      collect: () => new Promise<MonitoringSnapshot>(() => undefined),
      readPersisted: async () => null,
    });
    const res = fakeRes();
    await handler({} as any, res, (() => undefined) as any);
    expect(res.body.status).toBe("coletando");
    expect(res.body.collecting).toBe(true);
    expect(res.body.items).toEqual([]);
    expect(res.body.collectedAt).toBeNull();
  });

  it("serve a última coleta persistida enquanto atualiza em background", async () => {
    let resolveCollect!: (value: MonitoringSnapshot) => void;
    const collect = vi.fn(() => new Promise<MonitoringSnapshot>((resolve) => { resolveCollect = resolve; }));
    const handler = createScandalMonitoringHandler({
      collect,
      readPersisted: async () => snapshot(),
    });
    const res = fakeRes();
    await handler({} as any, res, (() => undefined) as any);
    expect(res.body.status).toBe("desatualizado");
    expect(res.body.stale).toBe(true);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.collectedAt).toBe("2026-12-13T12:00:00.000Z");

    resolveCollect(snapshot([{ title: "Nova", link: "https://example.com/b" }]));
    await vi.waitFor(async () => {
      const next = fakeRes();
      await handler({} as any, next, (() => undefined) as any);
      expect(next.body.status).toBe("ok");
      expect(next.body.items[0].title).toBe("Nova");
    });
    expect(collect).toHaveBeenCalledTimes(1);
  });

  it("deduplica coletas concorrentes", async () => {
    const collect = vi.fn(() => new Promise<MonitoringSnapshot>(() => undefined));
    const handler = createScandalMonitoringHandler({ collect, readPersisted: async () => null });
    await Promise.all([0, 1, 2].map(async () => {
      const res = fakeRes();
      await handler({} as any, res, (() => undefined) as any);
      expect(res.body.status).toBe("coletando");
    }));
    expect(collect).toHaveBeenCalledTimes(1);
  });

  it("falha de coleta sem dado vira 'indisponivel' com cooldown, não vazio silencioso", async () => {
    let nowMs = 1_000_000;
    const collect = vi.fn(async (): Promise<MonitoringSnapshot> => { throw new Error("fontes fora do ar"); });
    const handler = createScandalMonitoringHandler({
      collect,
      readPersisted: async () => null,
      failureCooldownMs: 60_000,
      now: () => nowMs,
    });
    const first = fakeRes();
    await handler({} as any, first, (() => undefined) as any);
    await vi.waitFor(() => expect(collect).toHaveBeenCalledTimes(1));

    const second = fakeRes();
    await handler({} as any, second, (() => undefined) as any);
    expect(second.body.status).toBe("indisponivel");
    expect(second.body.collecting).toBe(false);
    expect(second.body.retryAfterSeconds).toBeGreaterThan(0);
    // Cooldown: nova leitura não martela as fontes.
    expect(collect).toHaveBeenCalledTimes(1);

    nowMs += 61_000;
    const third = fakeRes();
    await handler({} as any, third, (() => undefined) as any);
    expect(collect).toHaveBeenCalledTimes(2);
  });

  it("coleta concluída sem matérias é 'vazio' honesto com data da coleta", async () => {
    const handler = createScandalMonitoringHandler({
      collect: async () => snapshot([]),
      readPersisted: async () => null,
    });
    const first = fakeRes();
    await handler({} as any, first, (() => undefined) as any);
    await vi.waitFor(async () => {
      const next = fakeRes();
      await handler({} as any, next, (() => undefined) as any);
      expect(next.body.status).toBe("vazio");
      expect(next.body.collectedAt).toBe("2026-12-13T12:00:00.000Z");
      expect(next.body.items).toEqual([]);
    });
  });

  it("leitura persistida travada não prende o GET (timeout)", async () => {
    const handler = createScandalMonitoringHandler({
      collect: () => new Promise<MonitoringSnapshot>(() => undefined),
      readPersisted: () => new Promise<MonitoringSnapshot | null>(() => undefined),
      persistedReadTimeoutMs: 20,
    });
    const res = fakeRes();
    await handler({} as any, res, (() => undefined) as any);
    expect(res.body.status).toBe("coletando");
  });
});

describe("cobertura do monitoramento", () => {
  it("distingue base vazia, coletando, indisponível e desatualizado", () => {
    expect(coberturaMonitoramento(0, "2026-12-13T12:00:00.000Z", "vazio").estado).toBe("base_vazia");
    expect(coberturaMonitoramento(0, null, "coletando").estado).toBe("coletando");
    const indisponivel = coberturaMonitoramento(0, null, "indisponivel");
    expect(indisponivel.estado).toBe("coleta_indisponivel");
    expect(indisponivel.totalNaBase).toBeNull();
    expect(coberturaMonitoramento(3, "2026-12-13T12:00:00.000Z", "desatualizado").estado).toBe("coleta_parcial");
    expect(coberturaMonitoramento(3, "2026-12-13T12:00:00.000Z", "ok").estado).toBe("com_dados");
  });
});
