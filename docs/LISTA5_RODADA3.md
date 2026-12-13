# Lista 5 · Rodada 3 (itens 11–15) — Descoberta e confiança

Escopo: SEO técnico, sitemap/robots, dados estruturados, página
"como trabalhamos" e página de status de cobertura. Sem commit/push/deploy.
Edições em arquivos compartilhados foram mínimas e cirúrgicas
(`client/App.tsx`, `index.html`, `client/components/Footer.tsx`,
`client/pages/BlogPost.tsx`, `server/blog/routes.ts`); o restante são
módulos novos. `server/index.ts` não foi tocado: sitemap/robots entram
pelo registro já existente das rotas do blog.

Fonte única das rotas públicas: `shared/seo.ts` (`ROTAS_PUBLICAS`,
`ROTAS_NAO_INDEXAVEIS`, aliases, builders de sitemap/robots/JSON-LD).
Cliente, servidor e testes leem daí para a lista não divergir.

## Item 11 — SEO técnico por rota

- **Entregue:** título e descrição próprios para as 18 rotas públicas
  (incl. as novas `/como-trabalhamos` e `/cobertura`), meta genérica
  honesta para rotas dinâmicas (ficha, votação, caso, município, post),
  canonical por rota (alias `/votacao` → `/votacoes`), Open Graph completo
  (title/description/type/url/site_name/locale/image+dimensões/alt) e
  Twitter card. `client/lib/seo.ts` (`aplicarSeo`) + `SeoManager` montado
  uma vez em `App.tsx`; post do blog aplica título/resumo/`og:type=article`
  reais via override em `BlogPost.tsx`. `index.html` ganhou a meta padrão
  da home (canonical, OG, Twitter, robots) para quem não executa JS.
  Conta/admin/ferramenta interna de dossiês e 404 recebem `noindex`.
- **Evidência:** `shared/seo.spec.ts` (unicidade, alias, noindex, dinâmicas)
  e `client/lib/seo.spec.ts` (meta aplicada no DOM, troca e limpeza de
  JSON-LD entre rotas).
- **Lacunas:** (1) Não há imagem OG 1200×630 no repo; usa-se o asset
  existente `public/icon-512.png` (quadrado 512×512) com
  `twitter:card=summary` — `summary_large_image` só quando existir arte
  1200×630 aprovada. (2) SPA sem SSR/pré-renderização: meta por rota é
  aplicada via JS; buscador sem JS vê a meta padrão da home. Pré-renderizar
  as rotas públicas fecha isso (fora desta rodada). (3) Ficha de político e
  detalhe de votação usam título genérico da rota; título com o nome real
  exige ligar o dado carregado ao `aplicarSeo` nessas páginas.

## Item 12 — Sitemap completo e robots.txt

- **Entregue:** `/sitemap.xml` agora lista todas as rotas públicas +
  posts do blog **publicados** (antes: só `/blog` e posts), com
  `priority` por rota e `lastmod` apenas da data real do post — nenhuma
  data inventada para página estática. Sem banco, o fallback mantém as
  rotas públicas e omite só os posts. Novo `/robots.txt`: libera o
  público, `Disallow` em conta (`/login`, `/dashboard`, `/perfil`,
  `/configuracoes`, `/criar-conta`, `/recuperar-conta`), `/admin`,
  `/dossies` (ferramenta interna) e `/api/` (com `Allow: /api/publico/`
  para a API pública versionada), e aponta o sitemap. RSS do blog
  inalterado.
- **Evidência:** `shared/seo.spec.ts` (sitemap sem admin/API/conta,
  rascunho fora, lastmod real; robots completo) e
  `server/blog/seo-routes.spec.ts` (GET real em `/robots.txt` e
  `/sitemap.xml` sem banco).
- **Lacunas:** sitemap não lista fichas/votações/casos individuais
  (milhares de URLs dinâmicas): exige geração a partir da base com
  paginação/índice de sitemaps após a importação em produção. Robots é
  orientação para buscadores, não controle de acesso — a proteção de
  admin/API continua sendo a autenticação do servidor. `buildSitemap`
  antigo em `server/blog/core.ts` ficou sem uso nas rotas (mantido por
  compatibilidade com testes existentes; pode ser removido numa limpeza).

## Item 13 — Dados estruturados schema.org

