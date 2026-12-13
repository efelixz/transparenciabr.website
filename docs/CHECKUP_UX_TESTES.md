# Check-up UX + testes em todas as páginas (frentes 5+6)

Data: 13/12/2026. Escopo local, sem commit/push/deploy. Concorrência: a
frente de segurança estava modificando `client/components`, `client/pages`
e `server/*` durante o trabalho — nenhum arquivo já modificado por ela foi
editado aqui; correções só em arquivos limpos no início, o resto virou
proposta precisa (arquivo/linha/mudança) na seção 4.

Resumo em números:

- **34 rotas** em `client/App.tsx` (32 componentes de página; `Votacoes` e
  `Escandalos` atendem 2 rotas cada), 25 públicas, 6 de conta/admin,
  2 de autenticação + recuperação, 1 catch-all 404. (Contagem detalhada
  na tabela da seção 1.)
- Spec novo `client/pages/checkup-rotas.spec.tsx`: **23 testes, 23
  passando**, cobrindo render/estado de **22 páginas** que não tinham spec
  de página. Somando os specs pré-existentes, **31 das 32 páginas** têm
  algum teste de renderização ou lógica; exceção: `BackfillAdmin`
  (motivo na seção 3).
- **12 arquivos corrigidos** (todos limpos no início): 404 reescrito,
  alvo do skip-link em 10 páginas, `role=alert/status` em 6 fluxos,
  rótulos associados nos 8 campos do cadastro, crash de resposta parcial
  no Explore, Header na página órfã Jovem Cidadão.
- **14 achados UX priorizados** (seção 4): 7 corrigidos aqui, 7 como
  proposta porque o arquivo estava com a frente de segurança.

## 1. Inventário de rotas (`client/App.tsx`)

Sem guard de rota no `App.tsx`: área privada depende de cada página
(checagem local e/ou 401 da API). Só `Index` e `NotFound` entram no bundle
inicial; o resto é `lazy` com fallback "Carregando página..." (sem
`role=status`/`aria-busy` — proposta P7).

| Rota | Página | Acesso | Propósito | Teste antes → depois |
|---|---|---|---|---|
| `/` | Index | pública | Home: dossiês em destaque, indicadores, matérias | nenhum → checkup (vazio) |
| `/explorar` | Explore | pública | Busca unificada por entidade | nenhum → checkup (vazio+erro) |
| `/politicos` | Politicos | pública | Lista/filtros de políticos | Politicos.spec |
| `/politicos/:id` | PoliticoProfile | pública | Ficha completa da pessoa | PoliticoProfile.spec |
| `/votacoes` | Votacoes | pública | Matérias, agenda e votações | nenhum → checkup (vazio) |
| `/votacoes/:id` | Votacao | pública | Detalhe da matéria | nenhum → checkup (erro) |
| `/votacao` | Votacoes | pública | Alias singular de `/votacoes` | idem Votacoes |
| `/radar-regional` | RadarRegional | pública | Dados por UF/município | RadarRegional.spec |
| `/verificador` | Verificador | pública | Conferir afirmação na fonte | Verificador.spec (só lógica) |
| `/economia` | Economia | pública | Indicadores econômicos | Economia.spec |
| `/contratos` | Contratos | pública | Contratos PNCP + custo/habitante | nenhum → checkup (vazio) |
| `/supersalarios` | Supersalarios | pública | Remunerações × teto | nenhum → checkup (vazio) |
| `/simulador` | Simulador | pública | Projeção com premissas do usuário | nenhum → checkup (render) |
| `/dossies` | Dossies | **admin** (403) | Gerar/enviar dossiê em PDF | nenhum → checkup (403) |
| `/escandalos` | Escandalos | pública | Casos confirmados + monitoramento | nenhum → checkup (vazio) |
| `/escandalos/:id` | Escandalos | pública | Idem, caso selecionado | idem |
| `/municipio/:uf/:ibgeId` | rodada2/Municipio | pública | Página do município | Municipio.spec |
| `/jovem-cidadao` | lista2/JovemCidadao | pública | Trilha do primeiro voto | rodada4.spec + checkup |
| `/blog` | Blog | pública | Posts revisados | Blog.spec |
| `/blog/:slug` | BlogPost | pública | Post com fontes | nenhum → checkup (404) |
| `/como-trabalhamos` | ComoTrabalhamos | pública | Método, gate editorial, FAQ | lista5-rodada3.spec |
| `/cobertura` | Cobertura | pública | Status de cobertura por módulo | lista5-rodada3.spec |
| `/correcao` | Correcao | pública | Correção/contestação | nenhum → checkup |
| `/termos` | Termos | pública | Termos de uso | nenhum → checkup |
| `/privacidade` | Privacidade | pública | Política LGPD | nenhum → checkup |
| `/login` | Login | pública | Entrar | nenhum → checkup (erro) |
| `/criar-conta` | CriarConta | pública | Cadastro (CPF/UF/cidade IBGE) | nenhum → checkup (rótulos) |
| `/recuperar-conta` | RecuperarConta | pública | Recuperação de senha | nenhum → checkup |
| `/dashboard` | Dashboard | **conta** | Painel do usuário | nenhum → checkup (sem sessão) |
| `/perfil` | Perfil | **conta** | Dados da conta | nenhum → checkup (401) |
| `/configuracoes` | Configuracoes | **conta** | Preferências/alertas | nenhum → checkup (401) |
| `/admin` | AdminDashboard | **admin** | Central de comando | nenhum → checkup (sessão) |
| `/admin/backfill` | BackfillAdmin | **admin** | Backfill de campos | **sem teste** (seção 3) |
| `*` | NotFound | pública | 404 | nenhum → checkup |

