/**
 * Lista 5, Rodada 2 (itens 6–10) — auditoria estática executável.
 *
 * Reutiliza a fórmula da Lista 4 (rodada4-a11y / server/lista4/rodada4/
 * acessibilidade.ts), mas lê os tokens REAIS de client/global.css e o fonte
 * das páginas principais, para falhar se um token/classe regredir.
 *
 * Isto NÃO é conformidade WCAG nem matriz visual: sem Playwright/Chromium
 * neste ambiente e sem leitor de tela real, overflow renderizado, ordem de
 * DOM dos títulos e navegação por teclado nas páginas montadas continuam
 * lacuna nomeada em docs/LISTA5_RODADA2.md.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./rodada4-a11y";

const ler = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");
const css = ler("client/global.css");

function tokens(): Record<string, string> {
  const bloco = /:root, \.dark \{([^}]*)\}/.exec(css)?.[1] ?? "";
  const mapa: Record<string, string> = {};
  for (const m of bloco.matchAll(/--([\w-]+):\s*([\d.]+ [\d.]+% [\d.]+%);/g)) mapa[m[1]] = m[2];
  return mapa;
}

const PAGINAS_PRINCIPAIS = [
  "Explore", "Politicos", "Votacoes", "Votacao", "RadarRegional", "Economia",
  "Contratos", "Escandalos", "Verificador", "Login", "Blog", "Dossies",
  "PoliticoProfile", "Correcao", "Privacidade", "Termos", "NotFound",
  "ComoTrabalhamos", "Cobertura",
];

describe("item 6 — contraste AA dos pares de tokens (global.css real)", () => {
  const t = tokens();
  // Pares de TEXTO usados no tema: mínimo AA 4.5:1.
  const paresTexto: Array<[string, string]> = [
    ["foreground", "background"], ["card-foreground", "card"],
    ["popover-foreground", "popover"], ["primary-foreground", "primary"],
    ["secondary-foreground", "secondary"], ["muted-foreground", "muted"],
    ["muted-foreground", "background"], ["muted-foreground", "card"],
    ["accent-foreground", "accent"], ["destructive-foreground", "destructive"],
    ["primary", "background"], ["primary", "card"],
    ["destructive", "background"], ["destructive", "card"],
    ["alert-critical", "background"], ["alert-medium", "background"],
    ["alert-info", "background"], ["alert-info", "card"],
    ["status-positive", "background"], ["status-positive", "card"],
    ["status-negative", "background"], ["status-neutral", "background"],
    ["sidebar-foreground", "sidebar-background"],
    ["sidebar-primary-foreground", "sidebar-primary"],
    ["sidebar-accent-foreground", "sidebar-accent"],
    ["foreground", "secondary"], ["foreground", "muted"],
  ];
  it.each(paresTexto)("%s sobre %s ≥ 4.5:1", (frente, fundo) => {
    expect(t[frente], `token --${frente} ausente`).toBeTruthy();
    expect(t[fundo], `token --${fundo} ausente`).toBeTruthy();
    expect(contrastRatio(t[frente], t[fundo]) ?? 0).toBeGreaterThanOrEqual(4.5);
  });
  it("anel de foco (não-texto) ≥ 3:1 sobre o fundo", () => {
    expect(contrastRatio(t.ring, t.background) ?? 0).toBeGreaterThanOrEqual(3);
  });
  it("fonte-raiz em % (respeita preferência do navegador), não px fixo", () => {
    expect(css).not.toMatch(/html\s*\{[^}]*font-size:\s*[\d.]+px/);
    expect(css).toMatch(/html\s*\{[^}]*font-size:\s*[\d.]+%/);
  });
});

describe("item 7 — um h1 por página principal", () => {
  // Votacao tem um h1 por estado exclusivo (teste próprio abaixo, como
  // BlogPost); a prova renderizada por estado está em checkup-rotas.spec.
  it.each(PAGINAS_PRINCIPAIS.filter((p) => p !== "Votacao"))("%s tem exatamente um <h1> no fonte", (pagina) => {
    const fonte = ler(`client/pages/${pagina}.tsx`);
    expect(fonte.match(/<h1[\s>]/g) ?? []).toHaveLength(1);
  });
  it("Index: h1 no fallback do lazy OU no ScandalHomeExplorer (exclusivos, antes dos h2)", () => {
    const index = ler("client/pages/Index.tsx");
    // Rodada 1 tornou o explorador lazy: sem h1 no fallback, a home nasceria
    // sem título até o chunk chegar. Fallback e explorador nunca coexistem.
    expect(index.match(/<h1[\s>]/g) ?? []).toHaveLength(1);
    expect(index).toContain("sr-only");
    expect(index.indexOf("<ScandalHomeExplorer")).toBeLessThan(index.indexOf("<h2"));
    const explorer = ler("client/components/ScandalHomeExplorer.tsx");
    expect(explorer.match(/<h1[\s>]/g) ?? []).toHaveLength(1);
  });
  it("Votacao: quatro h1 no fonte são ramos exclusivos (carregando/erro/vazio/principal)", () => {
    const fonte = ler("client/pages/Votacao.tsx");
    expect(fonte.match(/<h1[\s>]/g) ?? []).toHaveLength(4);
    // Cadeia ternária única: um ramo renderiza por vez.
    const ordem = ["detailQuery.isLoading ? (", ") : detailQuery.isError ? (", ") : !item ? ("].map((m) => fonte.indexOf(m));
    expect(ordem.every((i) => i >= 0)).toBe(true);
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
    for (const rotulo of ["Carregando matéria oficial", "Falha ao carregar a matéria oficial", "Matéria não encontrada", "item.codigoExibivel"]) {
      expect(fonte).toContain(rotulo);
    }
  });
  it("BlogPost: dois h1 no fonte são ramos exclusivos (não encontrado × post)", () => {
    const fonte = ler("client/pages/BlogPost.tsx");
    expect(fonte.match(/<h1[\s>]/g) ?? []).toHaveLength(2);
    expect(fonte).toMatch(/Post não encontrado/);
  });
  it("Header e Footer não introduzem h1 concorrente", () => {
    expect(ler("client/components/Header.tsx")).not.toMatch(/<h1[\s>]/);
    expect(ler("client/components/Footer.tsx")).not.toMatch(/<h1[\s>]/);
  });
});

describe("item 8 — rótulos visíveis e foco visível", () => {
  const comRotuloVisivel: Array<[string, string[]]> = [
    ["client/pages/Explore.tsx", ["Buscar", "Tipo", "Casa", "Partido", "UF", "Órgão", "Ordenar"]],
    ["client/pages/Votacoes.tsx", ["Buscar matérias", "Casa", "Tipo", "Situação", "Ordenar"]],
    ["client/pages/PoliticoProfile.tsx", ["Buscar votação", "Filtrar por voto"]],
    ["client/pages/Dossies.tsx", ["Período AAAA-MM (opcional)", "Título do dossiê", "Fontes do dossiê", "Canal de envio", "Destinatário"]],
  ];
  it.each(comRotuloVisivel)("%s: campos sinalizados têm <label> visível (não sr-only)", (arquivo, rotulos) => {
    const fonte = ler(arquivo);
    for (const rotulo of rotulos) {
      const m = new RegExp(`<label[^>]*>\\s*${rotulo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).exec(fonte);
      expect(m, `rótulo visível "${rotulo}"`).toBeTruthy();
      expect(m?.[0]).not.toContain("sr-only");
    }
  });
  it("foco visível global e nos controles principais", () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:/);
    for (const arquivo of ["client/components/Header.tsx", "client/components/Footer.tsx", "client/components/ui/button.tsx", "client/components/ui/input.tsx"]) {
      expect(ler(arquivo), arquivo).toContain("focus-visible:");
    }
  });
});

describe("item 9 — alvos de toque ≥ 44px nas ações principais", () => {
  it("Button: todos os tamanhos ≥ min-h-11 (44px na raiz de 16px; maior a 106,25%)", () => {
    const fonte = ler("client/components/ui/button.tsx");
    expect(fonte).toContain('default: "min-h-12');
    expect(fonte).toContain('sm: "min-h-11');
    expect(fonte).toContain('icon: "h-12 w-12"');
    expect(fonte).not.toMatch(/min-h-(?:[0-9]|10)\b/);
  });
  it("Input base e navegação (Header/Footer) ≥ 44px", () => {
    expect(ler("client/components/ui/input.tsx")).toContain("min-h-11");
    const header = ler("client/components/Header.tsx");
    expect(header).toContain("min-h-11"); // links desktop/mobile e logo
    expect(header).toContain("h-12 w-12"); // hambúrguer
    expect(header).not.toContain('className="h-10 w-full rounded-full'); // busca desktop
    expect(ler("client/components/Footer.tsx")).toContain("min-h-11");
  });
  it("filtros corrigidos sem h-10 (40px) residual", () => {
    for (const arquivo of ["client/pages/Votacoes.tsx", "client/pages/PoliticoProfile.tsx"]) {
      const trechos = ler(arquivo).match(/<(?:input|select)[^>]*className="[^"]*"/g) ?? [];
      for (const trecho of trechos) expect(trecho, arquivo).not.toMatch(/\bh-10\b/);
    }
  });
});

describe("item 10 — matriz responsiva estática (7 larguras, sem render)", () => {
  const LARGURAS = [320, 360, 390, 430, 768, 1024, 1440];
  const arquivos = [
    "client/pages/Index.tsx", "client/components/ScandalHomeExplorer.tsx",
    ...PAGINAS_PRINCIPAIS.slice(0, 10).map((p) => `client/pages/${p}.tsx`),
    "client/components/Header.tsx", "client/components/Footer.tsx",
  ];
  it("viewport responsivo declarado", () => {
    expect(ler("index.html")).toContain('name="viewport" content="width=device-width, initial-scale=1.0"');
  });
  it.each(LARGURAS)("largura %ipx: sem largura fixa mínima maior que a viewport fora de rolagem horizontal", (largura) => {
    for (const arquivo of arquivos) {
      const fonte = ler(arquivo);
      for (const m of fonte.matchAll(/\bmin-w-\[(\d+)px\]/g)) {
        if (Number(m[1]) > largura) {
          // Só é aceitável dentro de contêiner com overflow-x-auto (tabela).
          expect(fonte, `${arquivo}: min-w-[${m[1]}px] em ${largura}px`).toContain("overflow-x-auto");
        }
      }
      // Grade de 3+ colunas sem prefixo responsivo espreme em telas estreitas.
      if (largura < 768) {
        for (const m of fonte.matchAll(/(?<![\w:-])grid-cols-([3-9])\b/g)) {
          throw new Error(`${arquivo}: grid-cols-${m[1]} sem breakpoint em ${largura}px`);
        }
      }
    }
  });
});
