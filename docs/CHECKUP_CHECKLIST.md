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
- ✅ Builders ligados nas 4 páginas dinâmicas (rodada 2): PoliticoProfile
  (placeholder da API não vira cargo/partido no título), Votacao
  (código exibível + casa), Escandalos (título do caso) e Municipio
  (só com nome real; fora do piloto SP a página não herda mais o nome
  do piloto). Folha do BreadcrumbList com o nome da entidade.
  Teste: client/pages/seo-entidades.spec.tsx, 5/5.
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
- ✅ Pré-render de meta ATIVADO no build (rodada 2): `pnpm build` e
  `build:client` geram as 17 rotas; o fallback do servidor entrega o
  HTML da rota na URL canônica e o static roda com redirect:false —
  sem 301 de barra final. Provado com build local + Express real:
  /politicos, /politicos/, /votacao (alias), /como-trabalhamos → 200
  com a meta da rota, sem Location; dinâmica/admin/404 seguem no
  fallback da SPA. Falta só o deploy para valer no domínio real.
- ✅ Canonical do cliente fixo no domínio de produção
  (transparenciabr.website), mesmo em preview/local; idem JSON-LD do
  post do blog.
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
  npm run medir:bundle. Segunda rodada (2026-12-13, com as outras
  frentes na árvore): 141.701 B inicial, maior chunk 91.162 B,
  precache 1.865 B — dentro do orçamento, sem regressão a corrigir.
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
- ✅ Fonte <12px: 16 → 0 (segunda rodada corrigiu as 13 restantes
  + 1 em BackfillAdmin fora da contagem do script, todas text-xs).
- ✅ Segunda rodada: 3 tabelas ganharam overflow-x-auto + min-w
  (lista3/rodada1 ×2, lista4/rodada4 ×1), 2 alvos <44px viraram h-11
  (GastosPublicos, Votacao) e o link isolado do Admin ganhou min-h-11.
  Matriz estática refeita nas 7 larguras (320–1440, 158 .tsx): zero
  achados de todos os tipos.
- ⏳ Matriz visual nova não executada: sem Chromium/Playwright neste
  ambiente; nenhum resultado visual afirmado. Última válida:
  2026-12-12, 143 combinações. Rodar scripts/responsive-check.mjs num
  ambiente com Playwright.

## 5. Experiência do usuário (detalhe: docs/CHECKUP_UX_TESTES.md)

- ✅ 404 reescrito em PT, no tema, com endereço tentado, ressalva
  lacuna ≠ inexistência e 3 saídas (era template em inglês, beco).
- ✅ Skip-link corrigido em 10 páginas + NotFound (apontava para o vazio
  em 16).
- ✅ Skip-link nas 6 restantes (Admin, Dashboard, Perfil, Votacao,
  Votacoes, Municipio) — segunda rodada; Municipio também ganhou
  Header + respiro do topo, como Jovem Cidadão.
- ✅ Explore e Votacoes não quebram com resposta parcial da API
  (segunda rodada: syncStatus/aggregates ausentes viram "—", não 0
  nem crash; travado em teste). Votacao erro/vazio ganhou h1.
- ✅ Jovem Cidadão ganhou Header/main (era órfã); Municipio proposto.
- ✅ Erros anunciados com role=alert/status; 8 rótulos do cadastro
  associados via htmlFor.
- ✅ E-mail inventado do Dashboard removido (segunda rodada): sem
  e-mail na sessão mostra "E-mail não informado na sessão"; os itens
  de monitoramento/alertas/"saúde da conta 98%" que eram inventados
  viraram estado vazio honesto (não há API ligada ao cliente) e a
  tela em branco virou "Verificando sessão…" (role=status).
- ✅ Nav/busca do Header (segunda rodada): busca visível a partir de
  md, nav prioritária em xl e completa em 2xl (restante no menu),
  CTA a partir de md; busca com estados buscando/vazio/erro distintos
  (role=status/alert, Esc fecha, aria-expanded). Fallback do Suspense
  com role=status/aria-busy e alias /votacao com Navigate replace.
- 🟡 Restam: redirect privado via window.location em
  Admin/BackfillAdmin, "Dossiês" nomeando duas coisas, caminho até a
  fonte nas listas, botões sociais "(em breve)" — P3–P7 no doc.

## 6. Testes em todas as páginas (detalhe: docs/CHECKUP_UX_TESTES.md)

