# Check-up SEO técnico + busca por IA (GEO/AEO) — 2026-12-13

Escopo: inventário de rotas públicas × SEO, sitemap/robots, dados
estruturados, imagem OG, pré-renderização da SPA e AEO/GEO
(`llms.txt`, FAQ, entidade). Trabalho local, sem commit/push/deploy.
Nenhuma posição em buscador é prometida; nenhum dado, avaliação ou
contato foi inventado; nada de keyword stuffing ou técnica enganosa.

Concorrência: a frente de segurança estava modificando
`client/components/*`, `client/pages/*` e `server/*` durante o
check-up. Só arquivos limpos no working tree foram editados; correções
que caem em arquivo dela estão documentadas abaixo como proposta, sem
edição.

## Números do inventário

`client/App.tsx` declara **34 rotas**:

| Grupo | Qtd | Rotas |
|---|---|---|
| Públicas estáticas indexáveis | 18 | `/`, `/explorar`, `/politicos`, `/votacoes`, `/radar-regional`, `/verificador`, `/economia`, `/contratos`, `/supersalarios`, `/simulador`, `/escandalos`, `/jovem-cidadao`, `/blog`, `/como-trabalhamos`, `/cobertura`, `/correcao`, `/termos`, `/privacidade` |
| Públicas dinâmicas indexáveis | 5 | `/politicos/:id`, `/votacoes/:id`, `/escandalos/:id`, `/blog/:slug`, `/municipio/:uf/:ibgeId` |
| Alias com canonical | 1 | `/votacao` → `/votacoes` |
| Não indexáveis (conta/admin/interna) | 9 | `/login`, `/criar-conta`, `/recuperar-conta`, `/dashboard`, `/perfil`, `/configuracoes`, `/admin`, `/admin/backfill`, `/dossies` |
| Catch-all 404 | 1 | `*` (noindex no cliente) |

Estado encontrado (base da Lista 5, Rodada 3 — já era boa):

- **18/18** rotas estáticas com título e descrição únicos, canonical,
  OG/Twitter e robots por rota via `shared/seo.ts` +
  `client/lib/seo.ts` (aplicados por JS — ver limitação da SPA).
- **9/9** rotas restritas fora do sitemap, com `noindex` no cliente e
  `Disallow` no robots; 404 também `noindex`.
- Sitemap e robots servidos de verdade (`server/blog/routes.ts`):
  sitemap = 18 rotas + posts publicados (lastmod só com data real);
  robots bloqueia conta/admin/`/api/`, libera `/api/publico/` e aponta
  o sitemap. Sem admin/API no sitemap. ✓
- Schema factual já existente: Organization, WebSite, Article (só post
  publicado, datas reais, fontes https), FAQPage idêntico ao texto
  visível de `/como-trabalhamos`. Sem rating/contato inventado. ✓

Problemas encontrados e o que foi feito:

1. **Títulos genéricos, sem intenção de busca** (ex.: "Políticos —
   TransparênciaBR", 22–40 caracteres; descrição da home com 213
   caracteres, truncada no resultado). **Corrigido** em
   `shared/seo.ts`: títulos descritivos com a intenção real da rota
   (ex.: "Votações da Câmara e do Senado — TransparênciaBR"),
   descrições entre 92 e 141 caracteres, home encurtada. Teste novo
   trava unicidade e faixa de tamanho.
2. **3 páginas órfãs**: `/supersalarios`, `/simulador` e
   `/jovem-cidadao` não tinham **nenhum** link interno no cliente (só
   a definição da rota). **Corrigido**: links no rodapé
   (`client/components/Footer.tsx`, limpo), que aparece em toda
   página. As outras 15 estáticas já tinham link de header/rodapé ou
   de conteúdo.
3. **Sem imagem OG 1200×630**: o `og:image` era o ícone quadrado
   512×512 e o Twitter card era `summary`. **Corrigido**:
   `public/og-image.png` (1200×630, 121 KB) gerada do logotipo do repo
   por `scripts/gerar-og-image.py` (PIL, reproduzível), ligada em
   `shared/seo.ts`, `client/lib/seo.ts` (`summary_large_image`,
   `og:image:type`) e `index.html`. O logo do schema Organization
   continua o ícone quadrado (`LOGO_CAMINHO`).
