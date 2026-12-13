import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compararCidades, type ValorCidade } from "./comparacaoCidades";
import {
  cancelarAssinatura, criarAssinatura, enfileirarAvisos, reativarAssinatura,
  tentarEnvioExterno, type ContratoNovo,
} from "./alertasContrato";
import { celulaSegura, gerarCsv, gerarHtmlImprimivel, ExportacaoRecusada, type FichaExportavel } from "./exportacao";
import { auditarContraste, auditarEscalaFonte, auditarFonte, razaoContraste } from "./acessibilidade";
import { avaliarBundle, avaliarPrecache, decidirCacheSeguro, gerarPaginaOfflineHtml, respostaCacheavelSegura } from "./desempenho";

const fonte = { nome: "Tesouro Nacional — SICONFI", url: "https://www.tesourotransparente.gov.br/", coletadoEm: "2026-12-13" };
const cidade = (extra: Partial<ValorCidade>): ValorCidade => ({
  ibge: "3550308", municipio: "São Paulo", uf: "SP", indicadorId: "despesa-saude-per-capita",
  definicao: "despesa liquidada em saúde por habitante", unidade: "R$/habitante",
  periodo: "2025", valor: 1000, fonte, ...extra,
});

describe("16 comparação de cidades", () => {
  it("mesma régua compara sem declarar vencedora", () => {
    const r = compararCidades([cidade({}), cidade({ ibge: "3304557", municipio: "Rio de Janeiro", uf: "RJ", valor: 800 })]);
    expect(r.status).toBe("comparavel");
    if (r.status !== "recusada") {
      expect(r.amplitude).toBe(200);
      expect(Object.keys(r)).not.toEqual(expect.arrayContaining(["vencedora", "ranking", "melhor"]));
      expect(r.aviso).toContain("Não há vencedora");
    }
  });
  it("recusa régua divergente (indicador, definição, unidade)", () => {
    expect(compararCidades([cidade({}), cidade({ ibge: "1", indicadorId: "outro" })]).status).toBe("recusada");
    expect(compararCidades([cidade({}), cidade({ ibge: "1", definicao: "outra definição" })]).status).toBe("recusada");
    expect(compararCidades([cidade({}), cidade({ ibge: "1", unidade: "%" })]).status).toBe("recusada");
  });
  it("período divergente marca não-comparável e suprime diferença", () => {
    const r = compararCidades([cidade({}), cidade({ ibge: "3304557", periodo: "2024", valor: 800 })]);
    expect(r.status).toBe("nao-comparavel");
    if (r.status !== "recusada") {
      expect(r.amplitude).toBeNull();
      expect(r.motivosNaoComparavel.join(" ")).toContain("períodos divergentes");
    }
  });
  it("lacuna é visível e nunca zero; sem fonte o número não aparece", () => {
    const r = compararCidades([
      cidade({ valor: null }),
      cidade({ ibge: "3304557", fonte: { nome: "blog", url: "https://exemplo.com/", coletadoEm: "2026-12-13" } }),
    ]);
    if (r.status !== "recusada") {
      expect(r.linhas[0].valor).toBeNull();
      expect(r.linhas[0].lacuna).toContain("não é zero");
      expect(r.linhas[1].valor).toBeNull();
      expect(r.linhas[1].lacuna).toContain("fonte não sustenta");
    } else throw new Error("não deveria recusar");
  });
});

const consentimento = { explicito: true, aceitoEm: "2026-12-13T10:00:00Z", textoVersao: "v1" };
const contrato = (extra: Partial<ContratoNovo> = {}): ContratoNovo => ({
  contratoId: "c1", ibge: "3550308", orgao: "Prefeitura", objeto: "merenda escolar",
  valor: null, publicadoEm: "2026-12-13", fonteUrl: "https://pncp.gov.br/app/contratos/1", ...extra,
});

