#!/usr/bin/env node
/**
 * Item 20 — Auditoria estática de acessibilidade (somente leitura).
 * Uso: node scripts/rodada4-a11y-audit.mjs [--json]
 * Não substitui teste com leitor de tela nem axe no navegador; aponta
 * padrões verificáveis no código das rotas críticas para o coordenador.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (rel) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), "utf8") : "");
const pages = readdirSync(join(root, "client/pages"))
  .filter((f) => f.endsWith(".tsx") && !f.includes(".spec."))
  .sort();

const findings = [];
const add = (severity, file, detail) => findings.push({ severity, file, detail });

for (const page of pages) {
  const rel = `client/pages/${page}`;
  const src = read(rel);
  if (!src.includes('id="main-content"')) {
    add("media", rel, 'sem id="main-content" (skip-link não tem alvo nesta rota)');
  }
  if (!/<h1[\s>]/.test(src) && page !== "Index.tsx") {
    add("media", rel, "sem <h1> no arquivo da página");
  }
  for (const [i, line] of src.split("\n").entries()) {
    if (/<img\b/.test(line) && !/alt=/.test(src.slice(src.indexOf(line), src.indexOf(line) + 400))) {
      add("alta", `${rel}:${i + 1}`, "<img> sem alt próximo");
    }
    if (/target="_blank"/.test(line) && !/rel=/.test(line)) {
      add("baixa", `${rel}:${i + 1}`, 'target="_blank" sem rel na mesma linha (conferir rel="noreferrer" e aviso sr-only)');
    }
    if (/outline-none/.test(line) && !/focus-visible:ring|focus:ring/.test(line)) {
      add("alta", `${rel}:${i + 1}`, "outline-none sem anel de foco substituto na mesma linha");
    }
  }
}

const app = read("client/App.tsx");
if (!/SkipLink|Pular para o conteúdo/.test(app)) {
  add("media", "client/App.tsx", "sem skip-link global (componente pronto em client/components/rodada4/Acessibilidade.tsx)");
}
const header = read("client/components/Header.tsx");
if (!/SkipLink|Pular para o conteúdo/.test(header)) {
  add("baixa", "client/components/Header.tsx", "sem skip-link no cabeçalho");
}
const profile = read("client/pages/PoliticoProfile.tsx");
if (/setActiveTab\(tab\.id\)/.test(profile) && !/role="tablist"/.test(profile)) {
  add("media", "client/pages/PoliticoProfile.tsx", "abas como botões soltos, sem tablist/aria-selected/setas (TabsAcessiveis pronto)");
}
const css = read("client/global.css");
if (!/:focus-visible/.test(css)) add("alta", "client/global.css", "sem regra :focus-visible global");
if (!/prefers-reduced-motion/.test(css)) add("media", "client/global.css", "sem prefers-reduced-motion");
const html = read("index.html");
if (!/lang="pt-BR"/.test(html)) add("alta", "index.html", 'sem lang="pt-BR"');

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ pages: pages.length, findings }, null, 2));
} else {
  console.log(`Rotas/páginas auditadas: ${pages.length}`);
  for (const f of findings) console.log(`[${f.severity}] ${f.file} — ${f.detail}`);
  console.log(`Total de achados estáticos: ${findings.length}`);
}