- ✅ 34 rotas inventariadas com propósito, acesso e estado de teste.
- ✅ Spec novo com 23 testes / 22 páginas sem spec anterior (render, h1
  único, main#main-content, vazio/erro/403/401/404 honestos), 23/23.
  Com os pré-existentes, 31/32 páginas têm teste.
- 🟡 BackfillAdmin sem teste (window.location + polling) — motivo e
  caminho registrados.
- ✅ Áreas tocadas: SEO 21/21 (rodada 1) e 44/44 nos 7 specs da frente
  na rodada 2 (shared/client/server SEO, pré-render, entidades,
  município, cache HTTP), velocidade/cache 14/14, UX 11/11;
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
3. Alimentar o sitemap com entidades reais (builders ligados e
   pré-render ativado na rodada 2; valem no próximo deploy). Páginas de
   intenção por cargo/cidade: não criadas — hoje seriam recorte por
   query param sobre base parcial (página fina/duplicada); criar só
   pós-importação, com conteúdo factual e pré-render/SSR.
4. Conteúdo real com fonte nas fichas, votações e blog aprovado — é o
   que sustenta ranking e citação por IA; técnica sozinha não ranqueia.
5. Importações de dado real pós-deploy e cobertura honesta por página.

## 8. Backend completo (pré-Coolify) — 2026-12-13

Pedido de Jefferson: "antes do Coolify vamos montar o backend
completo". Detalhe operacional: docs/BACKEND_COMPLETO.md.
Status: ✅ pronto/testado local · ⏳ falta para o Coolify · 👤 decisão

### Já existia (verificado, não refeito)

- ✅ API pública de leitura ampla + admin (infra, backfill, dossiês,
  revisão de escândalos, moderação de IA, logs) sob `requireAdmin`.
- ✅ Conta completa da segurança rodada 2: cadastro neutro,
  verificação de e-mail, 2FA TOTP admin, recuperação, exclusão LGPD.
- ✅ Blog: coleta agendada (flag, off), rascunho em revisão, gate
  editorial admin, RSS/sitemap. Worker com heartbeat em `sync_state`,
  auto-sync com advisory lock + bootstrap, health profundo sem segredo.
- ✅ Migração transacional idempotente, entrypoint que migra antes de
  subir, compose com rede isolada, sem porta de banco/Redis, limites
  e `no-new-privileges`; backup com manifesto + restore travado.

### Completado nesta frente

- ✅ Filas que eram só memória/não montadas agora persistem no
  Postgres (`server/postgres/queueStores.ts` + tabelas no schema):
  alertas internos (montados com sessão real), correção cidadã,
  zeladoria, newsletter + outbox local, promessas. Gate mantido:
  escrita pública atrás de flag desligada por padrão
  (`CORRECOES_PUBLICAS_ENABLED`, `ZELADORIA_PUBLICA_ENABLED`,
  `NEWSLETTER_ASSINATURA_ENABLED`) com honeypot/tempo mínimo/
  rate-limit; nasce pendente; revisão/decisão só admin com
  justificativa e trilha; e-mail da newsletter só mascarado fora da
  tabela; nenhum envio externo criado.
- ✅ Rotas admin de revisão ligadas: blog (já existia), correções,
  zeladoria, promessas (cadastro nasce registrada; status final só
  por transição com evidência) e newsletter/outbox. Gate global
  ampliado para todo `/api/admin/*`.
- ✅ Promessas públicas e resumo agregado de zeladoria lendo do
  Postgres; API pública/exportação CSV com datasets reais
  (`politicos`, `contratos`, colunas públicas, rate-limit).
- ✅ Importadores do ciclo automático adotaram `withImportReport`
  (políticos, executivo, cargos, legislativo, votos, PNCP) —
  relatório consultável em `GET /api/admin/importacoes/relatorios`.
- ✅ Trava entre processos (advisory lock) na coleta do blog e na
  importação ANP; heartbeat do worker detalha os agendadores e ganha
  arquivo local para healthcheck do container.
- ✅ `/api/ready` (readiness) além de `/api/ping` (liveness) e
  `/api/health` (veredito); compose com healthcheck de readiness no
  web e de heartbeat no worker, rotação de log, `stop_grace_period`
  e todas as variáveis que o código lê (TOTP, verificação, flags,
  blog, ANP...); `.env.example` completado sem valores.
- ✅ Evidência: typecheck limpo; build completo ok (cliente +
  pré-render + servidor) e verify:bundle ok; testes das áreas tocadas
  109/109 (queueStores 7, filas 4, health 4, blog 11, alertas 4,
  correção 8, zeladoria 9, newsletter 4, importReports 9, rodada2/
  rodada4/lista3 rotas + authAudit 49). Smoke de produção confirmou
  fail-closed sem segredo/Redis, mas não subiu o servidor vivo aqui
  (sem Redis neste ambiente). Suíte completa fica
  para a integração. Schema novo é idempotente por construção
  (`IF NOT EXISTS`), mas **não foi executado** aqui (sem Postgres/
  Docker neste ambiente) — provar no primeiro deploy/staging.

### Falta para o Coolify (ação exata)

- ⏳👤 Jefferson cadastrar no Coolify: `POSTGRES_PASSWORD`,
  `REDIS_PASSWORD`, `CPF_HASH_SECRET` (≥32), `CORS_ORIGINS` https;
  conferir `TRUST_PROXY_HOPS` na topologia real.
- ⏳👤 SMTP no Coolify → testar envio → só então
  `REQUIRE_EMAIL_VERIFICATION=true`; gerar `TOTP_ENCRYPTION_KEY`
  (com backup) → setup do 2FA admin no Perfil.
- 👤 Nomear revisor editorial (blog) e revisor das filas; só então
  ligar `BLOG_ENABLED=true` e/ou as flags de escrita pública, uma a
  uma. Sem revisor, tudo continua fechado por padrão — de propósito.
- ⏳ Backup externo cifrado + restore testado em staging real;
  importações manuais pós-deploy na ordem do
  docs/CHECKLIST_PUBLICACAO.md (TSE, votos históricos, PNCP etc.),
  que ainda não registram `import_reports`.
- 👤 Envio externo de newsletter/alertas (provedor + double opt-in),
  encaminhamento de zeladoria à prefeitura e storage moderado de
  fotos: desenho pronto, ligar é decisão + infra, nada foi fingido.
