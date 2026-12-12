import { describe, expect, it } from "vitest";
import { registerLista2Rodada1Routes } from "./routes";

type Handler = (req: never, res: never) => Promise<void> | void;

function montar(deps = {}) {
  const rotas = new Map<string, Handler>();
  registerLista2Rodada1Routes({ get: (p: string, h: Handler) => rotas.set(p, h) } as never, deps);
  return rotas;
}

async function chamar(rotas: Map<string, Handler>, path: string, req: Record<string, unknown>) {
  let status = 200;
  let corpo: unknown;
  const res = {
    status(c: number) { status = c; return this; },
    json(b: unknown) { corpo = b; return this; },
  };
  await rotas.get(path)!({ query: {}, params: {}, ...req } as never, res as never);
  return { status, corpo: corpo as Record<string, unknown> };
}

describe("rotas lista2/rodada1 (sem loaders = lacuna honesta)", () => {
  it("registra as 5 rotas", () => {
    expect([...montar().keys()].sort()).toEqual([
      "/api/lista2/rodada1/eleicao-2026",
      "/api/lista2/rodada1/empresa/:cnpj",
      "/api/lista2/rodada1/folha/supersalarios",
      "/api/lista2/rodada1/imposto",
      "/api/lista2/rodada1/pergunta",
    ]);
  });

  it("pergunta fora de escopo e eleicao sem UF respondem lacuna 200", async () => {
    const rotas = montar({ hoje: () => "2026-06-01" });
    const p = await chamar(rotas, "/api/lista2/rodada1/pergunta", { query: { q: "Vai chover?" } });
    expect(p.status).toBe(200);
    expect(p.corpo.status).toBe("lacuna");
    const e = await chamar(rotas, "/api/lista2/rodada1/eleicao-2026", { query: { uf: "SP" } });
    expect(e.corpo.status).toBe("lacuna");
    expect(JSON.stringify(e.corpo)).toContain("2026-10-04");
  });

  it("parâmetro inválido é 400; CNPJ inválido é 400 (não 502)", async () => {
    const rotas = montar();
    expect((await chamar(rotas, "/api/lista2/rodada1/imposto", { query: { ano: "x" } })).status).toBe(400);
    const emp = await chamar(rotas, "/api/lista2/rodada1/empresa/:cnpj", { params: { cnpj: "123" } });
    expect(emp.status).toBe(400);
    const ok = await chamar(rotas, "/api/lista2/rodada1/empresa/:cnpj", { params: { cnpj: "83074302000131" } });
    expect(ok.status).toBe(200);
    expect(ok.corpo.status).toBe("lacuna");
  });

  it("loader que falha vira 502 genérico, sem vazar erro interno", async () => {
    const rotas = montar({
      carregarFolhaPublicada: async () => { throw new Error("segredo interno"); },
    });
    const r = await chamar(rotas, "/api/lista2/rodada1/folha/supersalarios", {});
    expect(r.status).toBe(502);
    expect(JSON.stringify(r.corpo)).not.toContain("segredo");
  });
});
