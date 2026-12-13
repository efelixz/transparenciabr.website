# Lista 5 — Rodada 2 (itens 6–10, acessibilidade e mobile)

Implementação local, sem commit/push/deploy, sem dado inventado. Frentes
paralelas trabalharam no mesmo repo (Rodada 1 em `App.tsx`/`vite.config.ts`/
`Index.tsx` lazy, SEO/confiança, operação); esta rodada não reverteu trabalho
alheio e fez uma única edição cirúrgica em arquivo compartilhado
(`client/pages/Index.tsx`, h1 no fallback do lazy da Rodada 1).

Validação: **86 testes passando** (`client/lib/lista5-a11y.spec.ts` 65 novos +
`client/lib/rodada4-a11y.spec.ts` 4 + `server/lista4/rodada4` 17) e **build do
cliente ok** (`vite build`, 10,59s). Typecheck do projeto: erros apenas em
arquivos de outras frentes em andamento (`vite.config.ts:48`, Rodada 1;
`server/lista5/rodada4/*.spec.ts`, operação) — nenhum nos arquivos desta
rodada; reexecutar o `tsc` após a integração das frentes.

**Conformidade WCAG não é prometida.** Não houve teste com leitor de tela real
(NVDA/VoiceOver/TalkBack), navegação só por teclado nas páginas montadas, nem
teste com pessoas. O que existe é auditoria estática executável + correções.

## 6. Contraste AA em todos os pares de tokens

- **Entregue:** `--destructive-foreground` de branco (`0 0% 100%`, **3,58:1**
  sobre `--destructive`, abaixo do AA) para texto escuro (`232 52% 9%`, mesmo
  do `--primary-foreground`): **5,32:1**. Escurecer o `--destructive` foi
  rejeitado porque ele também é texto sobre o fundo escuro
  (`text-destructive` em erros/alertas): hoje 5,45:1 sobre `--background` e
  4,94:1 sobre `--card`; escurecido cairia para ~3,35:1. Fonte-raiz fixa de
  `17px` trocada por `106.25%` (mesmo tamanho nominal, respeita a preferência
  do navegador). `THEME_TOKENS` em `client/lib/rodada4-a11y.ts` atualizado e o
  teste antigo que só exigia AA-large no par destrutivo agora exige AA normal.
- **Evidência:** `client/lib/lista5-a11y.spec.ts` lê os tokens **reais** de
  `client/global.css` e exige ≥4,5:1 em 27 pares de texto (foreground,
  card/popover, primary, secondary, muted sobre muted/background/card, accent,
  destructive nos dois sentidos, alert-*, status-*, sidebar-*) e ≥3:1 no anel
  de foco (11,66:1). Medidos: 4,94–17,74:1, todos AA. Auditoria da Lista 4
  reexecutada: **0 achados de contraste** (antes: 1 alta).
- **Lacuna:** `--border` (1,53:1) e `--input` (1,29:1) sobre o fundo ficam
  abaixo dos 3:1 de contraste não-textual (WCAG 1.4.11) — são bordas
  decorativas/de campo em tema escuro; reforçá-las muda a identidade visual e
  é decisão de design, não correção silenciosa. Cores fora dos tokens
  (ex.: `text-rose-300`, `bg-amber-500/10` espalhados pelas páginas) não são
  cobertas pelo teste de pares. Hover com opacidade (`bg-destructive/90`)
  não foi medido como par composto.

## 7. Hierarquia de títulos (um h1 por página)

- **Entregue:** o achado "Index sem `<h1>`" era heurística: o h1 da home vive
  no `ScandalHomeExplorer` ("Entenda os dados. Acompanhe o poder público."),
  primeiro título do `<main>`, antes dos h2 de Indicadores/Matérias/Ações.
  Com o lazy-load da Rodada 1, porém, a home nasceria sem h1 até o chunk
  chegar — adicionado h1 `sr-only` idêntico no fallback do `Suspense`
  (fallback e explorador nunca coexistem). Demais páginas principais já
  tinham exatamente um h1; `BlogPost` tem dois no fonte em ramos exclusivos
  (post não encontrado × post), o que o teste registra explicitamente.
- **Evidência:** teste exige exatamente um `<h1>` no fonte de 17 páginas
  principais, o par exclusivo da home, e nenhum h1 concorrente em
  Header/Footer.
- **Lacuna:** ordem real dos títulos no DOM renderizado (subcomponentes
  definidos antes do componente da página invertem a ordem no fonte, ex.
  Economia/Escândalos/Explore) e saltos de nível dentro de cards (h1→h3 em
  listagens) não foram verificados em página montada — exige render/leitor
  de tela. Páginas novas das outras frentes (`Cobertura`, `ComoTrabalhamos`)
  não entraram na lista do teste; incluir na integração.

## 8. Rótulos visíveis e foco visível

- **Entregue:** campos sinalizados na Lista 4 ganharam `<label>` **visível**
  com `htmlFor`/`id` (antes só `aria-label` ou `sr-only`): Explore (busca +
  Tipo/Casa/Partido/UF/Órgão/Ordenar), Votações (busca/Casa/Tipo/Situação/
  Ordenar), PoliticoProfile (Buscar votação/Filtrar por voto), Dossiês
  (Período/Título/Fontes/Canal de envio/Destinatário, ids únicos por item).
  Busca do menu móvel do Header ganhou rótulo visível; hambúrguer ganhou
  `focus-visible:ring` explícito (antes dependia só da regra global);
  filtros de Escândalos (Veículo/Período/Ordenar, já rotulados) ganharam
  `id`/`htmlFor`. Foco visível global (`:focus-visible` com outline) já
  existia e foi mantido; Button/Input/Header/Footer têm `focus-visible:`
  próprio, verificado em teste.