- **Entregue:** `Organization` + `WebSite` na home (também estáticos no
  `index.html`, visíveis sem JS; `Organization` também em
  `/como-trabalhamos`), `Article` no post publicado (headline, resumo,
  datas reais de publicação/atualização quando existem, `isBasedOn` com
  as URLs https das fontes, publisher) e `FAQPage` em
  `/como-trabalhamos` gerado exatamente do texto visível
  (`COMO_TRABALHAMOS_FAQ` em `shared/seo.ts`, renderizado na página).
  Não havia FAQ no site; a seção foi criada com perguntas reais da
  metodologia, então o schema corresponde ao conteúdo.
- **Evidência:** `shared/seo.spec.ts` trava a ausência de
  `aggregateRating`, telefone, endereço e e-mail nos schemas; Article só
  para publicado e sem data inventada; FAQPage idêntico ao visível.
- **Lacunas:** sem `Person`/`Dataset`/`BreadcrumbList` por ora — ficha de
  político só deve declarar schema com os campos reais carregados, e
  dataset só com cobertura publicada de verdade. Nenhum rating é emitido
  porque não existe avaliação de usuários para declarar.

## Item 14 — Página "como trabalhamos"

- **Entregue:** `/como-trabalhamos` (`client/pages/ComoTrabalhamos.tsx`,
  link no rodapé): fontes oficiais × camada de imprensa rotulada (mesma
  história copiada = uma origem, nunca somada ao oficial), ausência ≠
  zero, estados editoriais e presunção de inocência, gate editorial
  (blog: rascunho → revisão registrada; dossiê: documento primário +
  vínculo + contraditório + segunda revisão; número só citado da fonte;
  simulação rotulada; score separando completude de confirmação),
  correções (link para `/correcao`) e FAQ visível.
- **Contato:** nenhum canal novo inventado. A página aponta o e-mail já
  publicado nos Termos de uso e o canal da Política de Privacidade
  (mesma regra da página de correção) e nomeia a lacuna: telefone e
  endereço postal não estão confirmados no site. Teste trava que nenhum
  e-mail aparece impresso na página.
- **Lacunas:** os e-mails publicados nos Termos/Privacidade usam domínio
  diferente do domínio do site e a caixa não foi verificada nesta rodada;
  confirmar o canal real (e, se confirmado, exibi-lo diretamente e no
  schema `Organization`) é decisão/verificação pendente.

## Item 15 — Página de status de cobertura

- **Entregue:** `/cobertura` (`client/pages/Cobertura.tsx`, link no
  rodapé) gerada do inventário em código `shared/cobertura.ts`:
  16 módulos, cada um com os três estados separados — no site público
  (verificado), código local ainda não publicado e lacuna — e a data do
  inventário (2026-12-12) exibida. A página declara em destaque que
  código local não é cobertura.
- **Evidência:** `shared/cobertura.spec.ts` confere que a data bate com
  `docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md`, que todo módulo exibido
  continua citado no documento-fonte, que nenhum estado está vazio e que
  fatos do inventário (80/81 senadores, nenhum dossiê confirmado, blog
  nada publicado) não foram invertidos. Render testado em
  `client/pages/lista5-rodada3.spec.tsx`.
- **Lacunas:** o inventário em código é transcrição manual do documento;
  atualizar um exige atualizar o outro (o teste pega divergência de
  módulo/data, não de texto). Geração automática a partir do documento ou
  de telemetria real de coleta (última importação por módulo) fica para
  quando houver loader/coletor em produção para medir — declarar
  "atualizado em" por módulo sem essa medição seria inventar dado.

## Validação

- Testes novos: `shared/seo.spec.ts`, `shared/cobertura.spec.ts`,
  `client/lib/seo.spec.ts`, `client/pages/lista5-rodada3.spec.tsx`,
  `server/blog/seo-routes.spec.ts` — todos passando, junto dos existentes
  de blog (`server/blog/blog.spec.ts`, `client/pages/Blog.spec.tsx`).
- Build cliente+servidor: ok; chunks `ComoTrabalhamos`/`Cobertura`
  gerados e OG presente no `dist/spa/index.html`.
- Typecheck: sem erros nos arquivos desta rodada; os erros restantes são
  de frentes paralelas (`server/lista5/rodada4/*`, `vite.config.ts`) e
  não foram tocados.
