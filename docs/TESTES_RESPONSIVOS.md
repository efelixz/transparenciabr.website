# Testes responsivos

Matriz automatizada com Playwright (Chromium headless) via `scripts/responsive-check.mjs`.
O script não adiciona dependência ao projeto: usa `playwright-core` instalado fora do
repositório (variável `PLAYWRIGHT_CORE_PATH`) ou resolvível no ambiente.

## Como rodar

```bash
npx -y pnpm@11.25.0 build
# sirva dist/spa (ou rode o app completo com banco local) e aponte a URL:
PLAYWRIGHT_CORE_PATH=/tmp/responsive-harness/node_modules/playwright-core \
  node scripts/responsive-check.mjs http://127.0.0.1:4173
```

Saída: `reports/responsive/<timestamp>/` com um screenshot por combinação
(`<rota>-<largura>x<altura>.png`) e `relatorio.json` com overflow horizontal,
elementos cortados fora da viewport, `Invalid Date` visível, alvos de toque
menores que 40px, erros de console e status HTTP.

## Matriz executada (2026-12-12)

Viewports (13): 320x568, 360x800, 375x667, 390x844, 412x915, 430x932,
768x1024, 820x1180, 1024x768, 1280x720, 1366x768, 1440x900, 1920x1080.

Rotas (10): `/`, `/explorar`, `/politicos`, `/votacoes`, `/radar-regional`,
`/economia`, `/contratos?state=SP&city=São Paulo` (visão local), `/escandalos`,
`/verificador`, `/login`. Total: 130 combinações por rodada.

Ambiente da rodada: build de produção servido estaticamente, com `/api/*`
respondendo 503 no harness. Portanto as páginas foram testadas nos estados de
carregamento/erro/vazio e no layout real, mas **não** com dados reais de produção,
nem dashboard autenticado, nem perfil de político com dados (exige banco local
semeado). Erros de console da rodada são, em sua maioria, as respostas 503 do
harness. O componente “Como isso te afeta?” aparece dentro dos cards de contrato
com dados; sem API ele não é renderizado nesta rodada — a cobertura dele é por
teste de componente (`client/components/ComoIssoTeAfeta.spec.tsx`).

## Resultados

Primeira rodada válida (`reports/responsive/2026-12-12T04-06-14-739Z`):
130 combinações, 0 erros de navegação, 0 overflow horizontal detectado por
`scrollWidth`, 0 `Invalid Date`. Inspeção visual dos screenshots encontrou,
porém, o título da home cortado à direita em 320px (overflow oculto mascarava
no `scrollWidth`). Correções aplicadas:

- Hero da home: `min-w-0` no grid e na coluna, título com `break-words` e
  tamanho menor em telas muito estreitas.
- Script ganhou métrica de elementos cortados (`clipped`) para não depender só
  de `scrollWidth`.

Alvos de toque menores que 40px existem em todas as rotas (máximo por rota na
rodada: home 25, explorar 16, verificador 17, login 13, demais 11–12) — em
grande parte chips/links pequenos do rodapé e filtros. Fica como melhoria
priorizada, não corrigida nesta rodada.

Rodada final após a correção (`reports/responsive/2026-12-12T04-10-47-509Z`):
130 combinações, 0 erros de navegação, 0 overflow horizontal, 0 elementos
cortados, 0 `Invalid Date`. Screenshot `home-320x568.png` conferido
visualmente: título e texto íntegros em 320px.

## Não coberto ainda

- Perfil de político e detalhe de votação com dados reais (banco local semeado).
- Dashboard autenticado e modais/drawers abertos (menu mobile, filtros).
- Contraste automatizado (axe) e teste em aparelhos reais.
- Estados com dados reais de contratos exibindo “Como isso te afeta?” aberto.

## Rodada 2026-12-12 (votações nominais + camada local + confiança)

Matriz ampliada para 11 rotas (entrou `/correcao`): 13 viewports × 11 rotas =
**143 combinações** (`reports/responsive/2026-12-12T04-25-43-878Z`):
0 erros de navegação, 0 overflow horizontal, 0 `Invalid Date`.
Alvos de toque <40px caíram de até 25/rota para no máximo 7/rota
(verificador 7, explorar 6, login 3, radar/escândalos 2, demais 1).
Screenshots conferidos visualmente: home 320px e 1366px, radar 390px,
correção 768px — layout íntegro, marca TransparênciaBR, estados de erro
honestos com API 503 no harness. Limitações iguais às da rodada anterior:
sem dados reais, sem dashboard autenticado, sem contraste automatizado.
