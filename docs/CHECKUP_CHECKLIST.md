# Check-up completo — checklist (2026-12-13)

Pedido de Jefferson: analisar todas as páginas e SEO para primeira página
do Google/Bing e boa posição em buscadores de IA (ChatGPT, Muse etc.),
velocidade e responsividade em cada ponto, experiência do usuário,
segurança detalhada, testes em todas as páginas e checklist final.

Regras: local, sem commit/push/deploy nesta rodada; nenhuma posição em
buscador é prometida; nenhum dado, avaliação ou contato inventado; sem
keyword stuffing nem técnica enganosa. Segurança é frente paralela
separada — este checklist apenas a referencia.

Status: ✅ feito/testado · 🟡 proposta documentada (arquivo ocupado pela
frente de segurança) · ⏳ pendente de deploy/domínio · 👤 decisão de Jefferson

## 1. SEO técnico (detalhe: docs/CHECKUP_SEO.md)

Inventário: 34 rotas = 18 públicas estáticas indexáveis + 5 dinâmicas
públicas + 1 alias + 9 não-indexáveis + 404.

- ✅ Título/descrição únicos com intenção real nas 18 estáticas
  (descrições 92–141 caracteres), canonical, OG/Twitter, noindex correto
  em conta/admin/dossiês; unicidade/tamanho travados em teste.
- ✅ 3 páginas órfãs ligadas (/supersalarios, /simulador, /jovem-cidadao
  via Footer, em todas as páginas).
- ✅ Imagem OG 1200×630 gerada do logotipo (public/og-image.png,
  scripts/gerar-og-image.py reproduzível) e ligada; Twitter
  summary_large_image.
- ✅ Builders de SEO por entidade (político, votação, caso, município)
  puros e testados em shared/seo.ts; campo ausente omitido.
- 🟡 Ligar os builders nas 4 páginas dinâmicas (PoliticoProfile, Votacao,
  Escandalos, Municipio) — arquivos ocupados; snippet pronto no doc.
- ✅ Schema.org factual: Organization, WebSite com SearchAction real
  (/explorar?q=), Article, FAQPage idêntico ao texto visível,
  BreadcrumbList. Sem rating/contato/sameAs inventados.
- ✅ Sitemap/robots sem admin/API; montarSitemapXml aceita extras com
  recusa de admin/API e lastmod só real, testado.
- ⏳ Alimentar sitemap com entidades dinâmicas da base e paginar posts
  (teto atual de 100) — servidor/banco, pós-deploy.
- ✅ Pré-renderização de meta provada isolada fora do build
  (scripts/prerender-seo.ts; 17 rotas estáticas; Express atual já serve
  sem mudança de servidor).
- ⏳ Ativar pré-render no build/deploy e validar o redirect de barra
  final (301) no domínio real.
- ⏳ Canonical do cliente usa window.location.origin (preview se declara
  canônico) — corrigir com domínio fixo na ativação.
- 👤 Confirmar o e-mail dos Termos (contato@transparenciabr.com.br,
  domínio diferente do .website) antes de declarar em schema/llms.
- ⏳ Jefferson cadastrar Google Search Console e Bing Webmaster Tools e
  enviar o sitemap — sem isso não há medida de indexação.

## 2. Busca por IA — GEO/AEO (detalhe: docs/CHECKUP_SEO.md)

- ✅ public/llms.txt factual: o que é, metodologia, fontes, rotas e
  seção "o que não afirmar" (monitoramento ≠ acusação, ausência ≠ zero).
- ✅ FAQ real em /como-trabalhamos com pergunta nova visível entrando no
  FAQPage pela mesma constante; robots aponta o llms.txt.
- ✅ Entidade clara, metodologia e fontes visíveis; nenhum texto feito
  só para robô.
- 👤 Crawlers de IA não bloqueados (ser citável é o objetivo); bloquear
  seria decisão de Jefferson.
- ⏳ Citação por IA depende de conteúdo real com fonte nas fichas e
  votações e do site novo no ar — schema/llms não substituem conteúdo.

## 3. Velocidade (detalhe: docs/CHECKUP_VELOCIDADE_RESPONSIVO.md)

- ✅ Carga inicial 155.854 → 140.566 B gzip (−9,8%), teto 250.000;
  maior chunk 91.159 B (Economia, lazy), teto 150.000; precache
  1.865 B, teto 50.000. Orçamento travado em teste e reproduzível com
  npm run medir:bundle.
- ✅ Removidos Sonner/next-themes (toast nunca disparado) e
  TooltipProvider (só servia à sidebar não usada); Toaster virou lazy.
