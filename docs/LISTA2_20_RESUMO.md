# Segunda lista de 20 melhorias — resumo (2026-12-12)

Implementação local, sem commit/push/deploy. Detalhe por item em
`LISTA2_RODADA1.md` … `LISTA2_RODADA4.md`.

Integração do coordenador: rotas das 4 rodadas montadas em `server/index.ts`
sem loaders (leituras respondem lacuna explícita; simulação de aposentadoria
e cálculos puros funcionam), rota `/jovem-cidadao` no `App.tsx` e registro do
PWA leve no `main.tsx` (cache nunca guarda `/api/` nem sessão).

Validação do conjunto: typecheck limpo, 648 testes em 127 arquivos passando,
build cliente+servidor OK. Matriz responsiva não refeita: harness Playwright
fora do repo indisponível neste ambiente; última matriz válida segue 143
combinações sem overflow/Invalid Date.

Regra de leitura: código local pronto ≠ cobertura em produção. Cada item só
conta para o cidadão após deploy + importação da fonte oficial + verificação
na rota pública, na ordem do `CHECKLIST_PUBLICACAO.md`. Nenhum loader real
desta lista está ligado ainda; nenhum número novo chega ao cidadão antes disso.
