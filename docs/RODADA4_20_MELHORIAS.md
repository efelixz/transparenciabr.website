# Rodada 4 das 20 melhorias — itens 16 a 20

Escopo respeitado: só arquivos novos em `server/rodada4/**`,
`client/components/rodada4/**`, `client/lib/rodada4-*`, este doc e
`scripts/rodada4-*`. Nenhum arquivo compartilhado foi editado; a integração
(App.tsx, server/index.ts, páginas, global.css) é do coordenador, com os
patches precisos listados em cada item. Sem commit/push/deploy, sem banco de
produção, sem dado inventado: tudo recebe dado já coletado por injeção.

Nota de arquitetura: os núcleos puros de timeline/card/contraste vivem em
`client/lib/rodada4-*.ts` (uma implementação só) e `server/rodada4/*`
reexporta/adapta — `shared/` estava fora das áreas permitidas desta rodada.
Se o coordenador preferir, mover os três núcleos para `shared/` é mecânico.

---

## 16. Linha do tempo da pessoa

**Entregue**
- `client/lib/rodada4-timeline.ts` — núcleo puro: tipos
  (cargo/eleição/voto/processo/notícia), camada oficial × notícia rotulada,
  ordenação cronológica com desempate determinístico, deduplicação por
  tipo+data+título+fonte mantendo a ocorrência com mais detalhe, rejeição de
  fato sem fonte, evento sem data válida fora da cronologia (`semData`),
  rótulo de data em pt-BR.
- `server/rodada4/timeline.ts` — `buildPersonTimeline(blocks)` mapeia os
  blocos da ficha (cargos, eleições, votos marcantes, processos, notícias)
  para eventos e lista `gaps` (blocos sem registro coletado). Processo
  carrega status + aviso "monitoramento/investigação não é condenação".
- `client/components/rodada4/LinhaDoTempoPessoa.tsx` — `<ol>` com
  `<time dateTime>`, fonte por evento (link com aviso sr-only de nova aba),
  filtro por camada com `aria-pressed`, seção "Sem data informada pela
  fonte" e lacunas explícitas.

**Evidência** — testes: `client/lib/rodada4-timeline.spec.ts` (5),
`server/rodada4/timeline.spec.ts` (2), componente em
`client/components/rodada4/rodada4.spec.tsx`.

**Lacuna** — não busca dado: depende dos blocos já coletados. "Votos
marcantes" precisa de critério editorial do coordenador (ex.: votações de
PEC/PL relevante); aqui entra o que for passado, sem ranking inventado.
Datas de cargo/eleição/processo só aparecem se a importação as tiver.

**Integração (coordenador)**
1. Na ficha (`PoliticoProfile.tsx`), montar os blocos a partir do detalhe já
   carregado + votos nominais + notícias, chamar `buildPersonTimeline`
   (ou `buildTimeline` no cliente) e renderizar `<LinhaDoTempoPessoa/>`
   numa aba/seção "Linha do tempo".
2. Opcional: rota `GET /api/politicos/:id/linha-do-tempo` reusando o
   adaptador, para cache/compartilhamento.

**Pós-deploy** — conferir com uma ficha real se datas de mandato/eleição
vêm preenchidas; onde não vierem, a UI mostra lacuna (esperado).

## 17. Card de compartilhamento "como votou"

**Entregue**
- `client/lib/rodada4-vote-card.ts` — `buildVoteCardSvg(input)`: SVG
  1200×630 gerado localmente, político/matéria/voto/data/fonte no rodapé,
  escape XML total, URL só http(s), quebra de linha sem cortar palavra,
  texto alternativo completo. Faltando campo obrigatório, recusa gerar e
  lista os faltantes — nunca voto presumido. Sem foto externa (direito de
  imagem/hotlink).
- `client/components/rodada4/CardComoVotou.tsx` — pré-visualização com
  `alt` completo + download do SVG; sem dado, mostra a lacuna.