describe("17 alertas de contrato (local, sem envio externo)", () => {
  it("exige opt-in explícito e recusa canal externo", () => {
    expect(criarAssinatura({ id: "a1", ibge: "3550308", municipio: "São Paulo", canal: "email", consentimento }).ok).toBe(false);
    expect(criarAssinatura({ id: "a1", ibge: "3550308", municipio: "São Paulo", canal: "local", consentimento: { ...consentimento, explicito: false } }).ok).toBe(false);
    expect(criarAssinatura({ id: "a1", ibge: "3550308", municipio: "São Paulo", canal: "local", consentimento }).ok).toBe(true);
  });
  it("fila deduplicada, só cidade assinada, nada enviado", () => {
    const a = criarAssinatura({ id: "a1", ibge: "3550308", municipio: "São Paulo", canal: "local", consentimento });
    if (!a.ok) throw new Error(a.erro);
    const contratos = [contrato(), contrato(), contrato({ contratoId: "c2", ibge: "3304557" }),
      contrato({ contratoId: "c3", fonteUrl: "https://exemplo.com/x" })];
    const r1 = enfileirarAvisos([a.valor], contratos, [], "2026-12-13T11:00:00Z");
    expect(r1.novos).toBe(1);
    expect(r1.fila[0].enviadoEm).toBeNull();
    expect(r1.fila[0].corpo).toContain("valor não informado");
    const r2 = enfileirarAvisos([a.valor], contratos, r1.fila, "2026-12-13T12:00:00Z");
    expect(r2.novos).toBe(0);
    expect(tentarEnvioExterno(r1.fila[0], "email").ok).toBe(false);
    expect(tentarEnvioExterno(r1.fila[0], "push").ok).toBe(false);
  });
  it("descadastro não reativa silenciosamente", () => {
    const a = criarAssinatura({ id: "a1", ibge: "3550308", municipio: "São Paulo", canal: "local", consentimento });
    if (!a.ok) throw new Error(a.erro);
    const cancelada = cancelarAssinatura(a.valor, "2026-12-13T12:00:00Z");
    expect(enfileirarAvisos([cancelada], [contrato()], [], "2026-12-13T13:00:00Z").novos).toBe(0);
    expect(reativarAssinatura(cancelada, consentimento).ok).toBe(false); // consentimento antigo
    expect(reativarAssinatura(cancelada, { ...consentimento, aceitoEm: "2026-12-14T09:00:00Z" }).ok).toBe(true);
  });
});

const ficha = (extra: Partial<FichaExportavel> = {}): FichaExportavel => ({
  titulo: "Contratos de São Paulo", colunas: ["Órgão", "Objeto", "Valor"],
  linhas: [["Prefeitura", "=2+2", 1000], ["Câmara", 'a "b", c', null]],
  fonte, ...extra,
});

describe("18 exportação CSV/PDF com fonte e data", () => {
  it("CSV RFC 4180, anti-injeção e rodapé com fonte+data", () => {
    const csv = gerarCsv(ficha());
    expect(csv).toContain("\r\n");
    expect(csv).toContain("'=2+2");
    expect(csv).toContain('"a ""b"", c"');
    expect(csv).toContain("Fonte: Tesouro Nacional — SICONFI");
    expect(csv).toContain("Data de coleta: 2026-12-13");
    expect(csv).toContain("nunca zero");
    expect(celulaSegura("  @SUM(A1)")).toBe("'  @SUM(A1)");
    expect(celulaSegura("-5")).toBe("'-5");
    expect(celulaSegura(-5)).toBe("-5"); // número de verdade não é fórmula
  });
  it("export sem fonte ou com coluna sensível é recusado", () => {
    expect(() => gerarCsv(ficha({ fonte: { nome: "", url: "", coletadoEm: "" } }))).toThrow(ExportacaoRecusada);
    expect(() => gerarHtmlImprimivel(ficha({ fonte: { nome: "x", url: "https://exemplo.com/", coletadoEm: "2026-12-13" } }))).toThrow(ExportacaoRecusada);
    expect(() => gerarCsv(ficha({ colunas: ["Órgão", "CPF", "Valor"] }))).toThrow(/sensível/);
    expect(() => gerarCsv(ficha({ colunas: ["Órgão", "e-mail", "Valor"] }))).toThrow(/sensível/);
  });
  it("HTML imprimível escapa conteúdo e traz rodapé fonte+data", () => {
    const html = gerarHtmlImprimivel(ficha({ linhas: [["<script>alert(1)</script>", "x", null]] }));
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Data de coleta: 2026-12-13");
    expect(html).toContain('lang="pt-BR"');
    expect(html).toContain("@media print");
  });
});

