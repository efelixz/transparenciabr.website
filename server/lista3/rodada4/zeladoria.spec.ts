// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  decidirZeladoria,
  InMemoryZeladoriaStore,
  LACUNA_ZELADORIA,
  localizacaoAproximada,
  resumirZeladoriaPublico,
  SlidingWindowRateLimiter,
  submeterZeladoria,
  validarSubmissaoZeladoria,
  type SubmissaoZeladoria,
} from "./zeladoria";

// Fixture sintética.
const AGORA = Date.parse("2026-12-13T12:00:00Z");

function submissao(parcial: Partial<SubmissaoZeladoria> = {}): SubmissaoZeladoria {
  return {
    categoria: "buraco-na-via",
    descricao: "Buraco grande na esquina, risco para motos.",
    codigoIbge: "3550308",
    municipioNome: "Cidade Fixture",
    uf: "SP",
    bairro: "Centro Fixture",
    nomeReportante: "Nome Fixture",
    contatoReportante: "contato@fixture.example",
    consenteContato: true,
    formRenderedAt: AGORA - 10_000,
    ...parcial,
  };
}

describe("zeladoria cidadã (item 20)", () => {
  it("reporte nasce pendente na fila; nunca publica direto", async () => {
    const store = new InMemoryZeladoriaStore();
    const resultado = await submeterZeladoria(store, new SlidingWindowRateLimiter(), "chave-fixture", submissao(), AGORA);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.reporte.status).toBe("pendente");
      expect(resultado.reporte.trail[0].detail).toMatch(/Nada foi publicado/);
    }
    expect(await store.listByStatus("pendente", 10)).toHaveLength(1);
  });

  it("anti-spam: honeypot, envio rápido, link na descrição e rate-limit", async () => {
    expect(validarSubmissaoZeladoria(submissao({ website: "http://spam.example" }), AGORA)).toMatchObject({ ok: false, spam: true });
    expect(validarSubmissaoZeladoria(submissao({ formRenderedAt: AGORA - 500 }), AGORA)).toMatchObject({ ok: false, spam: true });
    const comLink = validarSubmissaoZeladoria(submissao({ descricao: "Veja https://spam.example agora mesmo" }), AGORA);
    expect(comLink.ok).toBe(false);
    if (!comLink.ok) expect(comLink.errors.descricao).toMatch(/links/);

    const store = new InMemoryZeladoriaStore();
    const limiter = new SlidingWindowRateLimiter(1, 60_000);
    expect((await submeterZeladoria(store, limiter, "k", submissao(), AGORA)).ok).toBe(true);
    const segundo = await submeterZeladoria(store, limiter, "k", submissao({ descricao: "Outro problema bem descrito aqui." }), AGORA);
    expect(segundo).toMatchObject({ ok: false, rateLimited: true });
  });

  it("foto só como referência interna validada; localização dentro do Brasil; contato exige consentimento", () => {
    expect(
      validarSubmissaoZeladoria(
        submissao({ foto: { referenciaInterna: "https://exemplo.com/foto.jpg", mimeType: "image/jpeg", tamanhoBytes: 1000 } }),
        AGORA,
      ).ok,
    ).toBe(false);
    expect(
      validarSubmissaoZeladoria(
        submissao({ foto: { referenciaInterna: "upload-fixture-1", mimeType: "image/jpeg", tamanhoBytes: 1000 } }),
        AGORA,
      ).ok,
    ).toBe(true);
    expect(validarSubmissaoZeladoria(submissao({ localizacao: { latitude: 40, longitude: -46 } }), AGORA).ok).toBe(false);
    const semConsentimento = validarSubmissaoZeladoria(submissao({ consenteContato: false }), AGORA);
    expect(semConsentimento.ok).toBe(false);
    if (!semConsentimento.ok) expect(semConsentimento.errors.consenteContato).toMatch(/autorize/);
  });

  it("decisão de revisor exige justificativa e transição válida; aprovar não publica nem encaminha", async () => {
    const store = new InMemoryZeladoriaStore();
    const enviado = await submeterZeladoria(store, new SlidingWindowRateLimiter(), "k", submissao(), AGORA);
    if (!enviado.ok) throw new Error("fixture deveria entrar");
    const id = enviado.reporte.id;
    expect((await decidirZeladoria(store, id, "aprovado_para_encaminhamento", "ok", AGORA)).ok).toBe(false);
    expect((await decidirZeladoria(store, id, "em_revisao", "", AGORA)).ok).toBe(false);
    expect((await decidirZeladoria(store, id, "em_revisao", "conferindo foto e local", AGORA)).ok).toBe(true);
    const aprovado = await decidirZeladoria(store, id, "aprovado_para_encaminhamento", "problema confirmado", AGORA);
    expect(aprovado.ok).toBe(true);
    if (aprovado.ok) {
      expect(aprovado.reporte.trail[aprovado.reporte.trail.length - 1]?.detail).toMatch(/não publica nem encaminha sozinho/);
    }
  });

  it("possível duplicado é sinalizado ao revisor, sem rejeição silenciosa", async () => {
    const store = new InMemoryZeladoriaStore();
    const limiter = new SlidingWindowRateLimiter(10, 60_000);
    await submeterZeladoria(store, limiter, "a", submissao(), AGORA);
    const segundo = await submeterZeladoria(store, limiter, "b", submissao(), AGORA);
    expect(segundo.ok).toBe(true);
    if (segundo.ok) expect(segundo.reporte.possivelDuplicadoDe).toBeTruthy();
  });

  it("visão pública é só agregada: sem nome, contato, descrição, foto ou coordenada", async () => {
    const store = new InMemoryZeladoriaStore();
    await submeterZeladoria(
      store,
      new SlidingWindowRateLimiter(),
      "k",
      submissao({
        localizacao: { latitude: -23.5505199, longitude: -46.6333094 },
        foto: { referenciaInterna: "upload-fixture-1", mimeType: "image/png", tamanhoBytes: 2048 },
      }),
      AGORA,
    );
    const resumo = resumirZeladoriaPublico(await store.listAll(100));
    const serializado = JSON.stringify(resumo);
    expect(resumo.totalReportes).toBe(1);
    expect(resumo.porCategoria["buraco-na-via"]).toBe(1);
    expect(serializado).not.toContain("Nome Fixture");
    expect(serializado).not.toContain("contato@fixture.example");
    expect(serializado).not.toContain("Buraco grande");
    expect(serializado).not.toContain("upload-fixture-1");
    expect(serializado).not.toContain("-23.5505");
    expect(localizacaoAproximada({ latitude: -23.5505199, longitude: -46.6333094 })).toEqual({
      latitude: -23.551,
      longitude: -46.633,
    });
  });

  it("lacuna registrada: sem rota pública de escrita até store+revisor existirem", () => {
    expect(LACUNA_ZELADORIA.motivo).toMatch(/nenhuma rota pública de escrita/);
  });

  it("foto com path traversal ou tipo errado é recusada sem derrubar", () => {
    for (const referenciaInterna of ["../../etc/passwd", "/etc/passwd", "a/b.png", "a\\b.png", "..\\segredo", "https://evil.example/x.png", "data:image/png;base64,AAAA"]) {
      const r = validarSubmissaoZeladoria(submissao({ foto: { referenciaInterna, mimeType: "image/png", tamanhoBytes: 10 } }), AGORA);
      expect(r.ok).toBe(false);
    }
    expect(validarSubmissaoZeladoria({ descricao: 42 } as never, AGORA).ok).toBe(false);
    expect(validarSubmissaoZeladoria(null as never, AGORA).ok).toBe(false);
  });

  it("campo extra do JSON não entra no reporte guardado", async () => {
    const store = new InMemoryZeladoriaStore();
    const payload = JSON.parse(JSON.stringify({ ...submissao(), status: "aprovado_para_encaminhamento", possivelDuplicadoDe: "zel-falso", admin: true }));
    payload["__proto__"] = { poluido: true };
    const result = await submeterZeladoria(store, new SlidingWindowRateLimiter(), "k", payload, AGORA);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.reporte.status).toBe("pendente");
    expect(result.reporte.possivelDuplicadoDe).toBeUndefined();
    expect((result.reporte as unknown as Record<string, unknown>).admin).toBeUndefined();
    expect(({} as Record<string, unknown>).poluido).toBeUndefined();
  });
});
