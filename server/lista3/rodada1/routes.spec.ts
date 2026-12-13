import { describe, expect, it } from "vitest";
import { registerLista3Rodada1Routes, type Lista3Rodada1Deps } from "./routes";

type Handler = (req: never, res: never) => Promise<void> | void;

function montar(deps: Lista3Rodada1Deps = {}) {
  const rotas = new Map<string, Handler>();
  registerLista3Rodada1Routes(
    { get: (p: string, h: Handler) => rotas.set(p, h) } as never,
    deps,
  );
  return rotas;
}

async function chamar(rotas: Map<string, Handler>, path: string, req: Record<string, unknown>) {
  let status = 200;
  let corpo: unknown;
  const cabecalhos: Record<string, string> = {};
  const res = {
    status(c: number) { status = c; return this; },
    json(b: unknown) { corpo = b; return this; },
    set(nome: string, valor: string) { cabecalhos[nome] = valor; return this; },
    send(b: unknown) { corpo = b; return this; },
  };
  await rotas.get(path)!({ query: {}, params: {}, ...req } as never, res as never);
  return { status, corpo: corpo as Record<string, unknown> & string, cabecalhos };
}

const aprovado = {
  id: "c1",
  titulo: "Notícia aprovada",
  resumo: "Resumo.",
  cidade: "Campinas",
  fonteNome: "Prefeitura",
  fonteUrl: "https://www.campinas.sp.gov.br/n",
  status: "aprovado",
};

describe("rotas lista3/rodada1 (sem loaders = lacuna honesta)", () => {
  it("registra as 7 rotas", () => {
    expect([...montar().keys()].sort()).toEqual([
      "/api/lista3/rodada1/newsletter/edicao",
      "/api/lista3/rodada1/obras",
      "/api/lista3/rodada1/podcast/episodio",
      "/api/lista3/rodada1/podcast/feed.xml",
      "/api/lista3/rodada1/salarios-cargos",
      "/api/lista3/rodada1/video-curto",
      "/api/lista3/rodada1/video-curto.svg",
    ]);
  });

  it("leituras sem loader respondem lacuna 200, sem número inventado", async () => {
    const rotas = montar({ hoje: () => "2026-12-13" });
    const nl = await chamar(rotas, "/api/lista3/rodada1/newsletter/edicao", {
      query: { cidade: "Campinas", data: "2026-12-13" },
    });
    expect(nl.status).toBe(200);
    expect(nl.corpo.status).toBe("lacuna");
    const obras = await chamar(rotas, "/api/lista3/rodada1/obras", {
      query: { cidade: "Campinas" },
    });
    expect(obras.corpo.status).toBe("lacuna");
    expect(JSON.stringify(obras.corpo)).toContain("Loader de obras ainda não ligado");
    const salarios = await chamar(rotas, "/api/lista3/rodada1/salarios-cargos", {
      query: { periodo: "2026-11", regua: "subsidio_bruto_mensal", municipio: "Campinas" },
    });
    expect(salarios.corpo.status).toBe("lacuna");
    expect(JSON.stringify(salarios.corpo)).not.toContain('"valorMensalCents":0');
    const feed = await chamar(rotas, "/api/lista3/rodada1/podcast/feed.xml", { query: {} });
    expect(feed.cabecalhos["Content-Type"]).toContain("application/rss+xml");
    expect(String(feed.corpo)).toContain("Lacuna: nenhum episódio");
  });

  it("com loader de aprovados: edição, episódio (áudio em lacuna) e SVG com fonte", async () => {
    const rotas = montar({
      hoje: () => "2026-12-13",
      carregarConteudosAprovados: async () => [aprovado],
    });
    const nl = await chamar(rotas, "/api/lista3/rodada1/newsletter/edicao", {
      query: { cidade: "Campinas", data: "2026-12-13" },
    });
    expect(nl.corpo.status).toBe("ok");
    const ep = await chamar(rotas, "/api/lista3/rodada1/podcast/episodio", {
      query: { cidade: "Campinas", data: "2026-12-13", gerarAudio: "1" },
    });
    // gerarAudio=1 sem provedor configurado: áudio segue em lacuna.
    expect(JSON.stringify(ep.corpo)).toContain('"audio":{"status":"lacuna"');
    const svg = await chamar(rotas, "/api/lista3/rodada1/video-curto.svg", {
      query: { cidade: "Campinas" },
    });
    expect(svg.cabecalhos["Content-Type"]).toContain("image/svg+xml");
    expect(String(svg.corpo)).toContain("Fonte: Prefeitura");
  });

  it("parâmetro inválido é 400; loader que falha vira 502 genérico", async () => {
    const rotas = montar();
    expect(
      (await chamar(rotas, "/api/lista3/rodada1/obras", { query: {} })).status,
    ).toBe(400);
    expect(
      (await chamar(rotas, "/api/lista3/rodada1/salarios-cargos", { query: { regua: "x" } }))
        .status,
    ).toBe(400);
    const quebradas = montar({
      carregarObrasCidade: async () => { throw new Error("segredo interno"); },
    });
    const r = await chamar(quebradas, "/api/lista3/rodada1/obras", {
      query: { cidade: "Campinas" },
    });
    expect(r.status).toBe(502);
    expect(JSON.stringify(r.corpo)).not.toContain("segredo");
  });
});
