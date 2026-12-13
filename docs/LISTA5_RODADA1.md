# Lista 5 — Rodada 1: desempenho real (itens 1–5)

Medição feita com `node scripts/medir-bundle.mjs <dist>` (gzip nível 9;
carga inicial = `index.html` + JS/CSS referenciados nele). Build do cliente
antes e depois, na mesma máquina, em diretórios temporários.

| Métrica | Antes | Depois | Orçamento |
|---|---|---|---|
| Carga inicial (gzip) | **391.023 B** | **155.703 B** (−60%) | ≤ 250.000 B ✅ |
| Maior chunk único (gzip) | 160.537 B (`graph-vendor`) | 91.127 B (`Economia`, lazy) | ≤ 150.000 B ✅ |
| Precache offline | 1.865 B | 1.865 B | ≤ 50.000 B ✅ |
| `icon-192.png` | 509.697 B (1024×1024) | **13.147 B (192×192)** | — |
| `icon-512.png` | 509.697 B (1024×1024) | **109.949 B (512×512)** | — |

Carga inicial depois: `index.html` 1.285 B + `index-*.js` 71.321 B +
`core-vendor-*.js` 64.908 B + runtime 429 B + CSS 17.760 B (gzip).
Sem `graph-vendor`/`scandal-dossier`/`vendor` no `modulepreload` da home.

## Item 1 — Lazy-load por rota

- **Entregue:** em `client/App.tsx`, as páginas que ainda eram estáticas
  (Login, Dashboard, Perfil, Configuracoes, CriarConta, RecuperarConta,
  BackfillAdmin, AdminDashboard, Termos, Privacidade) viraram `React.lazy`;
  só home (`Index`) e `NotFound` ficam na carga inicial. Em
  `client/pages/Index.tsx`, o `ScandalHomeExplorer` (1.278 linhas + Radix
  select/sheet/table/tabs) virou lazy com fallback `aria-busy` de altura
  reservada (`min-h-[32rem]`) para não deslocar o conteúdo.
- **Evidência:** chunks próprios por rota no build (ex.: `AdminDashboard`
  ~6,9 KB gzip, `ScandalHomeExplorer` ~10,6 KB gzip) fora do preload;
  testes existentes das áreas tocadas passando (ver Validação).
- **Lacuna:** o explorador é o primeiro bloco da home, então o lazy troca
  peso inicial por uma requisição logo em seguida; se um dia ele sair do
  topo, o ganho aumenta. Toasters (`Toaster`/`Sonner`) seguem estáticos
  para não atrasar notificação.

## Item 2 — Code-splitting de vendors com orçamento medido

- **Causa raiz encontrada:** o `manualChunks` antigo casava por substring
  (`includes("react")`, `includes("d3")`), arrastando Radix, lucide-react,
  react-query e recharts para `react-core`/`graph-vendor`; somado ao chunk
  genérico `vendor` e ao `scandal-dossier` forçado, gráfico e dossiê eram
  `modulepreload` da home.
- **Entregue:** `vite.config.ts` casa pelo nome exato do pacote (último
  segmento `node_modules`, ciente do layout pnpm) e nomeia só o núcleo
  estável `core-vendor` (react, react-dom, router, scheduler, clsx,
  tailwind-merge, class-variance-authority) para cache longo entre
  deploys. recharts/force-graph/d3/leaflet dividem naturalmente nos chunks
  das rotas lazy que os usam.
- **Tentado e reprovado com medição:** nomear também `graph-vendor`,
  `charts-vendor`, `d3-vendor` e `map-vendor` faz este bundler puxar
  dependências compartilhadas (o próprio React) para dentro do chunk
  manual, que aí volta a ser pré-carregado na home (carga inicial voltou a
  257.954 B gzip no teste). Por isso não foi mantido.
- **Orçamento executável:** `scripts/medir-bundle.mjs` (+ `medir:bundle`
  no `package.json`) mede carga inicial, maior chunk e precache do dist e
  sai com código 1 fora do orçamento — rodado no build "antes", ele falhou
  apontando os dois estouros reais. Os tetos espelham `ORCAMENTO_BUNDLE`
  de `server/lista4/rodada4/desempenho.ts`, e
  `server/lista5/rodada1/orcamentoBundle.spec.ts` (5 testes) confere o
  espelho e exercita a medição com dist de mentira (passa enxuto, falha
  por carga inicial, falha por chunk único mesmo lazy, recusa sem
  `index.html`).
- **Lacuna:** o teste automatizado não roda o build (a suíte roda antes do
  build no `check`); quem garante o número real é rodar `medir:bundle`
  depois do build — vale incluí-lo no CI após o passo de build.

## Item 3 — Imagens otimizadas

