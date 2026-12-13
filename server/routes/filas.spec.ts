// @vitest-environment node
import express from "express";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createFilasRouter } from "./filas";
import { InMemoryCorrectionStore } from "../rodada4/correction";
import { InMemoryZeladoriaStore } from "../lista3/rodada4/zeladoria";
import type { NewsletterStore, PromessasStore } from "../postgres/queueStores";
import {
  descadastrarAssinatura,
  registrarAssinatura,
  type AssinaturaNewsletter,
  type ItemOutboxLocal,
} from "../lista3/rodada1/newsletter";
import type { Promessa } from "../rodada2/promessas";

function newsletterMemoria(): NewsletterStore & { outbox: ItemOutboxLocal[] } {
  let assinaturas: AssinaturaNewsletter[] = [];
  const outbox: ItemOutboxLocal[] = [];
  return {
    outbox,
    async registrar(pedido) {
      const r = registrarAssinatura(assinaturas, pedido);
      if (r.ok) {
        assinaturas = assinaturas.filter((a) => a.id !== r.assinatura.id);
        assinaturas.push(r.assinatura);
      }
      return r;
    },
    async descadastrar(email, cidade, em) {
      assinaturas = assinaturas.map((a) =>
        a.email === email.trim().toLowerCase() ? descadastrarAssinatura(a, em) : a,
      );
    },
    async listarAssinaturas() { return assinaturas; },
    async enfileirar(itens) {
      let n = 0;
      for (const item of itens) {
        if (!outbox.some((o) => o.chaveDedup === item.chaveDedup)) { outbox.push(item); n++; }
      }
      return n;
    },
    async listarOutbox() { return outbox; },
  };
}

function promessasMemoria(): PromessasStore {
  const items = new Map<string, Promessa>();
  return {
    async salvar(p) { items.set(p.id, p); },
    async get(id) { return items.get(id) ?? null; },
    async listarPorSlug(slug) { return [...items.values()].filter((p) => p.politicoSlug === slug); },
    async listar() { return [...items.values()]; },
  };
}

let server: ReturnType<express.Express["listen"]> | undefined;
afterEach(() => server?.close());

async function subir(env: NodeJS.ProcessEnv) {
  const app = express();
  app.use(express.json());
  app.use("/api", createFilasRouter({
    correcoes: new InMemoryCorrectionStore(),
    zeladoria: new InMemoryZeladoriaStore(),
    newsletter: newsletterMemoria(),
    promessas: promessasMemoria(),
    // Gate de teste: só quem manda o header é "admin".
    requireReviewer: (req, res, next) => {
      if (req.headers["x-admin"] === "1") {
        (req as any).user = { id: "1", role: "admin" };
        next();
        return;
      }
      res.status(401).json({ error: "não autenticado" });
    },
    env,
  }));
  server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}/api`;
}

const post = (base: string, path: string, body: unknown, admin = false) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(admin ? { "x-admin": "1" } : {}) },
    body: JSON.stringify(body),
  });

describe("rotas das filas (backend completo)", () => {
  it("escrita pública fechada por padrão; fila admin exige admin", async () => {
    const base = await subir({});
    const correcao = await post(base, "/correcoes", { pageUrl: "/x" });
    expect(correcao.status).toBe(503);
    const zeladoria = await post(base, "/zeladoria/reportes", {});
    expect(zeladoria.status).toBe(503);
    const newsletter = await post(base, "/newsletter/assinaturas", { email: "a@b.com", cidade: "SP", optInExplicito: true });
    expect(newsletter.status).toBe(503);
    const filaSemAdmin = await fetch(`${base}/admin/correcoes/fila`);
    expect(filaSemAdmin.status).toBe(401);
    const filaAdmin = await fetch(`${base}/admin/correcoes/fila`, { headers: { "x-admin": "1" } });
    expect(filaAdmin.status).toBe(200);
    expect((await filaAdmin.json()).count).toBe(0);
  });

  it("com flag ligada: correção nasce pendente e decisão admin registra trilha", async () => {
    const base = await subir({ CORRECOES_PUBLICAS_ENABLED: "true" });
    const envio = await post(base, "/correcoes", {
      pageUrl: "/politicos/fulano",
      fieldDescription: "cargo errado",
      proposedValue: "senador",
      evidenceUrl: "https://www.senado.leg.br/exemplo",
      relationship: "cidadao",
      formRenderedAt: Date.now() - 10_000,
    });
    expect(envio.status).toBe(201);
    const { id, status } = await envio.json();
    expect(status).toBe("pendente");

    const decisaoSemNota = await post(base, `/admin/correcoes/${id}/decisao`, { decision: "em_revisao", note: "" }, true);
    expect(decisaoSemNota.status).toBe(422);
    const decisao = await post(base, `/admin/correcoes/${id}/decisao`, { decision: "em_revisao", note: "conferindo a prova" }, true);
    expect(decisao.status).toBe(200);
    const corpo = await decisao.json();
    expect(corpo.status).toBe("em_revisao");
    expect(corpo.trail.at(-1).actor).toBe("revisor");
  });

  it("newsletter: opt-in obrigatório, e-mail mascarado, outbox local deduplicada", async () => {
    const base = await subir({ NEWSLETTER_ASSINATURA_ENABLED: "true" });
    const semOptIn = await post(base, "/newsletter/assinaturas", { email: "maria@exemplo.com", cidade: "São Paulo" });
    expect(semOptIn.status).toBe(422);
    const ok = await post(base, "/newsletter/assinaturas", {
      email: "maria@exemplo.com", cidade: "São Paulo", optInExplicito: true,
    });
    expect(ok.status).toBe(202);
    const corpo = await ok.json();
    expect(corpo.assinatura.emailMascarado).toBe("m***@exemplo.com");
    expect(JSON.stringify(corpo)).not.toContain("maria@exemplo.com");

    const enfileirar = () => post(base, "/admin/newsletter/outbox/enfileirar", { edicaoId: "edicao-1", cidade: "São Paulo" }, true);
    expect((await (await enfileirar()).json()).enfileirados).toBe(1);
    expect((await (await enfileirar()).json()).enfileirados).toBe(0); // dedup

    const descadastro = await post(base, "/newsletter/descadastrar", { email: "ninguem@exemplo.com", cidade: "São Paulo" });
    expect(descadastro.status).toBe(202); // neutro, não confirma existência
  });

  it("promessas: só admin cadastra, nasce registrada, transição exige evidência", async () => {
    const base = await subir({});
    const promessa = {
      id: "p1", politicoSlug: "fulano", texto: "Prometeu X", tema: "saúde",
      feitaEm: "2025-01-15",
      fonte: { nome: "Diário Oficial", url: "https://example.gov.br/x", tipo: "oficial", coletadoEm: "2026-12-13" },
      prazo: { tipo: "sem_prazo_declarado", descricao: "sem prazo declarado" },
      status: "cumprida", historico: [],
    };
    expect((await post(base, "/admin/promessas", promessa)).status).toBe(401);
    // Status final no cadastro é recusado: só por transição com evidência.
    expect((await post(base, "/admin/promessas", promessa, true)).status).toBe(422);
    const criada = await post(base, "/admin/promessas", { ...promessa, status: "registrada" }, true);
    expect(criada.status).toBe(201);
    const transicaoSemEvidencia = await post(base, "/admin/promessas/p1/transicao", { para: "cumprida", evidencias: [] }, true);
    expect(transicaoSemEvidencia.status).toBe(422);
  });
});