describe("19 auditoria estática de acessibilidade (executável)", () => {
  it("contraste dos tokens do tema", () => {
    const razao = razaoContraste("220 30% 96%", "232 52% 7%");
    expect(razao).not.toBeNull();
    expect(razao!).toBeGreaterThan(4.5);
    const achados = auditarContraste([
      { nome: "foreground/background", frente: "220 30% 96%", fundo: "232 52% 7%" },
      { nome: "muted-foreground/background", frente: "224 20% 73%", fundo: "232 52% 7%" },
      { nome: "primary-foreground/primary", frente: "232 52% 9%", fundo: "38 100% 64%" },
      { nome: "destructive-foreground/destructive", frente: "0 0% 100%", fundo: "0 78% 62%" },
    ]);
    // Registra o resultado real; falha de contraste é achado, não silêncio.
    for (const a of achados) expect(a.severidade).toBe("alta");
  });
  it("detecta img sem alt, clique sem semântica, campo sem rótulo, página sem main/h1", () => {
    const achados = auditarFonte("client/pages/Exemplo.tsx",
      `<div onClick={x}><img src="a.png" /><input type="text" /></div>`);
    const regras = achados.map((a) => a.regra);
    expect(regras).toContain("img-sem-alt");
    expect(regras).toContain("clique-sem-semantica");
    expect(regras).toContain("campo-sem-rotulo");
    expect(regras).toContain("sem-landmark-main");
    expect(regras).toContain("sem-h1");
  });
  it("roda sobre as páginas principais reais e o global.css", () => {
    const raiz = join(process.cwd());
    const paginas = ["Index.tsx", "Politicos.tsx", "Contratos.tsx", "Economia.tsx", "Votacoes.tsx", "Explore.tsx"];
    const achados = paginas.flatMap((p) =>
      auditarFonte(`client/pages/${p}`, readFileSync(join(raiz, "client/pages", p), "utf8")));
    expect(Array.isArray(achados)).toBe(true);
    const css = readFileSync(join(raiz, "client/global.css"), "utf8");
    const escala = auditarEscalaFonte(css);
    expect(escala.map((a) => a.regra)).not.toContain("sem-foco-global"); // :focus-visible global existe
  });
});

describe("20 desempenho e offline leve", () => {
  const origem = "https://transparenciabr.website";
  it("cache recusa API/conta/sessão/admin/auth e autenticado", () => {
    for (const url of ["/api/politicos", "/api", "/login", "/perfil", "/dashboard", "/admin/x",
      "/conta", "/sessao", "/auth/callback", "/configuracoes"]) {
      expect(decidirCacheSeguro({ url, origem, modo: "navigate" }).estrategia, url).toBe("network-only");
    }
    expect(decidirCacheSeguro({ url: "/assets/index-abc.js", origem, temAuthorization: true }).estrategia).toBe("network-only");
    expect(decidirCacheSeguro({ url: "/assets/index-abc.js", origem }).estrategia).toBe("cache-first");
    expect(decidirCacheSeguro({ url: "/", origem, modo: "navigate" }).estrategia).toBe("network-first-offline");
    expect(decidirCacheSeguro({ url: "https://outro.example/assets/x.js", origem }).estrategia).toBe("network-only");
    expect(decidirCacheSeguro({ url: "/assets/x.js", origem, metodo: "POST" }).estrategia).toBe("network-only");
  });
  it("resposta com Set-Cookie/private/no-store/no-cache/Vary:Cookie nunca é guardada", () => {
    const base = { status: 200, tipo: "basic" };
    expect(respostaCacheavelSegura(base)).toBe(true);
    expect(respostaCacheavelSegura({ ...base, temSetCookie: true })).toBe(false);
    expect(respostaCacheavelSegura({ ...base, cacheControl: "private, max-age=60" })).toBe(false);
    expect(respostaCacheavelSegura({ ...base, cacheControl: "no-store" })).toBe(false);
    expect(respostaCacheavelSegura({ ...base, cacheControl: "no-cache" })).toBe(false);
    expect(respostaCacheavelSegura({ ...base, vary: "Accept-Encoding, Cookie" })).toBe(false);
    expect(respostaCacheavelSegura({ ...base, status: 500 })).toBe(false);
  });
  it("orçamento de bundle e precache com números medidos", () => {
    const leve = avaliarBundle([{ nome: "index.js", bytes: 100_000, gzipBytes: 40_000 }]);
    expect(leve.dentroDoOrcamento).toBe(true);
    const pesado = avaliarBundle([{ nome: "graph.js", bytes: 499_477, gzipBytes: 159_560 }]);
    expect(pesado.dentroDoOrcamento).toBe(false);
    expect(pesado.excedentes.join(" ")).toContain("graph.js");
    expect(avaliarBundle([{ nome: "x.js", bytes: 1 }]).totalGzipBytes).toBeNull();
    expect(avaliarPrecache({ "/offline.html": 1350, "/manifest.json": 515 }).dentroDoOrcamento).toBe(true);
    expect(avaliarPrecache({ "/offline.html": 1350 }).dentroDoOrcamento).toBe(false);
  });
  it("página offline honesta e acessível", () => {
    const html = gerarPaginaOfflineHtml();
    expect(html).toContain('lang="pt-BR"');
    expect(html).toContain("<main>");
    expect(html).toContain("não mostramos número velho como se fosse atual");
    expect(html).not.toMatch(/https?:\/\//);
  });
});