- `server/rodada4/voteCard.ts` — `createVoteCardHandler(resolve)` pronto
  para `GET /api/como-votou.svg`: 200 `image/svg+xml`, 422 com faltantes,
  404 se o voto não está nas fontes importadas.

**Evidência** — `client/lib/rodada4-vote-card.spec.ts` (4, incl. escape e
recusa), componente e rota em specs da rodada.

**Lacuna** — SVG, não PNG: redes que exigem raster precisam converter
(cliente via canvas ou servidor). Não foi feito para não adicionar
dependência sem aprovação. Ementa só entra se vier fiel da fonte
(`matterSummary` opcional).

**Integração** — botão "Compartilhar como votou" na lista de votos
(`Votacao.tsx`/`PoliticoProfile.tsx`) passando os campos do voto nominal já
exibido; ou registrar a rota com resolver sobre os votos importados.

**Pós-deploy** — testar o download e a leitura do card fora do site
(fonte e data precisam continuar legíveis no rodapé).

## 18. Correção cidadã com prova

**Entregue**
- `server/rodada4/correction.ts` — modelo + fila: nasce `pendente`, nunca
  publica direto; prova com link http(s) obrigatória; anti-spam (honeypot,
  tempo mínimo de preenchimento 3s, rate-limit por janela deslizante,
  limites de tamanho); máquina de estados
  (pendente→em_revisao→aceita/rejeitada/precisa_mais_prova) com
  justificativa obrigatória e trilha append-only; aceitar registra que a
  correção do dado é ato separado, com fonte. Persistência injetada
  (`CorrectionStore`; `InMemoryCorrectionStore` só para teste/dev).
- `server/rodada4/correctionRoute.ts` — `POST /` público (201 pendente /
  422 / 429), `GET /fila` e `POST /:id/decisao` só com `requireReviewer`
  injetado; sem revisor configurado, 501 (fechado por padrão).
- `client/components/rodada4/FormularioCorrecao.tsx` — labels ligados,
  erros com `aria-describedby`/`role="alert"`, honeypot fora da tabulação,
  sucesso dizendo que entrou na fila.

**Evidência** — `server/rodada4/correction.spec.ts` (5),
`server/rodada4/routes.spec.ts` (correção pendente, sem prova 422, fila
501 sem revisor), formulário em `rodada4.spec.tsx`.

**Lacuna** — falta a tabela Postgres + migração, notificação ao revisor,
captcha/WAF (anti-spam aqui é básico, como pedido) e a tela de revisão no
admin. E-mail de contato é opcional e fica só no pedido (LGPD: definir
retenção antes de ligar).

**Integração**
1. Criar tabela `correction_requests` (campos do modelo + `trail` JSONB) e
   implementar `CorrectionStore` sobre o pool existente.
2. `app.use("/api/correcoes", createCorrectionRouter({ store, limiter, rateLimitKey, requireReviewer: requireAdmin }))`
   — `rateLimitKey` deve ser hash do IP, nunca IP puro gravado.
3. Plugar `<FormularioCorrecao onSubmit={...POST /api/correcoes}/>` na
   página `/correcao` (hoje ela só orienta enviar e-mail — manter o e-mail
   como canal alternativo) e link "Pedir correção" nas fichas com
   `initialPageUrl`.

**Pós-deploy** — enviar um pedido de teste, decidir na fila e confirmar que
nada muda no site até a correção manual com fonte.

## 19. Export CSV + API pública

**Entregue**
- `server/rodada4/csvExport.ts` — CSV RFC 4180 com BOM/CRLF, escape de
  aspas/vírgula/quebra, anti formula-injection (`= + - @` ganham prefixo),
  remoção automática de coluna sensível (cpf/documento/hash/senha/token…)
  mesmo se configurada, máscara de valor com cara de CPF.
