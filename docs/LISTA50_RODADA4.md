# Lista 50 · Rodada 4 — itens 31–40 (blog, revisão, derivados, monitoramento)

Camada de ligação sobre o que já existe (`server/blog`, `server/lista3/rodada1`,
`server/dossier/curatedDossierModel.ts`, `server/data/curatedScandalDossiers.ts`,
`server/pipeline/monitoramentoCli.ts`). **Nenhum arquivo compartilhado nem
`server/blog` foi editado.** Sem commit/push/deploy nesta rodada, nenhum envio
externo, nenhuma notícia inventada, imprensa sempre rotulada e gate editorial
intacto: nada publica sem revisão registrada de Jefferson.

Arquivos novos:

- Servidor: `server/lista50/rodada4/` (`fontesOficiais.ts`, `revisao.ts`,
  `postPublico.ts`, `derivados.ts`, `monitoramento.ts`, `routes.ts`,
  `index.ts`, `rodada4.spec.ts`)
- Cliente: `client/components/lista50/rodada4/` (`comum.tsx`,
  `FilaRevisaoAdmin.tsx`, `PostBlog.tsx`, `DerivadosBlog.tsx`,
  `MonitoramentoDossies.tsx`, `index.ts`, `rodada4.spec.tsx`)

## Tabela item / status / evidência / lacuna

| Item | Status | Evidência | Lacuna |
|---|---|---|---|
| 31 Coleta com fontes oficiais conferidas | Feito (camada) | `fontesOficiais.ts`: `avaliarFontesBlog`, `fontesParaColeta` (hoje só Agência Brasil), `validarHabilitacao` recusa sem feed+termos conferidos; testes 31 | Câmara/Senado/IBGE/BC/Planalto seguem **desligadas**: conferência tentada em 2026-12-13 neste ambiente não alcançou os feeds (rede bloqueada; BC HTTP 405 no HEAD; Planalto HTTP 403). Conferir feed+termos em staging e registrar em `CONFERENCIAS_FONTES` é o passo que falta — nenhuma foi ligada por presunção |
| 32 Fila de revisão no admin utilizável | Feito (contratos+componente+rotas) | `revisao.ts`: `montarFilaRevisao` (checklist do gate antes da decisão), `aplicarDecisaoRevisao` (aprovar pelo gate existente; rejeitar exige motivo; trilha `EntradaTrilhaRevisao`); `FilaRevisaoAdmin.tsx`; rotas admin em `routes.ts` | Persistência da trilha: coordenador liga `registrarTrilha`/`listarTrilha` (tabela sugerida abaixo). A rota antiga `POST /api/admin/blog/:slug/rejeitar` continua aceitando sem motivo — trocar pela desta camada é fiação do coordenador |
| 33 Post com fontes/divergência/contraditório visíveis | Feito | `postPublico.ts: montarPostPublico` (null se não publicado; imprensa rotulada "alegação noticiada"; ausência de divergência/contraditório vira texto honesto visível); `PostBlog.tsx: PostBlogPublico` | Divergência/contraditório só existem se a coleta/curadoria preencher `divergence`/`counterpoint` no post — hoje nascem `null` e a UI mostra a ausência |
| 34 Categorias e busca | Feito | `buscarPostsPublicados` (só publicados, contagem por categoria, busca sem acento, categoria inválida = erro); `BuscaCategoriasBlog` | Ligar na página `/blog` existente é fiação do coordenador (a página já tem categoria/busca próprios) |
| 35 RSS/sitemap só publicados | Feito | `rssBlogPublicados`/`sitemapBlogPublicados` reaplicam o filtro sobre `buildBlogRss`/`buildSitemap`; `slugsNaoPublicadosNoXml` audita vazamento; teste com rascunho no loader | As rotas vivas `/blog/rss.xml` e `/sitemap.xml` já filtram; estas são a versão auditável da camada (`/api/lista50/rodada4/blog/rss.xml`) |
| 36 Newsletter só de aprovado, fila local | Feito | `derivados.ts: newsletterDeAprovados` liga blog publicado+revisado à `gerarEdicaoNewsletter`/`enfileirarEdicaoLocal` da lista3/rodada1; `envioExterno: "desativado"`; teste com assinatura opt-in e e-mail mascarado | Sem provedor de envio (por desenho); assinaturas/outbox precisam de persistência do coordenador. Post aprovado sem cidade não entra na edição da cidade (lacuna registrada na resposta) |
| 37 Podcast roteiro de aprovado, sem imitar voz real | Feito | `podcastDeAprovados` → `montarRoteiroPodcast`; `vozTipo` diferente de `sintetica_generica` é recusado em código; áudio em lacuna honesta | Sem provedor de áudio: roteiro pronto, áudio não gerado. Ligar provedor de voz sintética genérica é decisão/integração posterior |
| 38 Vídeo curto de aprovado, fonte na tela | Feito | `videoCurtoDeAprovado` → `gerarVideoCurto` (roteiro em cenas + SVG 1080×1920 com nome+domínio da fonte); rascunho recusado; `VideoCurtoAprovado` exibe o SVG como imagem | Renderizar/publicar o vídeo é etapa posterior com aprovação; aqui é roteiro+card local |
| 39 Monitoramento sem promover | Feito | `monitoramento.ts: listarMonitoramento` (`promovido: false` sempre, rótulo "não é acusação", presunção de inocência), `tentarPromoverMonitoramento` recusa sempre nomeando o caminho real; `MonitoramentoSemPromover` | Promoção continua exigindo, fora do blog: documento primário + vínculo + contraditório + revisão dupla |
| 40 Dossiês seed com gate e segundo revisor pendente | Feito (auditoria) | `auditarDossiesSeed` audita os 4 dossiês seed contra `evaluateDossierReadiness`; `confirmados: 0`; seed existente idempotente (`pnpm scandals:dossies:seed`); `DossiesSeedGate` | **Segundo revisor PENDENTE — decisão de Jefferson.** Sem ele (e sem fechar o checklist), zero confirmado por desenho. Nomear o revisor não confirma nada sozinho (teste prova) |