- ✅ Todas as rotas lazy exceto home/NotFound; 3 <img> com dimensões e
  loading; zero download de fonte; cache headers conferidos (asset com
  hash immutable, HTML/SW no-cache, API no-store).
- 🟡 Fotos de políticos sem variante WebP; Economia/Escandalos são os
  próximos candidatos lazy se crescerem.
- ⏳ Incluir medir:bundle no CI após o build; sem medição de campo
  (LCP/INP) até haver tráfego real.

## 4. Responsividade (detalhe: docs/CHECKUP_VELOCIDADE_RESPONSIVO.md)

- ✅ Matriz estática reproduzível nas larguras 320–1440 sobre 158 .tsx
  (scripts/auditoria-responsiva-estatica.mjs, npm run
  auditar:responsivo): zero largura fixa estourando, zero grid-cols-≥4
  na base; tabelas largas dentro de overflow-x-auto.
- ✅ Fonte <12px: 16 → 13 (3 corrigidas em arquivo limpo).
- 🟡 3 tabelas sem scroll, 2 alvos <44px e 13 fontes 9–11px restantes
  em arquivos ocupados — propostas com arquivo/linha no doc.
- ⏳ Matriz visual nova não executada: sem Chromium/Playwright neste
  ambiente; nenhum resultado visual afirmado. Última válida:
  2026-12-12, 143 combinações. Rodar scripts/responsive-check.mjs num
  ambiente com Playwright.

## 5. Experiência do usuário (detalhe: docs/CHECKUP_UX_TESTES.md)

- ✅ 404 reescrito em PT, no tema, com endereço tentado, ressalva
  lacuna ≠ inexistência e 3 saídas (era template em inglês, beco).
- ✅ Skip-link corrigido em 10 páginas + NotFound (apontava para o vazio
  em 16).
- 🟡 Skip-link nas 6 restantes (Admin, Dashboard, Perfil, Votacao,
  Votacoes, Municipio) — proposta de 1 linha cada.
- ✅ Explore não quebra mais com resposta parcial da API (achado do
  spec); mesmo padrão em Votacoes virou proposta.
- ✅ Jovem Cidadão ganhou Header/main (era órfã); Municipio proposto.
- ✅ Erros anunciados com role=alert/status; 8 rótulos do cadastro
  associados via htmlFor.
- 🟡 Redirect privado inconsistente e e-mail inventado exibido no
  Dashboard (sem-email@transparenciabr.com) — corrigir na integração.
- 🟡 Nav/busca do Header só ≥1536px; busca sem estado vazio/erro nem
  semântica de combobox; "Dossiês" nomeia duas coisas; caminho até a
  fonte irregular nas listas; fallback do Suspense sem aria-busy; alias
  /votacao sem redirect; botões sociais "(em breve)" no topo dos
  formulários. Propostas priorizadas P3–P7 no doc.

## 6. Testes em todas as páginas (detalhe: docs/CHECKUP_UX_TESTES.md)

- ✅ 34 rotas inventariadas com propósito, acesso e estado de teste.
- ✅ Spec novo com 23 testes / 22 páginas sem spec anterior (render, h1
  único, main#main-content, vazio/erro/403/401/404 honestos), 23/23.
  Com os pré-existentes, 31/32 páginas têm teste.
- 🟡 BackfillAdmin sem teste (window.location + polling) — motivo e
  caminho registrados.
- ✅ Áreas tocadas: SEO 21/21, velocidade/cache 14/14, UX 11/11;
  typecheck limpo na árvore com o WIP da segurança.
- ⏳ Suíte inteira não rodada por concorrência ativa em dezenas de
  arquivos; rodar na integração, antes do commit.

## 7. Segurança (frente paralela)

- ⏳ Auditoria detalhada e correções em andamento na frente separada;
  o checklist dela (docs/SEGURANCA_CHECKLIST.md, quando existir) é a
  referência. Nenhum arquivo dela foi tocado por este check-up.

## O que depende de deploy, domínio e conteúdo para ranquear

1. Publicar a versão nova (pacote pelo PC de Jefferson + segredos do
   Coolify/GitHub cadastrados por ele) — o site no ar ainda é a versão
   antiga.
2. Search Console + Bing Webmaster Tools com sitemap enviado.
3. Ligar builders de SEO nas páginas dinâmicas, ativar pré-render de
   meta e alimentar o sitemap com entidades reais.
4. Conteúdo real com fonte nas fichas, votações e blog aprovado — é o
   que sustenta ranking e citação por IA; técnica sozinha não ranqueia.
5. Importações de dado real pós-deploy e cobertura honesta por página.