- `server/rodada4/publicApi.ts` — router somente-leitura pronto:
  `GET /api/publico/v1` (documentação JSON com endpoints, limites e texto
  de citação), `GET /:slug` (JSON, só colunas públicas e não sensíveis),
  `GET /:slug.csv` (download com `X-Fonte-Primaria`). `limit` clampado a
  500 (padrão 100), rate-limit injetado, cache público de 5 min. Providers
  injetados — nenhum acesso a banco aqui.

**Evidência** — `server/rodada4/csvExport.spec.ts` (4) e
`server/rodada4/publicApi.spec.ts` (5, HTTP real: JSON/CSV sem hash nem
campo interno, 404 sem inventar). O teste pegou e corrigiu vazamento de
coluna sensível no JSON antes da entrega.

**Lacuna** — datasets reais ainda não ligados (dependem das tabelas
importadas e da decisão de quais colunas são públicas por conjunto);
sem chave de API/versionamento além do `/v1`; sem export completo
(streaming) — paginação é o caminho de uso em massa.

**Integração**
```ts
app.use("/api/publico/v1", createPublicApiRouter({
  datasets: [
    { slug: "politicos", title: "Políticos", description: "…",
      primarySource: "TSE / Câmara dos Deputados / Senado Federal",
      columns: ["nome", "cargo", "partido", "uf", "fonte", "fonte_url"],
      fetchRows: (limit, offset) => /* SELECT … LIMIT/OFFSET */ },
    // votacoes, contratos (PNCP)…
  ],
  limiter, rateLimitKey,
}));
```
Regra: toda linha precisa de `fonte`/`fonte_url`; conjunto vazio retorna
lista vazia, nunca estimativa.

**Pós-deploy** — baixar um CSV real, abrir em planilha (acentos/fórmulas),
e conferir que nenhuma coluna de documento/hash existe nos datasets.

## 20. Acessibilidade

**Entregue**
- `client/lib/rodada4-a11y.ts` — contraste WCAG (hex e token HSL do tema),
  níveis AA/AAA, classe de foco visível padrão e alvo mínimo.
- `client/components/rodada4/Acessibilidade.tsx` — `SkipLink` e
  `TabsAcessiveis` (tablist, `aria-selected`, tabindex itinerante, setas/
  Home/End) prontos para plugar.
- `scripts/rodada4-a11y-audit.mjs` — auditoria estática somente-leitura
  das 26 páginas (`node scripts/rodada4-a11y-audit.mjs [--json]`).
- Teste automatizado de contraste dos tokens atuais
  (`client/lib/rodada4-a11y.spec.ts`): se um token quebrar AA, falha.

**Evidência (auditoria de 2026-12-12, código atual)**
- Contraste dos pares principais **passa AA** com folga: foreground/
  background 17,74:1; muted/background 9,41:1; muted/card 8,53:1;
  primary/background 11,66:1; primaryForeground/primary 11,38:1.
  **Exceção**: branco sobre `--destructive` = 3,58:1 (só AA texto grande);
  `text-destructive` sobre background = 5,45:1 (ok). Ou seja: botão/badge
  destrutivo com texto branco pequeno não passa AA normal.
- Já bons: `lang="pt-BR"` (index.html:2), `:focus-visible` global e
  `prefers-reduced-motion` (global.css:76,85), h1 em todas as páginas
  (home via ScandalHomeExplorer.tsx:849), labels/aria-label na maioria dos
  campos, alvos `min-h-11` predominantes.
- Achados: 37 no script — 14 páginas sem `id="main-content"`, sem
  skip-link global, abas da ficha sem semântica de tab, 6 `outline-none`
  sem anel substituto (admin), `target="_blank"` sem `rel`/aviso em
  várias linhas (conferir caso a caso; parte tem rel na linha seguinte).

**Lacuna** — auditoria estática não substitui axe no navegador nem teste
com leitor de tela/teclado nas rotas críticas; gráficos/mapa
(InteractiveMap, Economia) precisam de alternativa textual conferida à mão.

