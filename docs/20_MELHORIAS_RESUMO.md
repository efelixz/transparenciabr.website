# 20 melhorias — resumo das rodadas (2026-12-12)

Implementação local, sem commit/push/deploy. Detalhe por item em
`RODADA1_20_MELHORIAS.md` … `RODADA4_20_MELHORIAS.md`.

Integração do coordenador: rotas das rodadas 1–3 montadas em `server/index.ts`
(sem loaders, respondem lacuna explícita), API pública montada sem datasets
(docs/limites visíveis, nenhum dado inventado), card "como votou" montado com
resolver vazio (404 honesto até ligar votos importados), rota
`/municipio/:uf/:ibgeId` e `SkipLink` no `App.tsx`.

Não montado de propósito: correção cidadã (aguarda store Postgres + revisor
nomeado; fila em memória perderia envios) e componentes de perfil das rodadas
(aguardam loaders reais para não exibir lacuna como se fosse a ficha).

Regra de leitura: código local pronto ≠ cobertura em produção. Cada item só
conta como entregue ao cidadão após deploy + importação da fonte oficial +
verificação na rota pública, na ordem do `CHECKLIST_PUBLICACAO.md`.
