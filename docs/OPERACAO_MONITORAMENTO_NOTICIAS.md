# Operação — monitoramento, dossiês e notícias do perfil

Frente B (2026-12-13): fim do "monitoramento: carregando…" preso e das
notícias do perfil que nunca carregavam. Leitura separada de coleta,
timeout explícito em toda requisição e estado de erro honesto com
"tentar novamente" — carregando só enquanto há requisição viva.

## Causas encontradas

1. **Monitoramento preso**: `GET /api/escandalos/monitoramento` coletava
   de forma síncrona dentro da requisição (GDELT com timeout de 12s,
   depois RSS do Google Notícias com mais 12s, depois consultas ao banco
   em série por item). Sem cache quente (restart/deploy), a tela ficava
   em "carregando…" por >24s — e o cliente não tinha timeout, então uma
   requisição travada prendia a tela para sempre. Em falha, a API
   respondia `200 {items: []}`, indistinguível de "nenhuma matéria".
2. **Notícias do perfil**: lista vazia era rotulada como falha
   ("Não foi possível carregar notícias recentes") sem botão de retry, e
   a coleta (`importNewsData`) não tinha caminho executável: sem
   `NEWS_API_KEY` ela apenas "simulava" e não gravava nada; o guard de
   CLI usava `require.main` num projeto ESM; e `latest_news_json` com
   chaves `publisher`/`published_at` era descartado na leitura
   ("Fonte nao identificada", sem data).

## Como funciona agora

### `GET /api/escandalos/monitoramento` (leitura, nunca coleta síncrona)

Responde de imediato com a última coleta conhecida — cache em memória
(TTL 15 min) ou, após restart/deploy, a fila editorial persistida
(`scandal_editorial_queue`, itens `news_candidate` dos últimos 7 dias) —
e dispara a coleta em background (deduplicada; cooldown de 60s após
falha para não martelar as fontes). Payload:

| Campo | Significado |
|---|---|
| `items` | matérias da última coleta concluída (pode ser `[]`) |
| `collectedAt` | quando essa coleta concluiu (`null` se nunca coletou) |
| `status` | `ok` · `vazio` (coletou, nada encontrado) · `coletando` (primeira coleta em andamento) · `desatualizado` (servindo última coleta enquanto atualiza/falha) · `indisponivel` (coleta falhou e não há dado) |
| `collecting` / `stale` | coleta em andamento / dado servido é da coleta anterior |
| `retryAfterSeconds` | espera sugerida após falha (cooldown) |

O cliente (`client/lib/monitoramento.ts`) usa timeout de 10s por
requisição, reconsulta no máximo 6 vezes a cada 3s enquanto o servidor
declara coleta em andamento, e mostra estado de erro com "Tentar
novamente" (sem reload da página). Monitoramento continua sendo
descoberta jornalística não confirmada — **não é acusação**.

### Notícias do perfil

Vêm no payload do perfil (`ultimasNoticias`). Vazio = "nenhuma notícia
indexada para este perfil até agora" (não é falha), com botão que
reconsulta de verdade (sem o cache local de 5 min, timeout de 15s);
erro só aparece se essa reconsulta falhar. Toda requisição do cliente
de políticos tem timeout explícito de 20s por tentativa.

## Caminho executável pós-deploy (idempotente)

Pré-requisito: migrations aplicadas (`pnpm db:pg:migrate`) e
`DATABASE_URL` do ambiente (Coolify: rodar dentro do container da app
ou via comando one-off com as mesmas variáveis).

```bash
# 1) Coletar monitoramento agora e persistir na fila editorial
#    (a página passa a servir essa coleta mesmo após restart)
pnpm scandals:monitoramento:coletar

# 2) Semear os dossiês documentados (Banco Master, INSS, …) na fila
#    editorial como curated_dossier, aguardando revisão dupla.
#    Reexecutar não sobrescreve progresso editorial (DO NOTHING).
pnpm scandals:dossies:seed

# Os dois de uma vez:
pnpm scandals:monitoramento:tudo

# 3) Notícias do perfil (RSS público do Google Notícias; NEWS_API_KEY
#    opcional troca a fonte para NewsAPI). Sem argumentos: 20 políticos
#    mais recentes. Aceita [limite] e [slug] de um perfil específico.
pnpm db:pg:import:news 100
pnpm db:pg:import:news 1 <slug-do-politico>
```

Todos são idempotentes: monitoramento faz upsert por `candidateId`,
o seed usa `ON CONFLICT DO NOTHING` e as notícias deduplicam por
`(politician_id, url)`. Rodar de novo não duplica nem promove nada.

Agendamento sugerido (cron do Coolify ou do host, fora do código):
monitoramento a cada 15–30 min, notícias 1–2×/dia em lotes. Sem
agendamento, a primeira visita após o TTL dispara a coleta em
background e a tela se atualiza sozinha (estado `coletando`/
`desatualizado`) — nunca fica presa.

## Gate editorial (inalterado)

Nada aqui promove item: monitoramento segue `notícia não confirmada` e
dossiê semeado entra com o `reviewStatus` original da curadoria
(`aguardando_revisao_dupla`/`historico_em_curadoria`) e
`publicavelComoDossie: false`. Sair de monitoramento continua exigindo
documento primário + vínculo pessoa–documento + contraditório +
revisão dupla (ver `docs/COBERTURA_ESCANDALOS.md` e
`docs/DOSSIES_BANCO_MASTER_INSS.md`). Dossiê confirmado continua
dependendo dessa curadoria — zero dossiês publicados é o estado
honesto até lá, não um bug de carregamento.

## Se algo parecer preso

1. `curl -s https://<dominio>/api/escandalos/monitoramento | head -c 400`
   — confira `status`, `collectedAt` e `retryAfterSeconds`.
2. `status: indisponivel` persistente = GDELT e Google Notícias
   inacessíveis a partir do servidor (rede/egress) ou fontes fora do ar;
   o log traz `[escandalos] coleta de monitoramento falhou`.
3. `status: coletando` por mais de ~1 min = coleta travada; reiniciar a
   app limpa o estado em memória e a leitura volta da fila persistida.
4. Notícias vazias num perfil específico: rode
   `pnpm db:pg:import:news 1 <slug>` e confira a saída
   (`noticiasInseridas`/`falhas`).