**Patches precisos para o coordenador (arquivos existentes — não editados aqui)**
1. `client/App.tsx:51` — importar `SkipLink` de
   `@/components/rodada4/Acessibilidade` e renderizar `<SkipLink />` logo
   após `<BrowserRouter>` (antes do Suspense). Motivo: teclado/leitor de
   tela pulam o cabeçalho em toda rota.
2. Adicionar `id="main-content"` ao `<main>` das 14 páginas sem ele:
   AdminDashboard, BackfillAdmin, Configuracoes, CriarConta, Dashboard,
   Explore (`Explore.tsx:306`), Login, NotFound, Perfil, Privacidade,
   RecuperarConta, Termos (`Termos.tsx:10`), Votacao (`Votacao.tsx:144`),
   Votacoes (`Votacoes.tsx:166`). Motivo: alvo do skip-link.
3. `client/pages/PoliticoProfile.tsx:930-947` — trocar o bloco de botões
   de aba por `<TabsAcessiveis tabs={tabs} activeId={activeTab}
   onChange={(id) => setActiveTab(id as TabType)} ariaLabel="Seções da
   ficha" />` e dar `role="tabpanel"` + `id="aba-painel-<id>"` +
   `aria-labelledby="aba-<id>"` ao contêiner de cada aba. Motivo:
   semântica de tab e navegação por setas.
4. `client/pages/AdminDashboard.tsx:634,646` e
   `client/pages/BackfillAdmin.tsx:363,374,384,432` — trocar
   `focus:outline-none` por
   `focus:outline-none focus-visible:ring-2 focus-visible:ring-primary`
   (ou usar `FOCUS_VISIBLE_CLASS`). Motivo: foco visível (WCAG 2.4.7);
   hoje só a borda muda de cor.
5. `client/global.css:29-30` (decisão de design) — escurecer
   `--destructive` (ex.: baixar lightness até branco passar 4,5:1) **ou**
   garantir que texto branco sobre destrutivo seja só grande/negrito.
   Conferir badges de voto "Não" (Votacao.tsx:105) e botões destrutivos.
6. `target="_blank"` sem `rel="noreferrer"` na mesma tag — conferir e
   padronizar com aviso sr-only "(abre em nova aba)": CriarConta.tsx:361,
   363; Economia.tsx:265,312,766; Escandalos.tsx:532; Index.tsx:111;
   PoliticoProfile.tsx:441,757,791,1141,1372; Verificador.tsx:511;
   Votacoes.tsx:403.
7. Alvos de 40px (`h-10`) abaixo do padrão 44px do site:
   Votacao.tsx:67 (select), PoliticoProfile.tsx:1302-1303 (busca/select
   de votos), Header.tsx:158 (busca desktop) — trocar `h-10` por
   `min-h-11`. Motivo: WCAG 2.5.8/consistência.
8. `client/App.tsx:52` — fallback do Suspense sem `role="status"`:
   adicionar `role="status"` ao div "Carregando página..." para leitor de
   tela anunciar a troca de rota.

**Pós-deploy** — rodar axe/Lighthouse nas rotas `/`, `/politicos`,
`/politicos/:id`, `/votacoes`, `/correcao`; navegar só com teclado
(skip-link → abas com setas → formulário de correção).

---

## Testes desta rodada

Somente arquivos novos (não rodar a suíte inteira aqui por concorrência):

```
npx vitest --run client/lib/rodada4-timeline.spec.ts client/lib/rodada4-vote-card.spec.ts \
  client/lib/rodada4-a11y.spec.ts client/components/rodada4/rodada4.spec.tsx \
  server/rodada4/correction.spec.ts server/rodada4/csvExport.spec.ts \
  server/rodada4/publicApi.spec.ts server/rodada4/timeline.spec.ts server/rodada4/routes.spec.ts
node scripts/rodada4-a11y-audit.mjs
```

Resultado na entrega (2026-12-12): **39 testes passando em 9 arquivos**;
auditoria estática com 37 achados listados no item 20; `tsc --noEmit` sem
erros nos arquivos `rodada4` (erros de outras frentes em paralelo não
foram avaliados aqui).