## Regras que a camada reforça em código

- **Aprovado = publicado + revisão registrada.** Publicado sem
  `reviewerId`/`reviewedAt` é rebaixado na conversão para derivados e
  excluído com lacuna (`blogParaConteudoEntrada`).
- **Filtro reaplicado:** lista, busca, RSS, sitemap e post público filtram
  `status === "publicado"` mesmo se o loader entregar tudo.
- **Imprensa rotulada:** `rotuloTipoFonte` — oficial é fato atribuído;
  imprensa é "alegação noticiada, não fato confirmado".
- **Rejeição com motivo** e trilha por decisão (quem/quando/de→para/motivo).
- **Nenhum envio externo:** newsletter só fila local deduplicada; podcast sem
  provedor não gera áudio; vídeo não é publicado.

## Fiação (coordenador, 1 chamada + loaders)

```ts
import { registerLista50Rodada4Routes } from "./lista50/rodada4/routes";
import { requireAdmin } from "./security/auth";
import {
  getPostBySlugAnyStatus,
  listPublishedPosts,
  listReviewQueue,
  savePost,
} from "./blog/repository";

registerLista50Rodada4Routes(app, {
  requireAdmin,
  listarPosts: async () => [
    ...(await listPublishedPosts({ limit: 100 })),
    ...(await listReviewQueue()),
  ],
  obterPost: getPostBySlugAnyStatus,
  salvarPost: savePost,
  registrarTrilha: async (entrada) => { /* INSERT blog_review_trail */ },
  listarTrilha: async () => { /* SELECT ... ORDER BY em DESC LIMIT 100 */ },
});
```

Rotas: `GET /api/lista50/rodada4/blog/fontes` · `GET .../blog?categoria=&q=` ·
`GET .../blog/post/:slug` · `GET .../blog/rss.xml` · `GET .../blog/sitemap.xml` ·
`GET .../monitoramento` · `GET .../dossies-seed` ·
admin: `GET .../admin/revisao`, `POST .../admin/revisao/:slug/aprovar`,
`POST .../admin/revisao/:slug/rejeitar` (body `{ motivo }`),
`POST .../admin/derivados/newsletter|podcast`, `POST .../admin/derivados/video-curto/:slug`.
Sem loader, leitura responde lacuna honesta; sem persistência, decisão
responde 503 sem aplicar nada.

Tabela sugerida para a trilha (migration é do coordenador):

```sql
CREATE TABLE IF NOT EXISTS blog_review_trail (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL,
  decisao TEXT NOT NULL CHECK (decisao IN ('aprovado','rejeitado')),
  de_status TEXT NOT NULL,
  para_status TEXT NOT NULL,
  revisor_id TEXT NOT NULL,
  motivo TEXT,
  em TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Componentes: montar `FilaRevisaoAdmin` na área admin com callbacks para as
rotas acima; `PostBlogPublico`/`BuscaCategoriasBlog` na página do blog;
`NewsletterAprovados`/`PodcastAprovados`/`VideoCurtoAprovado` onde os
derivados forem exibidos; `MonitoramentoSemPromover`/`DossiesSeedGate` na
página de escândalos/monitoramento.

## Testes

- `server/lista50/rodada4/rodada4.spec.ts` — 17 testes (itens 31–40 + rotas).
- `client/components/lista50/rodada4/rodada4.spec.tsx` — 6 testes de componente.