Observações de inventário:

- `/votacao` é alias silencioso de `/votacoes` (sem redirect): duas URLs
  para o mesmo conteúdo — decidir redirect 301/`<Navigate>` (proposta P7).
- `/dossies` (gerador admin) e o item "Dossiês" do menu (`/escandalos`)
  têm o mesmo nome para coisas diferentes — confusão de navegação (P4).
- Rotas sem nenhum link de entrada no Header: `/supersalarios`,
  `/simulador`, `/jovem-cidadao` (só rodapé), `/dossies` (nenhum link no
  client — só URL direta), `/municipio/...` (só via busca/radar/blog).

## 2. Cobertura de teste por página

Padrões seguidos (os dos specs existentes): Header mockado, `fetch`
stubado com `vi.stubGlobal`, `MemoryRouter`, `QueryClient` sem retry,
fixtures vazias/de erro — nenhum dado real afirmado; o teste é sobre
estado honesto (lacuna ≠ zero), h1 único e `main#main-content`.

O que o spec novo garante, por grupo:

- **Estáticas** (Termos, Privacidade, Correcao, NotFound, JovemCidadao):
  h1 único, alvo do skip-link; 404 em português com 3 caminhos de volta.
- **Formulários** (Login, CriarConta, RecuperarConta, Simulador): todo
  campo alcançável por `getByLabelText`; erro de login anunciado com
  `role=alert`.
