# Lista 4 — Rodada 4 (itens 16–20, cidadão no comando)

Implementação local isolada, sem commit/push/deploy, sem dado inventado,
sem envio externo. Código somente em `server/lista4/rodada4/`,
`client/components/lista4/rodada4/` e este documento. Nenhum arquivo
compartilhado foi editado (`server/index.ts`, `client/App.tsx`,
`package.json`, `public/sw-lista2.js`, `client/global.css` intactos).

Validação: **24 testes passando** (17 servidor + 7 cliente,
`npx vitest --run server/lista4/rodada4 client/components/lista4/rodada4`)
e **typecheck do projeto limpo** (`npx tsc --noEmit`, exit 0, após corrigir
um erro de tipo em `req.params.id` apontado pela primeira rodada do tsc).
Nenhum build foi rodado nesta rodada (medição sobre o `dist/` existente).

Regra de leitura: código local pronto ≠ cobertura em produção. Cada item
só conta para o cidadão após integração + deploy + fonte ligada +
verificação na rota pública.

## Integração (coordenador)

Servidor, em `server/index.ts`:

```ts
import { createLista4Rodada4Router } from "./lista4/rodada4";
app.use("/api/lista4/rodada4", createLista4Rodada4Router({
  carregarComparacao, // (indicadorId, ibges) => ValorCidade[]
  carregarFicha,      // (id) => FichaExportavel | null
  carregarBundle,     // () => ArquivoBundle[] da carga inicial medida
}));
```

Rotas só de leitura: `GET /comparacao-cidades?indicador=&ibge=a,b`,
`GET /exportar/:id.csv`, `GET /exportar/:id.html` (imprimível/PDF),
`GET /desempenho`, `GET /offline.html`. Sem loaders, lacuna explícita.

Cliente (`client/components/lista4/rodada4/`, exportado pelo `index.ts`):
`ComparacaoCidades` na página de município/comparação; `AlertasContrato`
na página da cidade (contratos vêm da fonte já coletada, ex. PNCP);
`ExportarFicha` em qualquer ficha que tenha fonte; `EscalaFonte` no
header/configurações; `PaginaOffline`/`OrcamentoBundle` onde couber.
Service worker: somar `PREFIXOS_NUNCA_CACHE_EXTRA` e as recusas de
`respostaCacheavelSegura` ao `public/sw-lista2.js` (arquivo compartilhado,
não editado aqui) e, se quiser, trocar `public/offline.html` por
`gerarPaginaOfflineHtml()`.

## 16. Modo comparação de cidades

- **Entregue:** `compararCidades()` (`server/lista4/rodada4/comparacaoCidades.ts`)
  + componente `ComparacaoCidades`. Mesma régua obrigatória: indicador,
  definição ou unidade divergentes **recusam** a comparação. Período
  divergente exibe lado a lado marcado **não-comparável**, sem diferença
  calculada. Lacuna é visível ("sem dado na fonte — lacuna, não é zero");
  valor sem fonte oficial válida não aparece. Nenhum campo declara
  vencedora/ranking/melhor; a única aritmética é a amplitude rotulada,
  só quando comparável. Fonte de cada linha ao lado do valor.
- **Evidência:** testes cobrem recusa por régua divergente, período
  divergente, lacuna ≠ zero e ausência de campo de vencedora.
- **Lacuna:** nenhum indicador municipal foi ligado ainda; sem
  `carregarComparacao` a rota responde lacuna. Depende de coletor com
  definição/unidade/período declarados pela fonte (ex. SICONFI/IBGE).
- **Pós-deploy:** ligar loader, verificar na rota com duas cidades reais
  e uma lacuna real.

## 17. Alertas de contrato novo na sua cidade

- **Entregue:** `server/lista4/rodada4/alertasContrato.ts` + componente
  `AlertasContrato`. Opt-in explícito local (caixa nunca pré-marcada),
  fila/outbox deduplicada por assinatura+contrato, só cidade assinada,
  só contrato com fonte https oficial. **Nenhum envio externo:** canal
  diferente de `local` é recusado em código e `tentarEnvioExterno()`
  recusa sempre; aviso nasce com `enviadoEm: null`. Descadastro para na
  hora e **não reativa silenciosamente** — voltar exige novo consentimento
  posterior ao cancelamento. Sem rota de escrita pública.