4. **Entidades dinâmicas com título genérico compartilhado**: toda
   ficha era "Ficha do político — TransparênciaBR", toda votação
   "Detalhe da votação…", todo município "Município…". Só o post do
   blog tinha título próprio. **Parcialmente corrigido**: builders
   puros e testados em `shared/seo.ts` (`seoFichaPolitico`,
   `seoDetalheVotacao`, `seoCaso`, `seoMunicipio` — campo ausente é
   omitido, sem nome cai no genérico). A **ligação nas páginas** cai
   em arquivos que a frente de segurança estava editando
   (`PoliticoProfile.tsx`, `Votacao.tsx`, `Escandalos.tsx`,
   `rodada2/Municipio.tsx`) — proposta pronta abaixo, não aplicada.
5. **Sem BreadcrumbList e sem SearchAction**. **Corrigido**:
   `breadcrumbJsonLd` factual derivado da hierarquia de rotas
   (aplicado em `client/lib/seo.ts`; home/admin/404 não emitem) e
   `potentialAction` no WebSite apontando para a busca real
   `/explorar?q={search_term_string}` (o parâmetro `q` é lido de
   verdade por `client/pages/Explore.tsx`).
6. **Sitemap sem entidades dinâmicas e com teto de 100 posts**
   (`listPublishedPosts({ limit: 100 })` em `server/blog/routes.ts`):
   fichas, votações e municípios não são descobríveis pelo sitemap.
   **Preparado**: `montarSitemapXml` aceita `extras` (URLs dinâmicas
   com lastmod real opcional; recusa admin/API, deduplica) com teste.
   A consulta à base para alimentar `extras` (e paginar posts além de
   100, ou sitemap index) depende de código de servidor/banco — não
   feito neste check-up para não colidir com a frente de segurança
   nem prometer cobertura que a base local não prova.
7. **Sem `llms.txt`** e FAQ sem a pergunta de entidade mais provável.
   **Corrigido**: `public/llms.txt` factual (o que é, metodologia,
   fontes, rotas principais e uma seção explícita "o que não afirmar"
   — monitoramento ≠ acusação, ausência ≠ zero, sem avaliação/contato
   inventado) e nova pergunta visível no FAQ de `/como-trabalhamos`
   ("O TransparênciaBR substitui as fontes oficiais?"), que entra no
   FAQPage automaticamente por vir da mesma constante. Robots ganhou
   comentário apontando o `/llms.txt`. Decisão registrada: crawlers de
   IA **não** são bloqueados (o `User-agent: *` já os libera) — para
   um site de transparência, ser citável é o objetivo; bloquear seria
   decisão editorial do Jefferson, não default técnico.
8. **Canonical do cliente usa `window.location.origin`**: em
   preview/staging, a página se declara canônica de si mesma no
   domínio errado. O `index.html` e o sitemap usam o domínio de
   produção. Não corrigido (mexer nisso sem saber os domínios reais de
   preview pode quebrar ambiente legítimo); registrado como lacuna —
   a correção é fixar a origem canônica em produção via `SITE_URL`,
   como o servidor já faz.

Observação de contato (não alterada): os Termos publicam
`contato@transparenciabr.com.br` (domínio `.com.br`, diferente do
`.website` do site). O schema continua sem e-mail, de propósito.
Confirmar se esse canal é o oficial antes de declará-lo em schema ou
`llms.txt`.

## SPA sem SSR: evidência e plano de pré-renderização

Evidência do build atual (`dist/spa`, 2,0 MB, 69 assets): **um único
`index.html`** (4.218 bytes) serve todas as rotas; título/descrição/
canonical/OG por rota só existem depois do JavaScript
(`SeoManager`). Quem não executa JS — preview de link em rede social,
vários crawlers de IA, buscador em primeira passada — vê a meta da
home em qualquer URL. O servidor de produção
(`server/node-build.ts`) monta `express.static(dist/spa)` antes do
fallback da SPA.

Implementado de forma **isolada e não ligada ao build**:
`scripts/prerender-seo.ts` gera `dist/spa/<rota>/index.html` para as
17 rotas públicas estáticas (exceto a home), com meta/canonical/OG/
Twitter/JSON-LD da rota e um `<noscript>` factual (o que a página é +
links; não simula o conteúdo interativo). Provado numa cópia em
`/tmp` com o Express do repo:

