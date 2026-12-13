# Check-up velocidade + responsividade — 2026-12-13

Frentes 3+4 do check-up, local, sem commit/push/deploy. Concorrência: a
frente de segurança estava editando muitos arquivos de `client/` e
`server/` durante a medição — nenhum arquivo já modificado por ela foi
editado aqui; achados em arquivo sujo viraram proposta com evidência
(seção 4). Os números de bundle incluem o trabalho em andamento dela
presente na árvore no momento de cada build.

## 1. Bundle — medido, dentro do orçamento, e menor depois da correção

Método: `npm run build:client` + `npm run medir:bundle`
(`scripts/medir-bundle.mjs`, gzip nível 9; carga inicial = `index.html` +
JS/CSS referenciados nele). Orçamento já travado em teste
(`server/lista5/rodada1/orcamentoBundle.spec.ts`, 5 testes, confere os
tetos contra `ORCAMENTO_BUNDLE`): inicial ≤ 250.000 B gzip, chunk único
≤ 150.000 B, precache ≤ 50.000 B.

| Métrica (gzip) | Lista 5 (2026-12-12) | Antes (hoje) | Depois (hoje) | Teto |
|---|---|---|---|---|
| Carga inicial | 155.681 B | 155.854 B | **140.566 B (−15.288, −9,8%)** | 250.000 ✅ |
| Maior chunk (`Economia`, rota lazy) | — | 91.143 B | 91.159 B | 150.000 ✅ |
| Precache (`offline.html`+`manifest.json`) | 1.865 B | 1.865 B | 1.865 B | 50.000 ✅ |

Composição da carga inicial depois: `core-vendor` 64.766 B (React/router),
`index` 55.611 B (home + Header/Footer + react-query), CSS 17.742 B,
`index.html` 1.304 B, runtime/lucide ~1.143 B. Rotas pesadas seguem fora
da inicial: `Economia` 91 KB e `Escandalos` 87 KB gzip só carregam na
própria rota (lazy em `client/App.tsx`); o explorador da home
(`ScandalHomeExplorer`, ~10,5 KB) também é lazy.

### Correção aplicada (`client/App.tsx`, estava limpo)

Três montagens eager sem uso na carga inicial:

- **Sonner**: montado no `App`, mas nenhum código do cliente disparava
  toast dele (busca por `sonner`/`toast(` fora de `ui/sonner.tsx`: zero).
  Removido — saíram `sonner` + `next-themes` da inicial.
- **TooltipProvider** (Radix): só a `ui/sidebar.tsx` usa tooltip, e
  nenhuma página usa a sidebar. Removido o provider.
- **Toaster** (Radix toast): só o `AdminDashboard` (rota lazy) chama
  `useToast()`. Virou `lazy()` com `Suspense fallback={null}` — carrega
  logo após a inicial, sem bloquear a home; comportamento do admin igual.

Efeito: chunk `index` 234.203 → 180.434 B brutos (71.472 → 55.611 gzip).

### Lazy-load residual / imagens / fontes / cache (conferido, sem edição)

- **Rotas**: todas lazy exceto home (`Index`) e `NotFound` — correto.
- **Imagens**: só 3 `<img>` no cliente, todas com `width`/`height` e
  `loading` (`Politicos` lazy 80×80; `PoliticoProfile` eager 224×224, é a
  foto principal; `CardComoVotou` lazy 1200×630). Sem CLS por imagem.
- **Fontes**: nenhum download de fonte (a Inter não usada saiu na lista
  5; pilha de sistema). Nada a pré-carregar.
- **Cache headers** (só leitura; `server/` é da frente de segurança):
  `server/lista5/rodada1/cacheHttp.ts` já serve asset com hash como
  `public, max-age=31536000, immutable`, HTML/manifest/SW como
  `no-cache`, ícone sem hash com 1 dia + revalidação, e API `no-store`
  por padrão. Correto; nada a propor.
- **CSS inicial** 101.950 B brutos / 17.742 gzip: é o Tailwind do app
  inteiro num arquivo só. Dividir por rota é possível no futuro, mas o
  ganho (~parte de 17,7 KB gzip) não compensa o risco agora.

## 2. Responsividade — matriz estática (sem navegador headless aqui)

**Limite declarado:** não há Chromium/Playwright neste ambiente, então
não houve matriz visual nova e nenhum resultado visual é afirmado. A
última matriz visual válida segue sendo a de **2026-12-12 (143
combinações)**, reproduzível com `scripts/responsive-check.mjs` onde
houver `playwright-core`.

O que foi feito: script novo e reproduzível
`scripts/auditoria-responsiva-estatica.mjs` (`npm run
auditar:responsivo`, `--json` disponível), com teste próprio
(`scripts/auditoria-responsiva-estatica.check.mjs`). Ele varre os 158
arquivos `.tsx` de `client/` atrás de largura fixa sem `max-w-full`,
`grid-cols-≥4` na base mobile, fonte < 12px, alvo interativo com altura
própria < 44px, `<table>` sem wrapper rolável e `w-screen/100vw`,
indicando em quais larguras da matriz (320/360/390/768/1024/1280/1440) o
padrão morde. Estático não prova layout: conteúdo dinâmico e classes
montadas por variável escapam; achado = risco a confirmar na matriz
visual.

