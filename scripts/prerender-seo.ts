/**
 * Pré-renderização de META das rotas públicas estáticas (check-up SEO
 * 2026-12-13, docs/CHECKUP_SEO.md). NÃO está ligada ao build.
 *
 * O site é uma SPA sem SSR: sem JavaScript, toda rota serve o
 * index.html da home, então buscador/assistente sem JS e o preview de
 * link compartilhado veem título/descrição da home em qualquer página.
 * Este script gera, para cada rota pública estática, uma cópia do
 * index.html construído com título, descrição, canonical, OG/Twitter,
 * JSON-LD (breadcrumb/FAQ/organização) e um <noscript> factual daquela
 * rota, em dist/spa/<rota>/index.html.
 *
 * Por que funciona sem mexer no servidor: server/node-build.ts monta
 * express.static(dist/spa) ANTES do fallback da SPA, e o express.static
 * serve o index.html de um diretório. Efeito colateral conhecido: GET
 * /politicos responde 301 para /politicos/ (barra final) — o React
 * Router casa a rota igual e o canonical aponta para /politicos.
 *
 * O que isto NÃO faz: não pré-renderiza o conteúdo da página (o corpo
 * continua sendo a SPA) nem rotas dinâmicas (/politicos/:id etc.), que
 * dependem da base de dados. Conteúdo completo pede SSR ou
 * pré-renderização com dados no deploy — plano em docs/CHECKUP_SEO.md.
 *
 * Uso (depois de `pnpm build:client`):
 *   npx tsx scripts/prerender-seo.ts [--dist dist/spa]
 * Ativação em produção = acrescentar esse passo ao build/deploy e
 * validar o redirect de barra final no domínio real.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  OG_IMAGEM_ALT,
  OG_IMAGEM_CAMINHO,
  ROTAS_PUBLICAS,
  SITE_NAME,
  breadcrumbJsonLd,
  faqJsonLd,
  organizacaoJsonLd,
  resolverSeo,
  urlCanonica,
} from "../shared/seo";

const args = process.argv.slice(2);
const distArg = args.indexOf("--dist");
const dist = path.resolve(distArg >= 0 ? args[distArg + 1] : "dist/spa");
const molde = readFileSync(path.join(dist, "index.html"), "utf8");

function escaparAttr(valor: string): string {
  return valor.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function trocarMeta(html: string, seletor: RegExp, conteudo: string): string {
  if (!seletor.test(html)) throw new Error(`meta não encontrada no molde: ${seletor}`);
  return html.replace(seletor, `$1${escaparAttr(conteudo)}$2`);
}

let geradas = 0;
for (const rota of ROTAS_PUBLICAS) {
  if (rota.path === "/") continue; // a home já é o index.html da raiz
  const seo = resolverSeo(rota.path);
  const canonica = urlCanonica(seo.caminhoCanonico);
  const imagem = urlCanonica(OG_IMAGEM_CAMINHO);
  let html = molde;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escaparAttr(seo.titulo)}</title>`);
  html = trocarMeta(html, /(<meta name="description" content=")[^"]*(")/, seo.descricao);
  html = trocarMeta(html, /(<link rel="canonical" href=")[^"]*(")/, canonica);
  html = trocarMeta(html, /(<meta property="og:title" content=")[^"]*(")/, seo.titulo);
  html = trocarMeta(html, /(<meta property="og:description" content=")[^"]*(")/, seo.descricao);
  html = trocarMeta(html, /(<meta property="og:url" content=")[^"]*(")/, canonica);
  html = trocarMeta(html, /(<meta property="og:image" content=")[^"]*(")/, imagem);
  html = trocarMeta(html, /(<meta property="og:image:alt" content=")[^"]*(")/, OG_IMAGEM_ALT);
  html = trocarMeta(html, /(<meta name="twitter:title" content=")[^"]*(")/, seo.titulo);
  html = trocarMeta(html, /(<meta name="twitter:description" content=")[^"]*(")/, seo.descricao);
  html = trocarMeta(html, /(<meta name="twitter:image" content=")[^"]*(")/, imagem);
  html = trocarMeta(html, /(<meta name="twitter:image:alt" content=")[^"]*(")/, OG_IMAGEM_ALT);

  // JSON-LD da rota: remove os do molde (home) e injeta os desta rota.
  html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
  const schemas: Array<Record<string, unknown> | null> = [breadcrumbJsonLd(rota.path)];
  if (rota.path === "/como-trabalhamos") schemas.push(organizacaoJsonLd(), faqJsonLd());
  const jsonLd = schemas
    .filter(Boolean)
    .map((s) => `    <script type="application/ld+json">${JSON.stringify(s)}</script>`)
    .join("\n");
  html = html.replace("</head>", `${jsonLd}\n  </head>`);

  // Conteúdo honesto para quem não executa JS: o que a página é e para
  // onde ir. Não simula o conteúdo interativo nem inventa dado.
  const nome = seo.titulo.split(" — ")[0];
  const noscript = `<noscript><main><h1>${escaparAttr(nome)}</h1><p>${escaparAttr(seo.descricao)}</p><p>O conteúdo interativo desta página precisa de JavaScript. Sem ele, veja <a href="/como-trabalhamos">como trabalhamos</a>, <a href="/cobertura">o status de cobertura dos dados</a> ou o resumo em <a href="/llms.txt">llms.txt</a> do ${SITE_NAME}.</p></main></noscript>`;
  html = html.replace('<div id="root"></div>', `<div id="root"></div>\n    ${noscript}`);

  const destino = path.join(dist, rota.path.replace(/^\//, ""), "index.html");
  mkdirSync(path.dirname(destino), { recursive: true });
  writeFileSync(destino, html);
  geradas += 1;
  console.log(`prerender: ${rota.path} -> ${path.relative(process.cwd(), destino)}`);
}
console.log(`prerender-seo: ${geradas} rotas públicas estáticas geradas em ${dist}`);