- `GET /politicos` → **301** para `/politicos/` (comportamento do
  `express.static` com diretório); `/politicos/` → 200 com a meta da
  rota. O React Router casa `/politicos/` normalmente e o canonical
  aponta para `/politicos` (sem barra).
- `GET /politicos/123` → fallback da SPA (dinâmica não é afetada).
- `public/llms.txt` e `public/og-image.png` são copiados pelo Vite
  para `dist/spa/` e servidos pelo mesmo static.

Viabilidade/risco/esforço:

| Opção | Esforço | Risco | O que resolve |
|---|---|---|---|
| Pré-render de meta (script pronto) | Baixo: 1 passo no build/deploy | Baixo-médio: redirect 301 de barra final nas 17 rotas precisa de validação no domínio real (links internos, SW/PWA, analytics) | Preview social e crawler sem JS veem título/descrição/canonical corretos por rota |
| Pré-render de conteúdo das estáticas (ex.: renderizar React no build) | Médio | Médio: hidratação, dados que mudam, cache | Conteúdo indexável sem JS nas páginas institucionais |
| SSR/pré-render das dinâmicas com dados (ficha, votação, município) | Alto: servidor ou job de build com acesso à base | Alto sem staging: dado velho servido como atual, vazamento de campo não publicado | É onde está o valor de busca de cauda longa ("nome do político + votos/gastos") |

Recomendação: ativar o pré-render de meta no próximo deploy validando
o redirect; tratar SSR das dinâmicas como projeto próprio, depois do
deploy atual estabilizar e com a cobertura de dados real medida.
Nada disso foi ligado ao build neste check-up.

## Proposta pronta para as páginas dinâmicas (arquivos da frente de segurança)

Mesmo padrão já usado por `BlogPost.tsx`. Exemplo para a ficha
(`client/pages/PoliticoProfile.tsx`, quando `data` carrega; ajustar
aos nomes reais dos campos):

```tsx
import { aplicarSeo } from "@/lib/seo";
import { seoFichaPolitico } from "@shared/seo";

useEffect(() => {
  if (!data?.nome) return;
  aplicarSeo(`/politicos/${data.slug ?? id}`, seoFichaPolitico({
    nome: data.nome, cargo: data.cargo, partido: data.partido, uf: data.uf,
  }));
}, [data]);
```

Equivalentes: `seoDetalheVotacao({ titulo, casa })` em `Votacao.tsx`,
`seoCaso({ titulo })` em `Escandalos.tsx` (detalhe) e
`seoMunicipio({ nome, uf })` em `rodada2/Municipio.tsx`. Sem isso, os
builders existem e estão testados, mas o título genérico continua.

## AEO/GEO: o que foi feito e o que não fazer

- `llms.txt` factual e citável, sem texto feito só para robô: o mesmo
  conteúdo está nas páginas humanas (`/como-trabalhamos`,
  `/cobertura`). Ele declara explicitamente o que **não** afirmar —
  é a parte que mais protege a citação correta.
- Entidade clara: Organization + WebSite + FAQPage + BreadcrumbList +
  Article, todos só com fato; sem rating, endereço, telefone ou
  `sameAs` inventado (não há perfis sociais confirmados no repo para
  declarar).
- Conteúdo citável depende de conteúdo real publicado e revisado
  (blog com gate editorial, fichas com fonte) — schema não substitui
  isso.

## O que depende de deploy, domínio e conteúdo real para ranquear

1. **Deploy**: tudo aqui é local. Sitemap/robots/llms.txt/OG só
   existem para buscador depois de publicar e o domínio servir a
   versão nova.
2. **Domínio/indexação**: cadastrar o site no Google Search Console e
   Bing Webmaster Tools, enviar o sitemap e acompanhar cobertura —
   passo do Jefferson (contas dele). Sem isso, não há medida de
   indexação, só suposição.
3. **Conteúdo real**: fichas/votações/municípios só ranqueiam com dado
   coletado, fonte e página própria com título da entidade (item 4) —
   e a cobertura atual tem lacunas nomeadas em `/cobertura`.
4. **Pré-render/SSR**: meta por rota sem JS (script pronto) e, depois,
   conteúdo das dinâmicas.
5. **Autoridade**: links de outros sites e menções vêm com uso real;
   nenhuma técnica deste check-up fabrica isso, e nenhuma deve.

## Rodada 2 (2026-12-13) — propostas fechadas