- **Entregue:** ícones PWA regenerados nos tamanhos reais com Python/PIL
  (resize Lanczos + median 3×3 para matar o ruído do fundo + quantização
  64 cores): `icon-192.png` 509.697 → 13.147 B, `icon-512.png` 509.697 →
  109.949 B, visual conferido. As únicas 3 `<img>` do app ganharam
  dimensões e decodificação assíncrona: foto na lista de políticos
  (80×80, já era `loading="lazy"`), foto do perfil (224×224, `eager` por
  ser o elemento principal, `decoding="async"`), card "como votou"
  (1200×630, ganhou `lazy`+`async`).
- **Lacuna:** fotos de políticos vêm da API em tamanho original (sem
  variante redimensionada/WebP no servidor) — otimizar isso é trabalho de
  pipeline de imagem no backend, fora desta rodada. A frente de SEO
  declarou `og:image:width/height` 1024×1024 no `index.html`; com o ícone
  novo o correto é 512×512 (não editei a linha dela).

## Item 4 — Fontes sem bloquear renderização

- **Achado:** a Inter era baixada via `@import` no `client/global.css`
  (cadeia bloqueante HTML → CSS → CSS da fonte → woff2), mas nenhum
  `font-family` do app a usava — o texto sempre renderizou na pilha de
  sistema do Tailwind.
- **Entregue:** removidos o `@import` e os dois `preconnect` de fonte do
  `index.html`, com comentário nos dois lugares. Visual idêntico, zero
  download de fonte, zero bloqueio. Se o design decidir usar Inter de
  verdade, o caminho registrado no CSS é `<link rel="stylesheet"
  ...&display=swap>` no `index.html` (subset latin automático via
  `unicode-range` do Google Fonts) + `font-family` no body.
- **Lacuna:** a CSP (Helmet e dev no Vite) ainda permite
  `fonts.googleapis.com`/`fonts.gstatic.com`; inofensivo, pode sair numa
  limpeza de CSP.

## Item 5 — Cache HTTP correto

- **Entregue:** `server/lista5/rodada1/cacheHttp.ts` centraliza a política
  e é ligado em `server/node-build.ts` (static de produção + fallback SPA)
  e `server/index.ts` (API):
  - `/assets/*` com hash no nome: `public, max-age=31536000, immutable`;
  - HTML, `manifest.json`, service worker: `no-cache` (revalida, 304 via
    ETag quando não mudou — deploy e SW novos aparecem na hora);
  - ícones sem hash: `public, max-age=86400, must-revalidate`;
  - qualquer outro estático: `no-cache` (seguro por padrão);
  - API: `no-store` por padrão via middleware; handler público que já
    declara `public, max-age=...` sobrescreve com o próprio header.
  Antes, `express.static` sem opções servia tudo com `max-age=0`
  (revalidando até asset imutável) e a API dependia de cada handler.
- **Evidência:** `server/lista5/rodada1/cacheHttp.spec.ts` (9 testes):
  unidade da decisão por caminho + Express real servindo asset/HTML/
  ícone/API e conferindo os headers, incluindo a sobrescrita pública.

## Validação

- `tsc` (typecheck do repo inteiro): limpo.
- Testes novos: 14/14 (`cacheHttp.spec.ts` 9 + `orcamentoBundle.spec.ts` 5).
- Testes existentes das áreas tocadas: `Politicos.spec.tsx` e
  `server/lista4/rodada4/rodada4.spec.ts` passando (33/33 no conjunto).
- Build do cliente antes/depois medido (tabela acima); build do servidor
  (`vite.config.server.ts`) ok, com a política de cache no bundle.
- Sem commit/push/deploy. Outras frentes editaram o repo em paralelo
  (SEO/a11y/operação); os números "depois" incluem o `index.html` já com
  as metas da frente de SEO.

## Arquivos tocados (esta frente)

`client/App.tsx`, `client/pages/Index.tsx`, `client/pages/Politicos.tsx`,
`client/pages/PoliticoProfile.tsx` (só atributos da foto),
`client/components/rodada4/CardComoVotou.tsx` (só atributos da imagem),
`client/global.css` (só o `@import` da fonte), `index.html` (só os
preconnects de fonte), `vite.config.ts` (manualChunks),
`public/icon-192.png`, `public/icon-512.png`,
`scripts/medir-bundle.mjs`, `scripts/medir-bundle.d.mts`,
`server/lista5/rodada1/cacheHttp.ts`,
`server/lista5/rodada1/cacheHttp.spec.ts`,
`server/lista5/rodada1/orcamentoBundle.spec.ts`,
`server/node-build.ts`, `server/index.ts` (import + 1 middleware),
`package.json` (script `medir:bundle`), `docs/LISTA5_RODADA1.md`.