- **Evidência:** teste verifica cada rótulo visível (não `sr-only`) e a regra
  global de foco. Auditoria da Lista 4 reexecutada sobre 10 páginas:
  **média caiu de 12 para 3** — e os 3 restantes (Escândalos) são falso
  positivo confirmado da heurística: dois campos têm `aria-label` (o `=>` do
  `onChange` quebra a regex da auditoria) e o checkbox é envolto em
  `<label>` visível.
- **Lacuna:** buscas com `aria-label` sem rótulo visível permanecem onde o
  desenho não comporta (busca desktop do Header, busca de Escândalos e do
  chat do caso, busca de Políticos com `sr-only`); são acessíveis a leitor
  de tela, mas não têm texto visível permanente. Ordem de tabulação e
  armadilhas de foco em modais/drawers não foram testadas em página montada.

## 9. Alvos de toque ≥ 44px e espaçamento mobile

- **Entregue:** `Input` base de `h-10` (40px) para `min-h-11`; busca desktop
  do Header `h-10`→`h-11`; selects/inputs de Votações e PoliticoProfile
  `h-10`→`h-11`; chat do caso em Escândalos (input e botão de enviar) para
  `min-h-11`/`min-w-11` e texto `text-xs`→`text-sm`; destinatário de Dossiês
  sem `min-w-64` forçado no mobile (`min-w-0`, `sm:min-w-64`). Já estavam
  ≥44px e foram verificados: Button (sm `min-h-11`, padrão `min-h-12`, ícone
  `h-12 w-12`), navegação desktop/mobile e logo do Header (`min-h-11`),
  hambúrguer `h-12 w-12`, links do Footer (`min-h-11`), CTAs da home.
  Com a raiz a 106,25%, `min-h-11` ≈ 46,8px reais.
- **Evidência:** teste fixa os tamanhos do Button/Input/Header/Footer e a
  ausência de `h-10` residual nos filtros corrigidos.
- **Lacuna:** chips/badges clicáveis e links inline dentro de texto corrido
  pelo site não foram auditados um a um (a matriz de 2026-12-12 media até 7
  alvos <40px/rota, em grande parte chips/filtros); sem render, não afirmo
  que zeraram. Checkbox de Escândalos segue 20px visual dentro de label de
  44px (alvo efetivo é o label).

## 10. Matriz responsiva em 7 larguras

- **Entregue:** verificação **estática automatizada** nas larguras 320, 360,
  390, 430, 768, 1024 e 1440px sobre home/explorador, 10 páginas principais,
  Header e Footer: viewport responsivo declarado; nenhuma largura fixa mínima
  (`min-w-[Npx]`) maior que a viewport fora de contêiner com
  `overflow-x-auto` (único caso: tabela de Contratos, `min-w-[520px]` dentro
  de rolagem horizontal); nenhuma grade de 3+ colunas sem breakpoint em
  larguras <768px.
- **Evidência:** 7 testes (um por largura) em `lista5-a11y.spec.ts`, passando.
- **Lacuna nomeada:** **o harness Playwright não está disponível neste
  ambiente** (sem `playwright-core`, sem Chromium, sem
  `/tmp/responsive-harness`), portanto **não houve matriz visual nesta
  rodada**: overflow horizontal renderizado, elementos cortados, screenshots
  e `Invalid Date` nas 7 larguras **não foram verificados** e nenhum
  resultado visual é afirmado. A última matriz visual válida continua a de
  2026-12-12 (143 combinações, `docs/TESTES_RESPONSIVOS.md`), anterior a
  estas mudanças de rótulo/alvo — os rótulos visíveis adicionam altura aos
  filtros e precisam de conferência visual. Para rodar:
  `PLAYWRIGHT_CORE_PATH=... node scripts/responsive-check.mjs <url>` após o
  build, conforme `docs/TESTES_RESPONSIVOS.md`.

## Achado residual registrado (não corrigido)

`text-xs` segue em 110 ocorrências nas 10 páginas auditadas (Escândalos 43,
PoliticoProfile 21, Explore 16, Votações 10, Index 9, Verificador 7, Dossiês
3, Economia 1) — em grande parte metadado/badge, mas sem revisão visual não
dá para afirmar que nenhum é texto de leitura. Não foi feito bump global
para não quebrar badges sem conferência visual; fica para a matriz visual.

## Arquivos tocados nesta rodada

- `client/global.css` — `--destructive-foreground`, fonte-raiz em %
- `client/lib/lista5-a11y.spec.ts` — **novo**, 65 testes (itens 6–10)
- `client/lib/rodada4-a11y.ts`, `client/lib/rodada4-a11y.spec.ts` — token e AA normal
- `client/components/ui/input.tsx` — `min-h-11`
- `client/components/Header.tsx` — busca `h-11`, foco do hambúrguer, rótulo da busca móvel
- `client/pages/Explore.tsx`, `client/pages/Votacoes.tsx`,
  `client/pages/PoliticoProfile.tsx`, `client/pages/Dossies.tsx` — rótulos visíveis + alvos
- `client/pages/Escandalos.tsx` — ids dos filtros, alvo do chat
- `client/pages/Index.tsx` — h1 `sr-only` no fallback do lazy (edição cirúrgica)
- `docs/LISTA5_RODADA2.md` — este documento