### Resultado (antes → depois das correções em arquivo limpo)

| Tipo | Antes | Depois | Leitura |
|---|---|---|---|
| Largura fixa estourando | 0 | 0 | Os 7 `min-w-[420–620px]` são tabelas dentro de `overflow-x-auto` (padrão correto: rola a tabela, não a página) — o script reconhece e não os conta. |
| `grid-cols-≥4` na base | 0 | 0 | Grades já nascem responsivas. |
| Tabela sem scroll | 3 | 3 | Ver propostas (arquivos sujos). |
| Alvo < 44px | 2 | 2 | Ver propostas (arquivos sujos). |
| Fonte < 12px | 16 | 13 | 3 corrigidas em arquivo limpo; 13 em arquivo sujo. |

Por página principal (home, explorar, políticos, votações, radar,
economia, contratos, escândalos, verificador, login, correção): nenhum
padrão de overflow horizontal estático nas larguras 320–1440. Os achados
restantes concentram-se em admin (fonte 9–10px em 7 pontos) e em
componentes de cidade/dossiê.

### Correções aplicadas (arquivos limpos)

- `client/components/ConnectionGraph.tsx:178` — legenda do grafo
  `text-[10px]` → `text-xs` (12px).
- `client/components/InteractiveMap.tsx:56` — tipo no popup do mapa
  `text-[10px]` → `text-xs`.
- `client/components/ScandalHomeExplorer.tsx:542` — chips de órgãos na
  home `text-[11px]` → `text-xs`.

## 3. Validação

- `node scripts/auditoria-responsiva-estatica.check.mjs` — OK.
- `npx vitest --run server/lista5/rodada1/orcamentoBundle.spec.ts
  server/lista5/rodada1/cacheHttp.spec.ts` — 14/14.
- Build do cliente OK antes e depois; `medir:bundle` dentro do
  orçamento nas duas medições.
- Typecheck (`npx tsc --noEmit`): limpo, exit 0 — rodado sobre a árvore
  já com o trabalho em andamento da frente de segurança.

## 4. Propostas para arquivos sujos (não editados — frente de segurança)

1. **Tabela sem wrapper rolável** (risco de overflow em 320/360/390/768
   com conteúdo largo): `client/components/lista3/rodada1/componentes.tsx:248`
   e `:311`; `client/components/lista4/rodada4/Componentes.tsx:46`.
   Correção: envolver em `<div className="overflow-x-auto">` (e, se a
   tabela precisar de respiro, `min-w-[520px]` nela, como no padrão
   `classeTabelaWrap`/`classeTabela` de `lista4/rodada3/comum.tsx`).
2. **Alvo de toque < 44px**: `client/components/GastosPublicos.tsx:404`
   (`<select className="h-9">`, 36px) e `client/pages/Votacao.tsx:68`
   (`<select className="h-10">`, 40px). Correção: `h-11`.
3. **Fonte < 12px restante (13)**: `ScandalDossier.tsx:1776`,
   `AdminDashboard.tsx` ×6 (incl. um `text-[9px]` em `:400`),
   `BackfillAdmin.tsx:530`, `Escandalos.tsx` ×3, `Explore.tsx` ×2.
   Correção: `text-xs`, como nas 3 já aplicadas. Admin é uso interno —
   prioridade menor, mas 9px é ilegível em qualquer tela.
4. **Link inline sem altura mínima** (fora do script, visto na triagem):
   `AdminDashboard.tsx:461` — `<a>` de texto puro (~20px de altura).
   Links inline em texto corrido têm exceção no WCAG, mas este é ação
   isolada; `inline-flex min-h-11 items-center` resolve.

## 5. Lacunas

- Sem matriz visual nova (sem navegador headless no ambiente): overflow
  por conteúdo real da API (nomes/ementas longas) só a matriz visual
  pega. Rodar `scripts/responsive-check.mjs` no próximo ambiente com
  Playwright, nas 7 larguras desta frente.
- Sem medição de rede real (LCP/INP em aparelho): os números são de
  bundle gzip local, não de campo.
- `Economia` (91 KB gzip) e `Escandalos` (87 KB) são os maiores chunks
  lazy — dentro do teto de 150 KB, mas são os próximos candidatos se
  crescerem (gráficos/grafo). Sem ação agora.

## 6. Segunda rodada (2026-12-13)

Fechadas as propostas da seção 4: 3 tabelas com `overflow-x-auto` +
`min-w-[520px]`, 2 selects `h-11`, link isolado do Admin `min-h-11` e
todas as fontes <12px restantes viraram `text-xs` (13 do script + 1 em
`BackfillAdmin.tsx:474`). Matriz estática refeita nas 7 larguras
(320/360/390/768/1024/1280/1440, 158 .tsx): **zero achados** de todos
os tipos; check do script OK. Bundle remedido após build completo:
inicial **141.701 B gzip** (teto 250.000), maior chunk Economia
91.162 B (teto 150.000), precache 1.865 B (teto 50.000) — variação de
+1.135 B sobre a primeira rodada inclui o trabalho simultâneo das
frentes de SEO/segurança na mesma árvore; sem regressão a corrigir.
Limite visual segue o da seção 2: sem Chromium/Playwright aqui,
nenhum resultado visual afirmado; última matriz visual válida
2026-12-12 (143 combinações).
