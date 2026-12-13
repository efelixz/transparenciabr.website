// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  createPgAlertasStore,
  createPgCorrectionStore,
  createPgNewsletterStore,
  createPgPromessasStore,
  type QueryFn,
} from "./queueStores";
import { withAdvisoryLock, type LockClient } from "./advisoryLock";
import { countsFromStepSummary } from "./autoSync";

/** Fake que registra SQL/params e devolve linhas programadas por trecho. */
function fakeQuery(respostas: Array<{ trecho: string; rows: any[]; rowCount?: number }>) {
  const chamadas: Array<{ sql: string; params?: unknown[] }> = [];
  const query: QueryFn = async (sql, params) => {
    chamadas.push({ sql, params });
    const achou = respostas.find((r) => sql.includes(r.trecho));
    return { rows: achou?.rows ?? [], rowCount: achou?.rowCount ?? 1 };
  };
  return { query, chamadas };
}

describe("stores Postgres das filas", () => {
  it("alertas: salva assinatura interna e dedup de notificação é do banco", async () => {
    const { query, chamadas } = fakeQuery([
      { trecho: "INSERT INTO rodada3_outbox", rows: [], rowCount: 0 },
    ]);
    const store = createPgAlertasStore(query);
    await store.salvarAssinatura({
      id: "a1", usuarioId: "7",
      alvo: { tipo: "politico", refId: "fulano", rotulo: "Fulano" },
      canal: "interno", status: "ativa", optInEm: "2026-12-13T10:00:00.000Z",
    });
    expect(chamadas[0].sql).toContain("rodada3_assinaturas_alerta");
    expect(chamadas[0].params).toContain("7");
    const nova = await store.inserirNotificacaoSeNova({
      id: "n1", usuarioId: "7", assinaturaId: "a1", eventoId: "e1",
      alvo: { tipo: "politico", refId: "fulano", rotulo: "Fulano" },
      titulo: "Votou", ocorridoEm: "2026-12-13T11:00:00.000Z",
      status: "pendente-interna", envioExterno: "nenhum",
      chaveDeduplicacao: "7|politico:fulano|e1", criadaEm: "2026-12-13T11:01:00.000Z",
    });
    expect(nova).toBe(false); // ON CONFLICT DO NOTHING => duplicada
    expect(chamadas[1].sql).toContain("ON CONFLICT (chave_deduplicacao) DO NOTHING");
  });

  it("correção: payload JSONB com status consultável, sem publicar", async () => {
    const { query, chamadas } = fakeQuery([]);
    const store = createPgCorrectionStore(query);
    await store.insert({
      id: "corr-1", status: "pendente", pageUrl: "/politicos/x",
      fieldDescription: "cargo", proposedValue: "senador",
      evidenceUrl: "https://www.senado.leg.br/exemplo", relationship: "cidadao",
      createdAt: "2026-12-13T10:00:00.000Z", updatedAt: "2026-12-13T10:00:00.000Z",
      trail: [{ at: "2026-12-13T10:00:00.000Z", actor: "sistema", action: "recebida" }],
    });
    expect(chamadas[0].sql).toContain("INSERT INTO citizen_corrections (id, status, payload)");
    expect(chamadas[0].params?.[1]).toBe("pendente");
  });

  it("newsletter: registrar aplica opt-in do domínio e grava consentimento", async () => {
    const { query, chamadas } = fakeQuery([
      { trecho: "SELECT * FROM newsletter_subscriptions", rows: [] },
    ]);
    const store = createPgNewsletterStore(query);
    const recusada = await store.registrar({
      email: "a@b.com", cidade: "São Paulo", optInExplicito: false,
      textoVersao: "newsletter-cidade-v1", consentidoEm: "2026-12-13T10:00:00.000Z",
      origem: "formulario_site",
    });
    expect(recusada.ok).toBe(false);
    expect(chamadas.some((c) => c.sql.startsWith("INSERT"))).toBe(false);

    const ok = await store.registrar({
      email: "A@B.com", cidade: "São Paulo", optInExplicito: true,
      textoVersao: "newsletter-cidade-v1", consentidoEm: "2026-12-13T10:00:00.000Z",
      origem: "formulario_site",
    });
    expect(ok.ok).toBe(true);
    const insert = chamadas.find((c) => c.sql.includes("INSERT INTO newsletter_subscriptions"));
    expect(insert?.params).toContain("a@b.com");
    expect(insert?.sql).toContain("ON CONFLICT (email, cidade_norm)");
  });

  it("promessas: salva com slug/status e lê por slug", async () => {
    const promessa = {
      id: "p1", politicoSlug: "fulano", texto: "Prometeu X", tema: "saúde",
      feitaEm: "2025-01-15",
      fonte: { nome: "Diário Oficial", url: "https://example.gov.br/x", tipo: "oficial" as const, coletadoEm: "2026-12-13" },
      prazo: { tipo: "sem_prazo_declarado" as const, descricao: "sem prazo" },
      status: "registrada" as const, historico: [],
    };
    const { query, chamadas } = fakeQuery([
      { trecho: "WHERE politico_slug", rows: [{ payload: promessa }] },
    ]);
    const store = createPgPromessasStore(query);
    await store.salvar(promessa);
    expect(chamadas[0].sql).toContain("politician_promises");
    expect(await store.listarPorSlug("fulano")).toEqual([promessa]);
  });
});

describe("withAdvisoryLock", () => {
  const client = (locked: boolean, log: string[]): LockClient => ({
    query: async (sql) => {
      log.push(sql.includes("unlock") ? "unlock" : "lock");
      return { rows: [{ locked }] };
    },
    release: () => log.push("release"),
  });

  it("roda e destrava quando pega a trava", async () => {
    const log: string[] = [];
    const result = await withAdvisoryLock("k", async () => 42, async () => client(true, log));
    expect(result).toEqual({ ran: true, value: 42 });
    expect(log).toEqual(["lock", "unlock", "release"]);
  });

  it("pula sem rodar quando outro processo tem a trava", async () => {
    const log: string[] = [];
    let rodou = false;
    const result = await withAdvisoryLock(
      "k",
      async () => { rodou = true; },
      async () => client(false, log),
    );
    expect(result).toEqual({ ran: false });
    expect(rodou).toBe(false);
    expect(log).toEqual(["lock", "release"]);
  });
});

describe("countsFromStepSummary (relatório de importação do auto-sync)", () => {
  it("mapeia resumos reais sem inventar divisão inserido/atualizado", () => {
    expect(countsFromStepSummary("federal_politicians", { camara: 513, senado: 81, upserted: 594 }))
      .toEqual({ rowsRead: 594, rowsInserted: 0, rowsUpdated: 594, rowsRejected: 0 });
    expect(countsFromStepSummary("pncp_contracts", { sourceRows: 100, saved: 97, rejected: 3 }))
      .toEqual({ rowsRead: 100, rowsInserted: 0, rowsUpdated: 97, rowsRejected: 3 });
    expect(countsFromStepSummary("federal_votes", {
      houses: [
        { votesSeen: 1000, votesPersisted: 990, error: null },
        { votesSeen: 0, votesPersisted: 0, error: "falha" },
      ],
    })).toEqual({ rowsRead: 1000, rowsInserted: 0, rowsUpdated: 990, rowsRejected: 11 });
    expect(countsFromStepSummary("economy_indicators", { qualquer: 1 }))
      .toEqual({ rowsRead: 0, rowsInserted: 0, rowsUpdated: 0, rowsRejected: 0 });
    expect(countsFromStepSummary("federal_politicians", null).rowsRead).toBe(0);
  });
});