- **Evidência:** testes de opt-in, recusa de canal e-mail/push, dedupe,
  cancelada não recebe, reativação sem novo consentimento recusada.
- **Lacuna:** persistência no aparelho (localStorage/IndexedDB) e a fonte
  de contratos novos por cidade ainda não estão ligadas; hoje o componente
  recebe a lista por props e guarda estado em memória. Canal externo
  (e-mail/push/WhatsApp) **não existe** e exigiria decisão, provedor, base
  legal e descadastro no canal.
- **Pós-deploy:** persistir assinatura/fila localmente, alimentar com
  contratos coletados (PNCP) e testar descadastro ponta a ponta.

## 18. Exportar qualquer ficha em PDF/CSV com fonte e data

- **Entregue:** `server/lista4/rodada4/exportacao.ts` + `ExportarFicha`.
  CSV RFC 4180 (aspas, CRLF) com anti-injeção de fórmula (célula iniciada
  por `= + - @ | %`, mesmo após espaços, ganha prefixo `'`; número de
  verdade não é alterado). Coluna sensível (cpf, e-mail, senha, token,
  telefone, chave_pix etc.) **recusa o export inteiro**. PDF sem
  dependência nova: HTML imprimível autossuficiente (sem script, sem
  recurso externo, conteúdo escapado) para "salvar como PDF" — nenhuma
  lib foi adicionada, logo nada a justificar em `package.json`. Rodapé
  com **fonte + data de coleta** obrigatório nos dois formatos (no HTML,
  também em `tfoot` para repetir na impressão); export sem fonte oficial
  identificada é recusado (422 na rota), nunca sai "sem fonte".
  Estimativa, quando houver, vai rotulada no rodapé.
- **Evidência:** testes de quoting, anti-injeção, recusa sem fonte e com
  coluna sensível, escape de HTML, rodapé presente.
- **Lacuna:** nenhuma ficha real está ligada ao `carregarFicha`; PDF é
  HTML imprimível, não PDF binário gerado no servidor.
- **Pós-deploy:** ligar fichas reais (político, cidade, contrato),
  conferir o arquivo baixado e a impressão.

## 19. Acessibilidade reforçada

- **Entregue:** auditoria estática executável
  (`server/lista4/rodada4/acessibilidade.ts`, roda em teste/CI sobre as
  páginas reais e o `global.css`), correções nos componentes desta rodada
  (landmarks/rótulos, `caption`+`scope` em tabela, foco visível, alvo
  ≥44px, `aria-pressed`, alertas anunciados), `EscalaFonte` (100/125/150%
  na raiz, em %) e `RelatorioAcessibilidade` com severidade.
- **Evidência (auditoria rodada em 2026-12-13 sobre 10 páginas
  principais):** resumo **0 alta, 12 média, 67 baixa** (ocorrências).
  - **Alta — contraste:** `destructive-foreground/destructive` =
    **3,58:1**, abaixo do AA de 4,5:1 para texto normal. Os demais pares
    medidos passam com folga: foreground/background 17,74:1,
    muted-foreground/background 9,41:1, primary-foreground/primary
    11,38:1, foreground/card 16,08:1, muted-foreground/card 8,53:1.
    Correção é no token (`client/global.css`, compartilhado — não editado
    aqui): escurecer `--destructive` ou usar texto grande/negrito onde ele
    é fundo.
  - **Média — escala de fonte:** `html { font-size: 17px }` fixo no
    `global.css` sobrescreve a preferência do navegador; preferir `%`.
    O `:focus-visible` global existe (sem achado de foco global).
  - **Média — campo sem rótulo visível no código:** Explore 6, Votações 2,
    PoliticoProfile 2, Dossiês 1. Heurística estática: pode haver
    `<label htmlFor>` fora da tag — confirmar manualmente antes de corrigir.
  - **Média — Index sem `<h1>`** detectado no fonte da página.
  - **Baixa — `text-xs` (12px):** 67 ocorrências somadas (PoliticoProfile
    21, Explore 16, Votações 10, Index 9, Verificador 7, Dossiês 3,
    Economia 1) — conferir se é só metadado, não texto de leitura.
  - Sem achados de `img` sem `alt`, clique em div/span sem semântica,
    página sem `<main>` ou `outline-none` sem substituto nas 10 páginas.