- **Builders ligados nas 4 dinâmicas**: `PoliticoProfile.tsx` (nome +
  cargo + partido/UF; placeholder da API omitido via `isPendingValue`),
  `Votacao.tsx` (código exibível + casa), `Escandalos.tsx` (título do
  caso, descrição mantém "monitoramento não é acusação") e
  `rodada2/Municipio.tsx`. Achado corrigido no caminho: a rota
  `/municipio/:uf/:ibgeId` ignorava os parâmetros e mostrava o piloto
  São Paulo/SP em qualquer URL; agora só o piloto tem nome, outra
  UF/código abre como "município não identificado nesta base" com
  lacunas, e o título da entidade só sai com nome real. A folha do
  BreadcrumbList passou a levar o nome da entidade (`nomeFolha`).
- **Pré-render de meta ativado no build** (não é mais proposta):
  `build`/`build:client` rodam `scripts/prerender-seo.ts` após o Vite
  (17 rotas). O redirect de barra final foi eliminado em vez de
  validado: `express.static` com `redirect: false`
  (`server/lista5/rodada1/cacheHttp.ts`) e o fallback de
  `server/node-build.ts` servindo `dist/spa/<rota>/index.html` na URL
  canônica via `server/seo-prerender.ts` (alias `/votacao` serve o
  HTML de `/votacoes`; dinâmica/admin/API/404 não têm pré-render).
  Prova local: build completo ok; Express real sobre o dist —
  `/politicos`, `/politicos/`, `/votacao`, `/como-trabalhamos` → 200
  sem `Location`, título da rota; `/politicos/<slug>`, `/admin` e
  rota inexistente → fallback da SPA (meta da home sem JS, como
  antes). Vale em produção no próximo deploy (Dockerfile roda
  `pnpm build`).
- **Canonical fixo** no domínio de produção no cliente (item 8
  fechado), incluindo o JSON-LD Article do blog.
- **Sitemap/robots/llms/FAQ revisados**: sitemap segue 18 rotas +
  posts publicados (sem admin/API; `extras` continua sem alimentação
  da base — pendência pós-importação, item 6); robots bloqueia
  conta/admin/`/api/` e libera `/api/publico/`; FAQPage continua
  idêntico ao texto visível (mesma constante); `llms.txt` ganhou as
  rotas que faltavam (/jovem-cidadao, /simulador, /termos,
  /privacidade). Nenhum contato/avaliação inventado.
- **Páginas de intenção por cargo/cidade: não criadas, de propósito.**
  Hoje seriam recorte por query param (`/politicos` e
  `/radar-regional` filtram assim) sobre base parcial — página fina e
  duplicada, sem conteúdo factual próprio nem pré-render. Criar só
  pós-importação com cobertura medida, conteúdo real por recorte e
  SSR/pré-render das dinâmicas.

Validação rodada 2: typecheck limpo; 44/44 testes nos 7 specs da
frente (`shared/seo`, `client/lib/seo`, `server/blog/seo-routes`,
`server/seo-prerender`, `client/pages/seo-entidades`,
`rodada2/Municipio`, `cacheHttp`); build local completo com as 17
rotas pré-renderizadas. Concorrência: frentes de UX/segurança
editavam o mesmo repo (inclusive Votacao/Escandalos/Municipio);
edições mínimas, sem reverter trabalho alheio.

## Validação

- `npx vitest --run shared/seo.spec.ts client/lib/seo.spec.ts
  server/blog/seo-routes.spec.ts` → **21 testes, 3 arquivos, todos
  passando** (6 testes novos neste check-up).
- Pré-render provado em cópia do dist em `/tmp` + Express real
  (301/200/fallback acima); `og-image.png` conferida visualmente
  (1200×630).
- `npx tsc --noEmit` sobre a árvore inteira (com a frente de
  segurança em andamento): sem erros.

## Arquivos tocados (todos limpos no início)

- `shared/seo.ts`, `shared/seo.spec.ts`
- `client/lib/seo.ts`, `client/lib/seo.spec.ts`
- `client/components/Footer.tsx` (links das 3 órfãs)
- `index.html` (meta da home sincronizada)
- `public/og-image.png`, `public/llms.txt` (novos)
- `scripts/gerar-og-image.py`, `scripts/prerender-seo.ts` (novos,
  fora do build)
- `docs/CHECKUP_SEO.md` (este arquivo)
