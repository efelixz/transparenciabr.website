#!/usr/bin/env node
/**
 * Check-up velocidade+responsivo (2026-12-13) — auditoria responsiva ESTÁTICA.
 *
 * Sem navegador headless neste ambiente, esta é a matriz reproduzível
 * possível: varre as classes Tailwind de client/**\/*.tsx e aponta, por
 * arquivo/linha, padrões que causam overflow horizontal, alvo de toque
 * pequeno, fonte <12px ou tabela sem rolagem — indicando em quais das
 * larguras da matriz (320/360/390/768/1024/1280/1440) o padrão morde.
 *
 * LIMITES (não é resultado visual): não renderiza, não mede layout real,
 * não vê conteúdo dinâmico (texto longo da API), nem classes montadas por
 * concatenação/variável fora de literal. Achado aqui = risco a confirmar
 * na matriz visual (scripts/responsive-check.mjs, última válida
 * 2026-12-12, 143 combinações). Ausência de achado NÃO prova ausência de
 * overflow.
 *
 * Uso: node scripts/auditoria-responsiva-estatica.mjs [--json] [--raiz client]
 * Sai 0 sempre (relatório); quem trava regressão é o orçamento de bundle.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const LARGURAS = [320, 360, 390, 768, 1024, 1280, 1440];
const BREAKPOINTS = { "": 0, sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 };
// Espaçamento Tailwind: n * 4px (w-96 = 384px). Só interessam > 288px.
const espacamentoPx = (n) => n * 4;

function arquivosTsx(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = path.join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivosTsx(caminho));
    else if (/\.tsx$/.test(nome) && !/\.spec\.tsx$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

/** Larguras da matriz em que um elemento de `px` fixos, ativo a partir de
 *  `breakpointPx`, estoura a viewport (px > largura). */
export function largurasAfetadas(px, breakpointPx) {
  return LARGURAS.filter((l) => l >= breakpointPx && px > l);
}

