// @vitest-environment node
import express from "express";
import { describe, expect, it } from "vitest";
import {
  AlertasStoreMemoria,
  cancelarAssinatura,
  criarAssinatura,
  createAlertasRouter,
  enfileirarEvento,
  reativarAssinatura,
  type EventoAlerta,
} from "./alertas";

const AGORA = "2026-12-12T12:00:00.000Z";
const ALVO = { tipo: "cidade" as const, refId: "3550308", rotulo: "São Paulo · SP" };
const EVENTO: EventoAlerta = {
  id: "evt-1",
  alvo: ALVO,
  tipoEvento: "obra-paralisada",
  titulo: "Nova obra paralisada registrada na fonte oficial",
  ocorridoEm: AGORA,
};

function assinaturaOk(id = "a1", usuarioId = "u1") {
  const r = criarAssinatura({ id, usuarioId, alvo: ALVO, optIn: true, agora: AGORA });
  if (!r.ok) throw new Error(r.motivos.join("; "));
  return r.assinatura;
}

describe("alertas personalizados (item 15)", () => {
  it("sem opt-in não assina; canal externo é recusado; cidade exige IBGE", () => {
    expect(criarAssinatura({ id: "x", usuarioId: "u1", alvo: ALVO, optIn: false, agora: AGORA }).ok).toBe(false);
    const email = criarAssinatura({ id: "x", usuarioId: "u1", alvo: ALVO, canal: "email", optIn: true, agora: AGORA });
    expect(email.ok).toBe(false);
    if (!email.ok) expect(email.motivos.join(" ")).toMatch(/sem envio externo/);
    expect(
      criarAssinatura({ id: "x", usuarioId: "u1", alvo: { tipo: "cidade", refId: "sp", rotulo: "SP" }, optIn: true, agora: AGORA }).ok,
    ).toBe(false);
  });

  it("outbox deduplica reprocessamento e só notifica assinatura ativa", async () => {
    const store = new AlertasStoreMemoria();
    await store.salvarAssinatura(assinaturaOk());
    await store.salvarAssinatura(cancelarAssinatura(assinaturaOk("a2", "u2"), AGORA));

    expect(await enfileirarEvento(store, EVENTO, AGORA)).toEqual({ criadas: 1, duplicadasIgnoradas: 0 });
    expect(await enfileirarEvento(store, EVENTO, AGORA)).toEqual({ criadas: 0, duplicadasIgnoradas: 1 });

    const notificacoes = await store.listarNotificacoes("u1");
    expect(notificacoes).toHaveLength(1);
    expect(notificacoes[0]).toMatchObject({ status: "pendente-interna", envioExterno: "nenhum" });
    expect(await store.listarNotificacoes("u2")).toHaveLength(0);
  });

  it("opt-out é idempotente e cancelada não reativa sem novo opt-in", () => {
    const cancelada = cancelarAssinatura(assinaturaOk(), AGORA);
    expect(cancelarAssinatura(cancelada, "2026-12-13T00:00:00.000Z")).toBe(cancelada);
    expect(reativarAssinatura(cancelada).status).toBe("cancelada");
  });

  it("rotas: 401 sem usuário; fluxo assinar→notificar→ler→cancelar", async () => {
    const store = new AlertasStoreMemoria();
    const app = express();
    app.use(express.json());
    app.use(
      "/api/alertas",
      createAlertasRouter({
        store,
        resolverUsuario: (req) => (req.header("x-usuario") ? String(req.header("x-usuario")) : null),
        agora: () => AGORA,
      }),
    );
    const servidor = app.listen(0);
    try {
      const porta = (servidor.address() as { port: number }).port;
      const chamar = async (metodo: string, caminho: string, usuario?: string, corpo?: unknown) => {
        const r = await fetch(`http://127.0.0.1:${porta}${caminho}`, {
          method: metodo,
          headers: { "content-type": "application/json", ...(usuario ? { "x-usuario": usuario } : {}) },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
        return { status: r.status, corpo: (await r.json().catch(() => ({}))) as any };
      };

      expect((await chamar("GET", "/api/alertas/assinaturas")).status).toBe(401);

      const criada = await chamar("POST", "/api/alertas/assinaturas", "u1", { alvo: ALVO, optIn: true });
      expect(criada.status).toBe(201);
      expect(criada.corpo.nota).toMatch(/nenhum e-mail\/push/);
      expect((await chamar("POST", "/api/alertas/assinaturas", "u1", { alvo: ALVO, optIn: false })).status).toBe(400);

      await enfileirarEvento(store, EVENTO, AGORA);
      const lista = await chamar("GET", "/api/alertas/notificacoes", "u1");
      expect(lista.corpo.envioExterno).toBe("nenhum");
      const id = lista.corpo.notificacoes[0].id;
      expect((await chamar("POST", `/api/alertas/notificacoes/${id}/lida`, "u1")).status).toBe(200);
      // Outro usuário não marca como lida a notificação alheia.
      expect((await chamar("POST", `/api/alertas/notificacoes/${id}/lida`, "u9")).status).toBe(404);

      const cancelada = await chamar("DELETE", `/api/alertas/assinaturas/${criada.corpo.assinatura.id}`, "u1");
      expect(cancelada.corpo.assinatura.status).toBe("cancelada");
      expect(cancelada.corpo.assinatura.optOutEm).toBe(AGORA);
    } finally {
      servidor.close();
    }
  });
});
