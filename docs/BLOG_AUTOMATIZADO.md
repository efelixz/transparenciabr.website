# Blog automatizado de notícias — metodologia e operação

Implementado localmente em 2026-12-13. Sem commit/push/deploy nesta rodada.

## Princípio

Automação coleta e rascunha; **quem publica é o gate editorial**. Nenhum post
aparece em `/blog` sem revisão registrada (revisor identificado + data).
Sem revisor nomeado por Jefferson, o blog fica em estado vazio honesto.

## Fontes

| Fonte | Tipo | Estado | Termos |
|---|---|---|---|
| Agência Brasil (EBC) | oficial | habilitada | Reprodução permitida desde que citada a fonte; o blog usa título próprio e resumo curto atribuído, nunca texto integral |
| Agência Câmara | oficial | desligada | Confirmar URL do feed e termos em staging |
| Agência Senado | oficial | desligada | Matérias costumam autorizar reprodução mediante citação; confirmar feed/termos em staging |
| IBGE, Banco Central, Planalto | oficial | desligadas | Confirmar feed/formato e termos em staging |
| Imprensa comercial | imprensa | fora por padrão | Só entra com RSS público e termos que permitam, sempre como camada rotulada com link, sem copiar texto além de título/resumo próprio curto com atribuição |

Dry-run neste ambiente (2026-12-13): a rede local não alcançou o feed da
Agência Brasil (`fetch failed`, bloqueio já conhecido das fontes oficiais
neste ambiente). Pipeline validado por testes com feed sintético; a primeira
coleta real é passo de staging/produção.

## Pipeline

1. **Coletar** feeds habilitados (`server/blog/collect.ts`), com timeout e
   erro por fonte registrado, sem derrubar as demais.
2. **Deduplicar** por URL canônica e título quase idêntico: republicação da
   mesma agência conta 1 origem, nunca confirmação múltipla.
3. **Classificar** em política, economia, cidade, contratos ou escândalos
   (monitoramento rotulado). Sem categoria editorial, o item é rejeitado
   com motivo registrado.
4. **Rascunhar** (`server/blog/core.ts`): título próprio por regra, resumo
   automático só com frases da descrição coletada, fatos atribuídos,
   inferências separadas, números apenas como trechos literais da fonte,
   divergência e contraditório quando a fonte trouxer.
5. **Fila de revisão** (`GET /api/admin/blog/revisao`, só admin).
6. **Publicar** só via `POST /api/admin/blog/:slug/aprovar`, que registra
   revisor e data e passa pelo gate: sem revisor, sem fonte https ou com
   número sem fonte correspondente, o gate bloqueia com o motivo.
   Rejeição também fica registrada.

Anti-alucinação: nenhum número é gerado; investigação não é condenação;
presunção de inocência aparece em item de monitoramento; divergência entre
fontes vira divergência explícita, sem vencedor escolhido sem documento.

## Produto

- `/blog`: lista com categorias, busca e estado vazio honesto.
- `/blog/:slug`: resumo automático rotulado, fatos, números com link para a
  fonte, leitura/limites, divergência, contraditório, "Como isso te
  afeta?" quando preenchido, vínculos para perfil de político e página de
  cidade só com vínculo documentado, fontes e compartilhamento.
- `/blog/rss.xml`: RSS só com publicados.
- `/sitemap.xml`: blog + posts publicados (SEO básico).

## Automação e operação

- Worker: `BLOG_ENABLED=true` liga a coleta agendada
  (`BLOG_INTERVAL_MS`, padrão 3h, mínimo 15min;
  `BLOG_MAX_DRAFTS_PER_RUN`, padrão 10, teto 50).
- Manual: `pnpm blog:collect -- --dry-run` relata sem gravar;
  `pnpm blog:collect` grava rascunhos na fila.
- Idempotência por hash URL+tema (`blog_posts.source_hash` único).
- Relatório de cada rodada em `blog_collection_runs`: coletados,
  deduplicados, rejeitados com motivo, rascunhos criados e erros por fonte.
- Nenhum envio externo (newsletter, social) existe; ligar exige aprovação
  e configuração de Jefferson.

## Como revisar e aprovar

1. Admin abre a fila em `GET /api/admin/blog/revisao`.
2. Confere título, resumo, números contra a fonte linkada e o contraditório.
3. Aprova (`POST /api/admin/blog/:slug/aprovar`) ou rejeita
   (`POST /api/admin/blog/:slug/rejeitar`). A decisão fica registrada com
   revisor e data no post.

## Decisões registradas (2026-12-13)

Jefferson delegou a escolha ("você escolhe o que é melhor"). Fica assim:

- **Revisor editorial: Jefferson**, como admin. Sem aprovação registrada
  dele, nada publica. Um segundo revisor pode entrar depois para os
  dossiês, sem mudar o gate.
- **Frequência: coleta a cada 3 horas** (`BLOG_INTERVAL_MS` padrão),
  **teto de 10 rascunhos por rodada** (`BLOG_MAX_DRAFTS_PER_RUN` padrão).
  É o equilíbrio entre notícia fresca e fila revisável por uma pessoa.
- **Categorias: manter as cinco** (política, economia, cidade, contratos
  e escândalos em monitoramento rotulado). **Tom: linguagem simples e
  neutra**, fato separado de inferência, sem torcida.
- Habilitar as demais fontes oficiais só após conferência em staging;
  imprensa, um dia, apenas com termos permitidos.