export function auditarTexto(texto, arquivo) {
  const achados = [];
  const linhas = texto.split("\n");
  const registrar = (tipo, linha, detalhe, larguras = []) =>
    achados.push({ tipo, arquivo, linha, detalhe, larguras });

  linhas.forEach((linhaTexto, i) => {
    const n = i + 1;
    // Literais de classe na linha (className="...", className={`...`}, cn("..."))
    const literais = [...linhaTexto.matchAll(/"([^"]{2,})"|`([^`]{2,})`/g)].map(
      (m) => m[1] ?? m[2],
    );
    for (const literal of literais) {
      if (!/[a-z]-/.test(literal)) continue;
      const temMaxWFull = /(^|\s)(max-w-full|max-w-\[100%\])(\s|$)/.test(literal);
      // 1) largura fixa arbitrária w-[Npx] / min-w-[Npx]
      for (const m of literal.matchAll(/(?:^|\s)(sm:|md:|lg:|xl:|2xl:)?(min-w|w)-\[(\d+)px\]/g)) {
        const bp = BREAKPOINTS[m[1]?.slice(0, -1) ?? ""];
        const px = Number(m[3]);
        const afetadas = largurasAfetadas(px, bp);
        // min-w em <table> dentro de overflow-x-auto é o padrão correto
        // (rola a tabela, não a página): não é achado.
        const contexto = linhas.slice(Math.max(0, i - 3), i + 1).join("\n");
        const emWrapperRolavel = /overflow-(x-)?auto|classeTabelaWrap/.test(contexto) ||
          (/classeTabela\s*=/.test(linhaTexto) && texto.includes("classeTabelaWrap"));
        if (afetadas.length && !temMaxWFull && !emWrapperRolavel)
          registrar("largura-fixa", n, `${m[0].trim()} (${px}px sem max-w-full)`, afetadas);
      }
      // 2) largura fixa da escala w-80..w-96 (320–384px)
      for (const m of literal.matchAll(/(?:^|\s)(sm:|md:|lg:|xl:|2xl:)?(min-w|w)-(\d{2,3})(?=\s|$)/g)) {
        const px = espacamentoPx(Number(m[3]));
        if (px <= 288) continue;
        const bp = BREAKPOINTS[m[1]?.slice(0, -1) ?? ""];
        const afetadas = largurasAfetadas(px, bp);
        if (afetadas.length && !temMaxWFull)
          registrar("largura-fixa", n, `${m[0].trim()} (${px}px sem max-w-full)`, afetadas);
      }
      // 3) grid de muitas colunas já na base (mobile), sem variante menor
      for (const m of literal.matchAll(/(?:^|\s)grid-cols-(\d+)(?=\s|$)/g)) {
        if (Number(m[1]) >= 4)
          registrar("grid-base", n, `grid-cols-${m[1]} sem prefixo responsivo`, [320, 360, 390]);
      }
      // 4) fonte < 12px
      for (const m of literal.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)) {
        if (Number(m[1]) < 12) registrar("fonte-pequena", n, `text-[${m[1]}px] (<12px)`);
      }
      // (alvo-pequeno é tratado abaixo, sobre o texto inteiro: a classe
      // precisa ser do próprio elemento, não de um ícone dentro dele.)
      // 6) w-screen / 100vw (overflow pela barra de rolagem clássica)
      if (/(^|\s)w-screen(\s|$)/.test(literal) || literal.includes("100vw"))
        registrar("largura-viewport", n, "w-screen/100vw pode estourar com scrollbar");
    }
    // 7) tabela crua sem wrapper rolável nas ~15 linhas anteriores
    if (/<table[\s>]/.test(linhaTexto)) {
      const contexto = linhas.slice(Math.max(0, i - 15), i + 1).join("\n");
      if (!/overflow-(x-)?auto|classeTabelaWrap/.test(contexto))
        registrar("tabela-sem-scroll", n, "<table> sem overflow-x-auto próximo", [320, 360, 390, 768]);
    }
  });
  // 5) alvo de toque: h-<44px na classe do PRÓPRIO elemento interativo.
  // Checkbox/radio dentro de <label> ficam de fora (o alvo é o label).
  for (const m of texto.matchAll(/<(button|a|select|summary|input)\b((?:[^>]|=>)*?)className=(?:"([^"]*)"|\{`([^`]*)`\})/gs)) {
    if (m[1] === "input" && /type="(checkbox|radio)"/.test(m[2])) continue;
    const literal = m[3] ?? m[4] ?? "";
    if (/min-h-11|min-h-\[44px\]/.test(literal)) continue;
    const altura = literal.match(/(?:^|\s)h-(\d{1,2})(?=\s|$)/);
    if (altura && espacamentoPx(Number(altura[1])) < 44) {
      const linha = texto.slice(0, m.index).split("\n").length;
      registrar("alvo-pequeno", linha,
        `<${m[1]}> h-${altura[1]} (${espacamentoPx(Number(altura[1]))}px < 44px)`);
    }
  }
  return achados.sort((a, b) => a.linha - b.linha);
}

export function auditar(raiz = "client") {
  const arquivos = arquivosTsx(raiz);
  const achados = arquivos.flatMap((a) => auditarTexto(readFileSync(a, "utf8"), a));
  const porTipo = {};
  for (const a of achados) porTipo[a.tipo] = (porTipo[a.tipo] ?? 0) + 1;
  return { arquivos: arquivos.length, larguras: LARGURAS, porTipo, achados };
}

const executadoDireto =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDireto) {
  const raizIdx = process.argv.indexOf("--raiz");
  const raiz = raizIdx >= 0 ? process.argv[raizIdx + 1] : "client";
  const resultado = auditar(raiz);
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(resultado, null, 2));
  } else {
    console.log(
      `Auditoria responsiva estática: ${resultado.arquivos} arquivos .tsx, larguras ${LARGURAS.join("/")}`,
    );
    for (const [tipo, qtd] of Object.entries(resultado.porTipo).sort((a, b) => b[1] - a[1]))
      console.log(`  ${tipo}: ${qtd}`);
    for (const a of resultado.achados)
      console.log(
        `  [${a.tipo}] ${a.arquivo}:${a.linha} ${a.detalhe}` +
          (a.larguras.length ? ` — larguras: ${a.larguras.join("/")}` : ""),
      );
    console.log("Estático apenas: confirmar na matriz visual (scripts/responsive-check.mjs).");
  }
}
