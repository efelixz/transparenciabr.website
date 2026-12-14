/**
 * Lista 50, Rodada 5 (itens 41–50) — testes.
 * Onde há arquivo real (páginas, inventário, scripts), o teste lê o
 * arquivo real: número relatado no doc sai daqui, não de chute.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { avaliarInventario, MODULOS_COBERTURA } from "./cobertura";
import { auditarMetodologia, CONTATO_PUBLICADO } from "./metodologia";
import {
  garantirSemDadoPessoalPublico,
  resumirCorrecoesPublico,
  visaoPublicaCorrecao,
  visaoPublicaZeladoria,
} from "./moderacao";
import {
  atualizarFilaLocal,
  canalExternoDisponivel,
  ESTADO_VAZIO,
  marcarAvisoLido,
  pendentesLocais,
  restaurarEstadoLocal,
  serializarEstadoLocal,
  tentarEnvioExterno,
  type EstadoAlertasLocais,
} from "./alertas";
import { exportarFichaLigada, MAX_LINHAS_EXPORT } from "./exportacaoLigada";
import { auditarArquivoCompleto, auditarFocoELeitor, LIMITE_LEITOR_TELA, resumirAchados } from "./acessibilidade";
import { consolidarMatrizResponsiva, LARGURAS_MATRIZ } from "./responsivo";
import { avaliarOrcamentoTravado, exigirOrcamento, ORCAMENTO_BUNDLE } from "./desempenho";
import { auditarSeoEntidades, gerarMetaEntidadeHtml, PLANO_PRERENDER_DINAMICO } from "./seoEntidade";
import {
  InMemoryCorrectionStore,
  SlidingWindowRateLimiter,
  submitCorrection,
  decideCorrection,
} from "../../rodada4/correction";
import {
  InMemoryZeladoriaStore,
  submeterZeladoria,
} from "../../lista3/rodada4/zeladoria";
import { criarAssinatura } from "../../lista4/rodada4/alertasContrato";
import { seoFichaPolitico, seoMunicipio } from "@shared/seo";

const raiz = process.cwd();
const ler = (rel: string) => readFileSync(path.join(raiz, rel), "utf8");

describe("41 cobertura pública atualizada", () => {
  it("inventário real: módulos completos, idade calculada, sem percentual inventado", () => {
    const a = avaliarInventario(MODULOS_COBERTURA, "2026-12-12", "2026-12-13");
    expect(a.totalModulos).toBe(MODULOS_COBERTURA.length);
    expect(a.totalModulos).toBeGreaterThanOrEqual(16);
    expect(a.modulosCompletos).toBe(a.totalModulos);
    expect(a.idadeDias).toBe(1);
    expect(a.vencido).toBe(false);
    expect(a.problemas).toEqual([]);
    expect(a.nota).toContain("Código local pronto não é cobertura");
    expect(JSON.stringify(a)).not.toMatch(/\d+%/);
    expect(a).not.toHaveProperty("percentualCobertura");
  });

  it("inventário vencido, duplicado e com campo vazio gera problema nomeado", () => {
    const velho = avaliarInventario(MODULOS_COBERTURA, "2026-01-01", "2026-12-13");
    expect(velho.vencido).toBe(true);
    expect(velho.problemas.join(" ")).toContain("inventário vencido");
    const quebrado = avaliarInventario(
      [
        { modulo: "X", producao: "Nada publicado", codigoLocal: "", lacuna: "y" },
        { modulo: "X", producao: "algo", codigoLocal: "z", lacuna: "w" },
      ],
      "2026-12-12",
      "2026-12-13",
    );
    expect(quebrado.problemas.join(" ")).toContain("duplicado");
    expect(quebrado.problemas.join(" ")).toContain("campo(s) vazio(s)");
    expect(quebrado.modulosSemNadaPublicado).toBe(1);
  });
});

describe("42 como trabalhamos completo", () => {
  it("página real + FAQ têm todas as seções obrigatórias e nenhum contato inventado", () => {
    const texto = ler("client/pages/ComoTrabalhamos.tsx") + ler("shared/seo.ts");
    const auditoria = auditarMetodologia(texto);
    expect(auditoria.secoesAusentes).toEqual([]);
    expect(auditoria.contatosNaoPublicados).toEqual([]);
    expect(auditoria.completa).toBe(true);
    // O contato permitido é exatamente o publicado nos Termos.
    expect(ler("client/pages/Termos.tsx")).toContain(`mailto:${CONTATO_PUBLICADO}`);
  });

  it("e-mail/telefone fora do publicado é apontado como contato inventado", () => {
    const auditoria = auditarMetodologia(
      "fonte oficial imprensa noticiou nao e zero monitoramento nao e acusacao gate editorial correcao e contestacao pagina de cobertura completude da coleta termos de uso fale: outro@exemplo.com ou (11) 98765-4321",
    );
    expect(auditoria.completa).toBe(false);
    expect(auditoria.contatosNaoPublicados).toContain("outro@exemplo.com");
    expect(auditoria.problemas.join(" ")).toContain("não inventar canal");
  });
});

describe("43 correção cidadã com moderação", () => {
  it("nasce pendente, prova obrigatória, trilha sem vazar contato/nota na visão pública", async () => {
    const store = new InMemoryCorrectionStore();
    const limiter = new SlidingWindowRateLimiter(10, 60_000);
    const semProva = await submitCorrection(store, limiter, "k", {
      pageUrl: "/politicos/1",
      fieldDescription: "cargo errado",
      proposedValue: "senador",
      evidenceUrl: "",
      relationship: "cidadao",
    });
    expect(semProva.ok).toBe(false);

    const ok = await submitCorrection(store, limiter, "k", {
      pageUrl: "/politicos/1",
      fieldDescription: "cargo errado",
      proposedValue: "senador",
      evidenceUrl: "https://www.senado.leg.br/exemplo",
      relationship: "cidadao",
      contactEmail: "cidadao@exemplo.com",
    });
    if (!ok.ok) throw new Error("submissão válida recusada");
    expect(ok.request.status).toBe("pendente");

    const revisao = await decideCorrection(store, ok.request.id, "em_revisao", "conferindo fonte");
    if (!revisao.ok) throw new Error(revisao.error);
    const visao = visaoPublicaCorrecao(revisao.request);
    expect(visao.trilha.map((t) => t.acao)).toEqual(["recebida", "em_revisao"]);
    const json = JSON.stringify(visao);
    expect(json).not.toContain("cidadao@exemplo.com");
    expect(json).not.toContain("conferindo fonte");
    expect(json).not.toContain("cargo errado");
    expect(resumirCorrecoesPublico([revisao.request])).toMatchObject({
      total: 1,
      porStatus: { em_revisao: 1 },
    });
  });
});

describe("44 zeladoria com moderação e privacidade", () => {
  it("nasce pendente e a visão pública é só agregado, sem dado de quem reporta", async () => {
    const store = new InMemoryZeladoriaStore();
    const r = await submeterZeladoria(store, new SlidingWindowRateLimiter(10, 60_000), "k", {
      categoria: "buraco-na-via",
      descricao: "Buraco grande na esquina da rua principal",
      codigoIbge: "3550308",
      municipioNome: "São Paulo",
      uf: "SP",
      bairro: "Centro",
      localizacao: { latitude: -23.5505, longitude: -46.6333 },
      nomeReportante: "Nome Secreto",
      contatoReportante: "secreto@exemplo.com",
      consenteContato: true,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.reporte.status).toBe("pendente");
    const publico = visaoPublicaZeladoria([r.reporte]);
    expect(publico.totalReportes).toBe(1);
    const json = JSON.stringify(publico);
    for (const vazamento of ["Nome Secreto", "secreto@exemplo.com", "-23.5505", "Buraco grande", "Centro"]) {
      expect(json).not.toContain(vazamento);
    }
  });

  it("varredura recusa objeto público com chave pessoal/coordenada", () => {
    expect(() => garantirSemDadoPessoalPublico({ total: 1, itens: [{ latitude: 1 }] })).toThrow(
      /visão pública recusada/,
    );
  });
});

describe("45 alertas opt-in sem envio externo", () => {
  const assinatura = () => {
    const a = criarAssinatura({
      id: "a1",
      ibge: "3550308",
      municipio: "São Paulo",
      canal: "local",
      consentimento: { explicito: true, aceitoEm: "2026-12-13T10:00:00Z", textoVersao: "v1" },
    });
    if (!a.ok) throw new Error(a.erro);
    return a.valor;
  };
  const contrato = {
    contratoId: "c1",
    ibge: "3550308",
    orgao: "Prefeitura",
    objeto: "Obra",
    valor: null,
    publicadoEm: "2026-12-13",
    fonteUrl: "https://pncp.gov.br/contrato/1",
  };

  it("fila local deduplicada, persistível e restaurável; envio externo recusado", () => {
    const inicial: EstadoAlertasLocais = { ...ESTADO_VAZIO, assinaturas: [assinatura()] };
    const um = atualizarFilaLocal(inicial, [contrato, contrato], "2026-12-13T11:00:00Z");
    expect(um.novos).toBe(1);
    expect(pendentesLocais(um.estado)).toHaveLength(1);
    const dois = atualizarFilaLocal(um.estado, [contrato], "2026-12-13T12:00:00Z");
    expect(dois.novos).toBe(0); // dedupe entre atualizações

    const restaurado = restaurarEstadoLocal(serializarEstadoLocal(dois.estado));
    expect(restaurado.descartados).toBe(0);
    expect(pendentesLocais(restaurado.estado)).toHaveLength(1);
    const lido = marcarAvisoLido(restaurado.estado, pendentesLocais(restaurado.estado)[0].chave);
    expect(pendentesLocais(lido)).toHaveLength(0);

    expect(tentarEnvioExterno(um.estado.fila[0], "email").ok).toBe(false);
    expect(canalExternoDisponivel().ok).toBe(false);
  });

  it("estado adulterado no aparelho (canal externo/enviado/duplicado) é descartado", () => {
    const adulterado = JSON.stringify({
      versao: 1,
      assinaturas: [{ ...assinatura(), canal: "email" }],
      fila: [
        { chave: "a1:c1", assinaturaId: "a1", contratoId: "c1", enviadoEm: "2026-12-13", status: "pendente-local" },
        { chave: "a1:c2", assinaturaId: "a1", contratoId: "c2", enviadoEm: null, status: "pendente-local" },
        { chave: "a1:c2", assinaturaId: "a1", contratoId: "c2", enviadoEm: null, status: "pendente-local" },
      ],
    });
    const { estado, descartados } = restaurarEstadoLocal(adulterado);
    expect(estado.assinaturas).toHaveLength(0);
    expect(estado.fila).toHaveLength(1);
    expect(descartados).toBe(3);
    expect(restaurarEstadoLocal("{json quebrado").estado).toEqual(ESTADO_VAZIO);
  });
});

describe("46 exportação CSV/PDF ligada", () => {
  const ficha = {
    titulo: "Ficha teste",
    colunas: ["campo", "valor"],
    linhas: [
      ["nome", "=2+2 fórmula"],
      ["gasto", null],
    ] as Array<Array<string | number | null>>,
    fonte: { nome: "Câmara dos Deputados", url: "https://www.camara.leg.br/", coletadoEm: "2026-12-13" },
  };

  it("CSV com anti-fórmula e rodapé fonte+data; HTML imprimível idem", async () => {
    const provedores = { politico: async () => ficha };
    const csv = await exportarFichaLigada(provedores, "politico", "123", "csv");
    if (!csv.ok) throw new Error(csv.erro);
    expect(csv.corpo).toContain("'=2+2 fórmula");
    expect(csv.corpo).toContain("Fonte: Câmara dos Deputados");
    expect(csv.corpo).toContain("Data de coleta: 2026-12-13");
    expect(csv.nomeArquivo).toBe("politico-123.csv");
    const html = await exportarFichaLigada(provedores, "politico", "123", "html");
    if (!html.ok) throw new Error(html.erro);
    expect(html.corpo).toContain("<tfoot>");
    expect(html.corpo).toContain("Data de coleta: 2026-12-13");
    expect(html.corpo).not.toContain("<script");
  });

  it("sem provedor é lacuna nomeada; teto de linhas recusa sem truncar", async () => {
    const semFonte = await exportarFichaLigada({}, "municipio", "3550308", "csv");
    expect(semFonte).toMatchObject({ ok: false, status: 404 });
    if (!semFonte.ok) expect(semFonte.lacuna).toContain("ligar provedor real");
    const grande = {
      ...ficha,
      linhas: Array.from({ length: MAX_LINHAS_EXPORT + 1 }, () => ["a", 1] as Array<string | number | null>),
    };
    const recusado = await exportarFichaLigada({ contrato: async () => grande }, "contrato", "9", "csv");
    expect(recusado).toMatchObject({ ok: false, status: 422 });
    if (!recusado.ok) expect(recusado.erro).toContain("sem truncamento silencioso");
  });
});

describe("47 acessibilidade leitor de tela e foco", () => {
  it("regras novas pegam tabindex positivo, aria-hidden focável, salto de título e label órfão", () => {
    const fonte = `
      <main id="main-content"><h1>Título</h1><h3>Seção</h3>
      <a href="#sumiu">pular</a>
      <button tabIndex={3}>x</button>
      <div aria-hidden="true"><button>escondido</button></div>
      <label htmlFor="campo-x">Nome</label></main>`;
    const regras = auditarFocoELeitor("client/pages/X.tsx", fonte).map((a) => a.regra);
    expect(regras).toContain("tabindex-positivo");
    expect(regras).toContain("focavel-em-aria-hidden");
    expect(regras).toContain("salto-nivel-titulo");
    expect(regras).toContain("label-sem-campo");
    expect(regras).toContain("skip-link-sem-alvo");
    expect(LIMITE_LEITOR_TELA).toContain("não substitui teste com leitor de tela real");
  });

  it("auditoria executável sobre as páginas reais (número para o doc)", () => {
    const paginas = readdirSync(path.join(raiz, "client/pages"))
      .filter((f) => f.endsWith(".tsx") && !f.includes(".spec."));
    const achados = paginas.flatMap((p) =>
      auditarArquivoCompleto(`client/pages/${p}`, ler(`client/pages/${p}`)),
    );
    const resumo = resumirAchados(achados);
    // Evidência registrada, não promessa: só garante que a auditoria roda
    // sobre todas as páginas e devolve severidades somáveis.
    expect(paginas.length).toBeGreaterThanOrEqual(30);
    expect(resumo.alta + resumo.media + resumo.baixa).toBeGreaterThan(0);
    console.info(
      `[lista50-r5] a11y páginas=${paginas.length} alta=${resumo.alta} media=${resumo.media} baixa=${resumo.baixa}`,
    );
  });
});

describe("48 responsivo matriz estática 7 larguras", () => {
  it("consolida achados por largura sem chamar de verificado visual", () => {
    const matriz = consolidarMatrizResponsiva(
      [{ tipo: "largura-fixa", arquivo: "x.tsx", linha: 1, detalhe: "w-[500px]", larguras: [320, 360, 390] }],
      10,
    );
    expect(matriz.larguras).toEqual([...LARGURAS_MATRIZ]);
    expect(matriz.linhas.find((l) => l.largura === 320)?.estado).toBe("com-achados");
    expect(matriz.linhas.find((l) => l.largura === 1440)?.estado).toBe("sem-achado-estatico");
    expect(matriz.limite).toContain("sem renderização");
  });

  it("script real sobre o client inteiro (número para o doc)", () => {
    const saida = execFileSync(
      "node",
      ["scripts/auditoria-responsiva-estatica.mjs", "--json"],
      { cwd: raiz, encoding: "utf8" },
    );
    const resultado = JSON.parse(saida) as { arquivos: number; achados: unknown[]; larguras: number[] };
    expect(resultado.larguras).toEqual([...LARGURAS_MATRIZ]);
    expect(resultado.arquivos).toBeGreaterThan(100);
    console.info(
      `[lista50-r5] responsivo arquivos=${resultado.arquivos} achados=${resultado.achados.length}`,
    );
  });
});

describe("49 desempenho orçamento travado", () => {
  const medicao = (gzipInicial: number, gzipLazy = 10_000) => ({
    cargaInicial: [{ nome: "assets/index.js", bytes: gzipInicial * 2, gzipBytes: gzipInicial }],
    todosChunks: [
      { nome: "assets/index.js", bytes: gzipInicial * 2, gzipBytes: gzipInicial },
      { nome: "assets/lazy.js", bytes: gzipLazy * 2, gzipBytes: gzipLazy },
    ],
    precacheTamanhos: { "/offline.html": 1_350, "/manifest.json": 515 },
    medidoEm: "dist de teste",
  });

  it("dentro do orçamento devolve folga; fora, o gate lança (inclusive chunk lazy)", () => {
    const ok = avaliarOrcamentoTravado(medicao(141_759));
    expect(ok.dentroDoOrcamento).toBe(true);
    expect(ok.folgaCargaInicialBytes).toBe(ORCAMENTO_BUNDLE.cargaInicialGzipMaxBytes - 141_759);
    expect(() => exigirOrcamento(medicao(300_000))).toThrow(/orçamento de desempenho estourado/);
    expect(() => exigirOrcamento(medicao(100_000, 200_000))).toThrow(/lazy\.js/);
    const semGzip = avaliarOrcamentoTravado({
      ...medicao(100_000),
      cargaInicial: [{ nome: "assets/index.js", bytes: 100_000 }],
    });
    expect(semGzip.cargaInicialGzipBytes).toBeNull();
    expect(semGzip.dentroDoOrcamento).toBe(false);
  });

  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it("CLI reproduzível sai 1 fora do orçamento e 0 dentro", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "lista50-bundle-"));
    dirs.push(dir);
    mkdirSync(path.join(dir, "assets"), { recursive: true });
    writeFileSync(path.join(dir, "offline.html"), "<html>offline</html>");
    writeFileSync(path.join(dir, "manifest.json"), "{}");
    writeFileSync(
      path.join(dir, "index.html"),
      '<script type="module" src="/assets/index.js"></script>',
    );
    // Incompressível o bastante para o gzip passar do teto de chunk.
const aleatorio = randomBytes(200_000);
    writeFileSync(path.join(dir, "assets/index.js"), aleatorio);
    let codigo = 0;
    try {
      execFileSync("node", ["scripts/medir-bundle.mjs", dir], { cwd: raiz, encoding: "utf8" });
    } catch (error) {
      codigo = (error as { status?: number }).status ?? -1;
    }
    expect(codigo).toBe(1);
    writeFileSync(path.join(dir, "assets/index.js"), "console.log(1)");
    const saida = execFileSync("node", ["scripts/medir-bundle.mjs", dir], {
      cwd: raiz,
      encoding: "utf8",
    });
    expect(saida).toContain("dentro do orçamento");
  });
});

describe("50 SEO entidade e pré-render dinâmico avaliado", () => {
  it("títulos por entidade reais são únicos, com nome e canonical indexável", () => {
    const entidades = [
      { nome: "Maria Exemplo", caminho: "/politicos/1", seo: seoFichaPolitico({ nome: "Maria Exemplo", cargo: "Deputada Federal", partido: "ABC", uf: "SP" }) },
      { nome: "João Exemplo", caminho: "/politicos/2", seo: seoFichaPolitico({ nome: "João Exemplo", cargo: "Senador", partido: "XYZ", uf: "RJ" }) },
      { nome: "São Paulo", caminho: "/municipio/3550308", seo: seoMunicipio({ nome: "São Paulo", uf: "SP" }) },
    ];
    const auditoria = auditarSeoEntidades(entidades);
    expect(auditoria.problemas).toEqual([]);
    expect(auditoria.titulosUnicos).toBe(3);
    const duplicada = auditarSeoEntidades([entidades[0], entidades[0]]);
    expect(duplicada.problemas.join(" ")).toContain("título duplicado");
  });

  it("meta de entidade escapa injeção e troca canonical; plano tem recomendada sem promessa", () => {
    const molde =
      '<html><head><title>Genérico</title><meta name="description" content="d" />' +
      '<link rel="canonical" href="https://transparenciabr.website/" />' +
      '<meta property="og:title" content="g" /><meta property="og:description" content="d" />' +
      '<meta property="og:url" content="https://transparenciabr.website/" />' +
      '<meta name="twitter:title" content="g" /><meta name="twitter:description" content="d" /></head></html>';
    const html = gerarMetaEntidadeHtml(molde, {
      nome: "</title><script>alert(1)</script>",
      caminho: "/politicos/1",
      seo: { titulo: "</title><script>alert(1)</script> — TransparênciaBR", descricao: "Ficha com fontes oficiais e lacunas nomeadas, ausência de dado não é zero." },
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;/title&gt;");
    expect(html).toContain('href="https://transparenciabr.website/politicos/1"');
    expect(PLANO_PRERENDER_DINAMICO.filter((o) => o.recomendada)).toHaveLength(1);
    expect(PLANO_PRERENDER_DINAMICO[0].id).toBe("meta-sob-demanda-cache");
  });
});