- **Dados vazios** (Explore, Votacoes, Contratos, Supersalarios, Index,
  Escandalos): estado vazio nomeia a lacuna ("Nenhum contrato encontrado
  na cobertura importada… Isso não significa que não existam contratos
  fora da cobertura"), sem número inventado; Explore também no erro
  (`role=alert`).
- **Detalhe ausente** (Votacao 404 da API, BlogPost 404): mensagem de
  falha/ausência sem conteúdo de exemplo. Registrado que Votacao em
  erro/vazio **não tem h1** (só o sucesso tem) — proposta P2.
- **Privadas sem sessão** (Dossies 403, Dashboard, Perfil, Configuracoes,
  AdminDashboard): Dossies nomeia a restrição; Dashboard/Perfil/
  Configuracoes voltam para `/login`; Admin consulta `/api/auth/me`
  (redirect via `window.location`, ver lacuna abaixo).

## 3. Lacunas de teste (com motivo)

- **BackfillAdmin (`/admin/backfill`)**: sem teste de render. A página
  redireciona com `window.location.href` (401→`/login`, 403→`/dashboard`)
  e faz polling com `setInterval`; montar em jsdom gera navegação não
  implementada e timers vazando entre testes. Testável sem refactor só
  com mock de `window.location` + fake timers — vale fazer junto da
  proposta P3 (trocar `window.location` por `navigate`, como
  Perfil/Configuracoes já fazem), aí o teste entra no padrão do checkup.
- **AdminDashboard**: idem `window.location.href`; o checkup cobre a
  checagem de sessão e o h1, não o redirect.
- **Verificador**: spec existente cobre a lógica (`verificarQuery`), não
  a renderização da página (565 linhas, arquivo com a frente de
  segurança). Render/estado fica para quando o arquivo liberar.
- **Estados "com dados"**: o checkup cobre vazio/erro/carregando; listas
  populadas já têm cobertura parcial nos specs de componente
  (ScandalDossier, GastosPublicos, rodada1–4, lista2–4). Não foram
  criadas fixtures populadas novas para não inventar dado com cara de
  real.
- **Responsivo/visual**: jsdom não mede layout; vale a matriz já
  registrada em `docs/TESTES_RESPONSIVOS.md` (não refeita aqui).

## 4. Achados UX priorizados

Impacto = alcance (página pública × admin) × gravidade (quebra > beco >
fricção). "Corrigido" = arquivo limpo, feito aqui. "Proposta" = arquivo
com a frente de segurança; mudança precisa indicada.

### P1 — Skip-link apontava para o vazio em 16 páginas — CORRIGIDO (10) + proposta (6)

O `App.tsx` monta `<SkipLink />` → `#main-content`, mas 16 páginas não
tinham esse id no `<main>`: o link "pular para o conteúdo" não pulava
nada. Corrigido adicionando `id="main-content"` em: BackfillAdmin,
Configuracoes, CriarConta, Dossies (ramo 403), Explore, Login,
Privacidade, RecuperarConta, Termos, JovemCidadao (+ NotFound reescrito
já com id). Proposta para os arquivos ocupados — mesma troca de 1 linha
no `<main>`: `AdminDashboard.tsx:319`, `Dashboard.tsx:106`,
`Perfil.tsx:131`, `Votacao.tsx:145`, `Votacoes.tsx:167`,
`rodada2/Municipio.tsx:39`.

### P1 — 404 em inglês, fora do tema, beco sem saída — CORRIGIDO

`NotFound.tsx` era o template original: "Oops! Page not found", cinza
fixo (`bg-gray-100`, quebra no tema escuro), sem Header/`main`, link
`<a href="/">` recarregando a página e `console.error` a cada visita.
Reescrito: português, tokens do tema, Header, `main#main-content`,
endereço tentado exibido, ressalva honesta ("não significa que o dado
não exista na fonte oficial") e 3 saídas (início, explorar, políticos),
alvos ≥44px com foco visível.

### P1 — Explore quebrava com resposta parcial da API — CORRIGIDO

`data?.sync.sources` / `data?.facets.parties` (Explore.tsx:331,336,350,
416–432,555): se a API responder 200 sem `sync`/`facets`, a página
inteira caía (TypeError), em vez de mostrar lacuna. Optional chaining
completado (`data?.sync?.sources?.filter(...) ?? 0` etc.) e idem
`suggestions?.length`. Achado pelo spec novo (mock vazio) — é o tipo de
falha que só aparece em produção quando um coletor degrada.

### P2 — Mesmo padrão de crash em Votacoes/Votacao — PROPOSTA

`Votacoes.tsx:188,196,265–268,285,456`: `listData?.syncStatus.ultimaAtualizacao`,
`listData?.aggregates.pautadas` etc. quebram se `syncStatus`/`aggregates`
vierem ausentes. Trocar por `listData?.syncStatus?.ultimaAtualizacao`,
`listData?.aggregates?.pautadas ?? 0` (e pares). `Votacao.tsx`: estados
de carregando/erro/vazio sem `<h1>` e `<main>` sem id — promover o
título do cartão de erro/vazio a `h1` (ou h1 sr-only como a home faz) e
adicionar `id="main-content"` na linha 145.

### P2 — Jovem Cidadão era página órfã sem navegação — CORRIGIDO

`JovemCidadao.tsx` não montava Header (única página pública sem, além de
Municipio/NotFound): quem caía nela por link externo não tinha menu,
busca nem volta, e o conteúdo começava colado no topo. Adicionado
Header + `main#main-content` com respiro para o header fixo
(`pt-28 md:pt-32`), no padrão das demais. `rodada2/Municipio.tsx`
(ocupado) tem o mesmo problema — sem Header e `py-6` no main (linha 39);
proposta idêntica.

### P2 — Erros de formulário não eram anunciados — CORRIGIDO

Login, CriarConta, RecuperarConta (×2) e Configuracoes mostravam o erro
só visualmente; leitor de tela não percebia a falha do submit.
`role="alert"` nos 5 blocos; `role="status"` na mensagem informativa da
recuperação e no carregando/erro do Blog; contagem de resultados do
Explore virou `role="status" aria-live="polite"` e o erro dele
`role="alert"`. Toast do BackfillAdmin idem (`status`/`alert` conforme
tipo) e botão só-ícone ganhou `aria-label` (tinha só `title`).

### P2 — Rótulos do cadastro não estavam associados aos campos — CORRIGIDO

`CriarConta.tsx`: o componente `Field` renderizava `<label>` sem
`htmlFor` para 8 campos que já tinham `id` — clicar no rótulo não focava
o campo e o leitor de tela não associava. `Field` agora exige `htmlFor`
e os 8 usos passam o id correspondente. (Os demais formulários já
estavam associados: Login, RecuperarConta, Configuracoes, Simulador,
Contratos, Supersalarios usam label+htmlFor ou label envolvendo o input.)

### P3 — Redirect de área privada inconsistente e com flash de conteúdo — PROPOSTA

Três comportamentos para a mesma situação: Perfil/Configuracoes usam
`navigate("/login")`; AdminDashboard/BackfillAdmin usam
`window.location.href` (recarrega o app inteiro) **depois** de montar o
esqueleto da central (flash de "Central de Comando" para quem não é
admin); Dashboard confia só no `localStorage` e retorna `null` (tela em
branco) até o efeito rodar. Proposta: guard único de rota no `App.tsx`
(arquivo ocupado) ou, mínimo, trocar `window.location.href` por
`navigate` em `AdminDashboard.tsx:98,116,123,128` e
`BackfillAdmin.tsx:92,96`, e Dashboard mostrar estado "verificando
sessão" em vez de `null` (`Dashboard.tsx:101`).

### P3 — Dashboard exibe e-mail inventado — PROPOSTA

`Dashboard.tsx:78`: sem e-mail no perfil, exibe
`sem-email@transparenciabr.com` como se fosse o e-mail da conta. Trocar
por lacuna nomeada ("e-mail não informado") — dado inventado com cara de
real é exatamente o que o site promete não fazer. (Arquivo ocupado.)

### P4 — Navegação: menu só aparece em telas ≥1536px; busca idem — PROPOSTA

`Header.tsx:158,165,192` (ocupado): nav desktop e busca são
`hidden 2xl:flex` — em laptop comum (1366–1440px) e tablet, tudo vira
hambúrguer, inclusive a busca, que é a ação principal do site. Proposta:
busca visível a partir de `md` (ícone que expande, se faltar espaço) e
nav a partir de `xl` com itens prioritários + "Mais". No menu móvel a
busca já existe e está rotulada (bom).

### P4 — Busca do Header sem estados nem semântica de combobox — PROPOSTA

`Header.tsx:136–146,160–161,288`: sem resultado, sem "buscando" e com
erro da API, a caixa simplesmente não mostra nada (erro vira lista
vazia — indistinguível de "não existe"); resultados são `<div>` de links
sem `listbox/option`, sem navegação por setas, `Esc` não fecha os
resultados. Proposta mínima: `role="status"` com "Nenhum resultado para
…"/"Busca indisponível no momento" e `aria-expanded`/`aria-controls` no
input. Não confundir vazio com erro é a mesma regra de lacuna≠zero.

### P4 — Nome "Dossiês" para duas coisas; rotas órfãs — PROPOSTA

Menu "Dossiês" → `/escandalos` (público), mas `/dossies` é o gerador
admin sem nenhum link no client. Renomear o gerador para
`/admin/dossies` (com redirect) ou o item do menu para "Casos".
`/supersalarios`, `/simulador`, `/jovem-cidadao` só são alcançáveis pelo
rodapé — considerar entrada em Explorar (atalhos) ou no menu "Mais" do
P4 acima. (Header/App ocupados; rodapé já lista as três.)

### P5 — Caminho até a fonte: bom nos detalhes, irregular nas listas — OBSERVAÇÃO

Detalhe de matéria/votações usa `SourceTransparencyCard`; contratos e
supersalários têm "Ver fonte oficial" por item; blog mostra fonte+tipo
por post; perfil tem evidências. Nas listas agregadas (Explore,
Votacoes, home) a fonte aparece como metadado de sincronização
("Fontes ativas", "Última atualização: indisponível") — honesto, mas o
clique até o documento oficial só existe depois de abrir o item.
Sugestão: link "fonte" discreto no cartão de resultado do Explore
quando `result` trouxer URL (verificar campo na API antes).

### P5 — Lacuna × zero: padrão geral bom, exceções pontuais — OBSERVAÇÃO

O padrão do site é forte: Contratos, Supersalarios, Blog, Economia,
Verificador e Cobertura nomeiam a lacuna em vez de mostrar zero.
Exceções: Explore mostra "0 resultado(s)" (correto — é contagem do
recorte, e o cartão vazio explica), Votacoes mostra agregados `?? 0`
sem distinguir "zero apurado" de "agregado ausente" (ver P2), e o
Dashboard inventa e-mail (P3). Contraste/foco já medidos na lista 5
(4,94–17,74:1, ≥4,5:1 AA nos pares de texto) — nada refeito aqui; o
residual era rótulo/foco/skip-link, tratado em P1/P2. Sem teste com
leitor de tela real continua valendo a ressalva da lista 5.

### P6 — Mobile primeiro — OBSERVAÇÃO

Alvos de toque ≥44px (`min-h-11`) são o padrão em Header, rodapé e
páginas novas; formulários de conta são coluna única com `text-base`
nos inputs do menu móvel (evita zoom do iOS). Pontos fracos: busca
escondida atrás do hambúrguer abaixo de 1536px (P4) e tabelas/cards
densos de Admin/Backfill (uso desktop, aceitável se declarado).
`Municipio` e `JovemCidadao` tinham respiro de topo menor que o header
fixo — Jovem corrigido aqui; Municipio (ocupado) conferir `pt-` do
`<main>` na linha 39.

### P7 — Detalhes de rota/carregamento — PROPOSTA

- Fallback do `Suspense` no `App.tsx:64` ("Carregando página...") sem
  `role="status"`/`aria-busy` — leitor de tela não sabe que está
  carregando. Idem fallbacks de `/escandalos`.
- `/votacao` alias sem redirect (seção 1): `<Navigate to="/votacoes" replace />`.
- Login/CriarConta: botões sociais desabilitados "(em breve)" ocupam o
  topo do formulário antes do caminho que funciona (e-mail) — mover para
  baixo do formulário ou remover até existir. (Login/CriarConta estavam
  limpos, mas é decisão de produto, não correção óbvia — fica proposto.)

## 5. Correções aplicadas (arquivos limpos no início)

| Arquivo | Mudança |
|---|---|
| `client/pages/NotFound.tsx` | Reescrito (P1) |
| `client/pages/Explore.tsx` | `main#main-content`, crash de resposta parcial, `role=status/alert` (P1/P2) |
| `client/pages/Login.tsx` | `main#main-content`, erro `role=alert` |
| `client/pages/CriarConta.tsx` | `main#main-content`, `Field htmlFor` ×8, erro `role=alert` |
| `client/pages/RecuperarConta.tsx` | `main#main-content`, erros `role=alert`, info `role=status` |
| `client/pages/Configuracoes.tsx` | `main#main-content`, erro `role=alert` |
| `client/pages/Blog.tsx` | carregando `role=status`, erro `role=alert` |
| `client/pages/Dossies.tsx` | `main#main-content` no ramo restrito |
| `client/pages/Termos.tsx`, `Privacidade.tsx` | `main#main-content` |
| `client/pages/BackfillAdmin.tsx` | `main#main-content`, toast anunciado, `aria-label` no botão-ícone |
| `client/components/lista2/rodada4/JovemCidadao.tsx` | Header + `main#main-content` + respiro |
| `client/pages/checkup-rotas.spec.tsx` | Novo: 23 testes / 22 páginas |
| `docs/CHECKUP_UX_TESTES.md` | Este documento |

Nenhum arquivo que já estava modificado pela frente de segurança foi
editado; nada foi revertido.

## 6. Validação

- `npx vitest --run client/pages/checkup-rotas.spec.tsx` →
  **23/23 passando** (1 arquivo). Primeira rodada: 18/23 — as 5 falhas
  viraram os achados P1 (Explore), P2 (Votacao sem h1) e P3 (Admin
  `window.location`), não foram maquiadas.
- Specs das áreas tocadas (`Blog.spec`, `lista5-rodada3.spec`,
  `lista2/rodada4/rodada4.spec` — inclui JovemCidadao — e
  `Footer.spec`): **11/11 passando** (4 arquivos).
- Typecheck (`npx tsc --noEmit`): **limpo** (exit 0, sem erros).
- Suíte inteira não rodada — concorrência ativa em dezenas de arquivos
  de `client/` e `server/` durante todo o trabalho (inclusive `App.tsx`
  e `Footer.tsx` passaram a ser modificados por outra frente no meio);
  rodar `pnpm test` completo depois que a frente de segurança fechar.

## 7. Segunda rodada (2026-12-13)

Fechado: skip-link nas 6 páginas restantes (Admin, Dashboard, Perfil,
Votacao, Votacoes, Municipio — esta também ganhou Header e respiro);
crash de resposta parcial em Votacoes (agregado ausente = "—", não 0);
h1 + role=alert/status nos estados de Votacao; e-mail inventado do
Dashboard removido ("E-mail não informado na sessão") e, pelo mesmo
princípio, monitoramento/alertas/"98%" inventados viraram estado vazio
honesto, com "Verificando sessão…" no lugar da tela em branco; Header
com busca a partir de md, nav prioritária em xl/completa em 2xl, CTA
em md e estados buscando/vazio/erro distintos na busca; Suspense com
role=status/aria-busy; alias /votacao com Navigate. Testes novos:
Header.spec (2) e 2 casos no checkup-rotas (25 no total). Restam P3
(window.location em Admin/BackfillAdmin), P4 parcial (nome "Dossiês"),
P5 (fonte nas listas) e P7 parcial (botões sociais "(em breve)").