- **Lacuna nomeada:** isto é auditoria estática de código. **Não é
  promessa de conformidade WCAG** — falta teste com leitor de tela real
  (NVDA/VoiceOver/TalkBack), navegação só por teclado nas páginas
  montadas e teste com pessoas. Correções em páginas/`global.css` são de
  arquivos compartilhados e ficam para a integração.
- **Pós-deploy:** corrigir token destrutivo e fonte-raiz, confirmar os
  campos sem rótulo, rodar leitor de tela nas páginas principais.

## 20. Desempenho e offline leve

- **Entregue:** `server/lista4/rodada4/desempenho.ts` estendendo a
  política da Lista 2 sem quebrá-la: `decidirCacheSeguro()` soma recusas
  (`/api` sem barra, `/conta`, `/sessao`, `/auth`, `/minha-conta`,
  requisição com Authorization) e `respostaCacheavelSegura()` soma
  `no-cache` e `Vary: Cookie` às recusas existentes (Set-Cookie, private,
  no-store, status ≠ 200, tipo ≠ basic). Cache nunca guarda
  API/conta/sessão/admin. Orçamento declarado em código
  (`ORCAMENTO_BUNDLE`: carga inicial ≤ 250 KB gzip, chunk único ≤ 150 KB
  gzip, precache ≤ 50 KB herdado da Lista 2) com `avaliarBundle()` /
  `avaliarPrecache()`. Página offline honesta acessível
  (`gerarPaginaOfflineHtml()` + `PaginaOffline`): sem dado velho
  disfarçado de atual, sem recurso externo.
- **Evidência (números reais medidos, sem inventar):** medição sobre o
  `dist/spa` existente, build de **2026-12-13 13:49 UTC** (não rodei
  build nesta rodada para não conflitar com as frentes paralelas).
  - Carga inicial (arquivos referenciados no `dist/spa/index.html`:
    index.html + index.js + rolldown-runtime + graph-vendor + react-core
    + scandal-dossier + vendor + index.css): **1.422.074 bytes brutos,
    390.455 bytes gzip — acima do orçamento de 250.000 gzip.**
  - Maiores chunks da carga inicial: `graph-vendor` 499.477 B /
    159.560 gzip (**acima do teto de chunk de 150.000 gzip**),
    `react-core` 487.573 / 132.470, `index` 177.364 / 40.810,
    `scandal-dossier` 142.722 / 35.285, `index.css` 101.888 / 17.934.
    `graph-vendor` e `scandal-dossier` são pré-carregados já na home —
    candidatos a lazy-load por rota é a maior alavanca medida.
  - Total de JS+CSS+HTML em `dist/spa/assets` + `index.html`:
    1.718.767 B brutos, 482.828 gzip (todas as rotas, não só a inicial).
  - Precache: `/offline.html` 1.350 B + `/manifest.json` 515 B =
    **1.865 B, dentro do orçamento de 50.000**. Service worker atual
    4.458 B (teto 15.000 da Lista 2). Ícones `icon-192.png`/`icon-512.png`
    têm 509.697 B cada e seguem fora do precache (recomprimir antes de
    qualquer precache de ícone).
- **Lacuna:** orçamento está **estourado na carga inicial** — declarar o
  orçamento não o cumpre. As recusas adicionais de cache ainda não estão
  no `public/sw-lista2.js` (compartilhado). Sem medição de campo
  (Lighthouse/Web Vitals em aparelho real) nesta rodada.
- **Pós-deploy:** aplicar recusas extras no SW, lazy-load de
  graph-vendor/scandal-dossier fora da home, recomprimir ícones, medir
  de novo e só então declarar orçamento cumprido.

## Arquivos criados

- `server/lista4/rodada4/comparacaoCidades.ts`, `alertasContrato.ts`,
  `exportacao.ts`, `acessibilidade.ts`, `desempenho.ts`, `index.ts`,
  `rodada4.spec.ts` (17 testes)
- `client/components/lista4/rodada4/Componentes.tsx`, `comum.ts`,
  `index.ts`, `rodada4.spec.tsx` (7 testes)
- `docs/LISTA4_RODADA4.md` (este documento)

Nota de duplicação consciente: `client/.../comum.ts` espelha regras do
servidor (CSV anti-injeção, opt-in local, fonte válida) porque cliente não
importa código de servidor — mesmo precedente do PWA da Lista 2. Se um dia
`shared/` puder ser tocado, unificar lá.
