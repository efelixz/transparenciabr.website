# Lista 50 · Rodada 1 (itens 1–10) — importação, Executivo, vínculo TSE, presença, gastos e idade dos dados

Trabalho local, sem commit/push/deploy e sem envio externo. Só arquivos
novos desta rodada foram criados; nenhum arquivo compartilhado
(`server/index.ts`, `client/App.tsx`, `package.json`, `schema.sql`,
docs existentes, `autoSync.ts`) foi editado. A ligação dos contratos
novos no auto-sync/rotas/UI é passo do responsável por esses arquivos,
usando os descritores exportados — os comandos pós-deploy abaixo dizem
exatamente o que rodar/conferir.

Arquivos novos:

- Servidor: `server/lista50/rodada1/` (`contratos.ts`, `orquestrador.ts`,
  `orquestradorCli.ts`, `executivoAutoSync.ts`, `cargosConfirmacao.ts`,
  `vinculoTse.ts`, `presenca.ts`, `gastosPerfil.ts`, `idadeDados.ts`,
  `index.ts`, `rodada1.spec.ts` — 20 testes).
- Cliente: `client/components/lista50/rodada1/` (`contratos.ts` espelho,
  `IdadeDosDados.tsx`, `CargosConfirmacao.tsx`, `PresencaOficial.tsx`,
  `rodada1.spec.tsx` — 3 testes).

Reaproveitados sem reescrita: importador do Executivo
(`importExecutiveOffices`/`executiveOffices`, parsers Planalto/TSE/
mesas/STF/PGR/BCB), `publicSpending` + contrato
`shared/public-spending.ts`, `import_reports`
(`server/lista5/rodada4/importReports.ts`, tipo `ImportCounts`),
importadores federais/TSE existentes e a rota
`GET /api/politicos/:slug/gastos-publicos`.

## Tabela item / status / evidência / lacuna / comando pós-deploy

| # | Item | Status | Evidência (arquivo · teste) | Lacuna nomeada | Comando pós-deploy |
|---|---|---|---|---|---|
| 1 | Importação inicial guiada com ordem e relatório | ✅ orquestrador + CLI | `orquestrador.ts` (plano ordenado com dependências, dry-run só onde o importador suporta, relatório por etapa, retomada por estado serializável, `sem_executor` em vez de sucesso fingido) · `orquestradorCli.ts` injeta os importadores reais · testes de plano/dry-run/retomada/bloqueio | Migração, presença e gastos têm CLI próprio e ficam `sem_executor` no orquestrador, com o comando equivalente no relatório | `npx tsx server/lista50/rodada1/orquestradorCli.ts --plano` → `--dry-run` → `--executar --estado=./importacao-inicial.estado.json` |
| 2 | Executivo completo no auto-sync (ministros/presidência/vice/primeira-dama etc.), agendável | ✅ plano por cadência pronto p/ registro | `executivoAutoSync.ts`: diária (Planalto + autoridades STF/PGR/BCB + damas), semanal (+ mesas e ex-presidentes), eleitoral (+ TSE do ciclo 2026/2022) com cron sugerido e rótulo `import_reports` · testes de cadência/anos TSE | Registro no `autoSync.ts` é do dono do arquivo compartilhado (esta rodada não o edita); hoje o passo diário roda sem mesas/ex-presidentes/TSE | Registrar `passosExecutivoAgendaveis()` no auto-sync; conferir `sync_state` chave `executivo:cargos` e relatórios em `import_reports` |
| 3 | Governadores com exercício confirmado ou lacuna rotulada | ✅ avaliação 27 UFs + componente | `cargosConfirmacao.ts#avaliarGovernadores`: só `em_exercicio` de fonte atual confirma; `eleito` (TSE) vira "eleito, exercício não confirmado" · `CargosConfirmacao.tsx` · testes | Sem coletor estadual por UF, o estado honesto continua "eleito sem confirmação" (gap já documentado em CARGOS_EXECUTIVO.md) | `pnpm db:pg:import:executivo -- --dry-run` e conferir cobertura; coletor estadual por UF é decisão/investimento à parte |
| 4 | Presidências Câmara/Senado com fonte oficial ou lacuna | ✅ avaliação + lacuna | `avaliarPresidenciasCasas`: exatamente 1 titular atual da API da casa; 0 = lacuna, >1 = ambíguo sem escolher · testes | APIs das casas não validadas ao vivo neste ambiente (proxy 403 já registrado); parser existente testado por unidade | `pnpm db:pg:import:executivo -- --dry-run` em staging e conferir as duas mesas no relatório de fontes |
| 5 | STF/PGR/Banco Central com fonte ou lacuna | ✅ avaliação + lacuna | `avaliarAutoridadesTopo` com fonte esperada e URL oficial de cada órgão · testes dos códigos de lacuna | STF já respondeu 403, PGR não nomeou titular no padrão esperado e BCB depende de JS neste ambiente; titular nunca inventado | `pnpm db:pg:import:executivo -- --dry-run` em staging; se a fonte responder, o registro entra pelo importador existente |
| 6 | Vínculo federal→TSE com decisão documentada e bloqueio sem vínculo (nunca homônimo) | ✅ decisão + portão | `vinculoTse.ts`: vincula só por SQ_CANDIDATO da mesma eleição, hash de CPF oficial idêntico ou revisão manual com evidência oficial; nome civil idêntico **não** vincula · testes incl. homônimo bloqueado | Perfis federais Câmara/Senado sem hash oficial/revisão seguem sem vínculo — por decisão, não por esquecimento | Nenhum comando novo: bens/doações já casam só por SQ_CANDIDATO; revisão manual futura deve gravar evidência+responsável |
| 7 | Patrimônio/doações só quando vinculado | ✅ portão de exibição | `filtrarPatrimonioDoacoes`: sem vínculo → nada exibido + lacuna; com vínculo → só registros da eleição/SQ vinculados; vinculado sem registro ≠ zero · testes | Candidatura vinculada sem importação de bens/doações mostra lacuna "aguardando importação", não zero | `pnpm db:pg:import:tse:assets:2026` e `pnpm db:pg:import:tse:donations:2026` (ano do ciclo; conferir `--dry-run`/amostra antes) |
| 8 | Presença oficial (nunca inferida de voto; % só com denominador oficial) | ✅ resumo + componente | `presenca.ts`: voto recusado como presença, falta nunca calculada por subtração, percentual só com denominador oficial válido · `PresencaOficial.tsx` · testes | Arquivo de presença da Câmara não traz denominador de sessões elegíveis nem ausências/justificativas nesta coleta — percentual e faltas ficam lacuna | `pnpm db:pg:import:camara-activity` (coleta existente); denominador oficial é coleta nova a decidir |
| 9 | Gastos públicos por pessoa ligados ao perfil (categorias nunca somadas, estrutura rotulada) | ✅ visão por categoria ligada ao slug | `gastosPerfil.ts#ligarGastosAoPerfil` sobre `PublicSpendingProfile` existente: pessoal × estrutura separados, subtotal só na mesma categoria+período, **sem campo de total geral**, fonte não oficial rejeitada · testes | Perfis sem importação de gastos seguem com as lacunas padrão da rota existente (sigilo/sem fonte/aguardando) | `pnpm db:pg:import:gastos-publicos`; conferir `GET /api/politicos/:slug/gastos-publicos` |
| 10 | Idade dos dados por fonte visível ao cidadão (componente + contrato) | ✅ contrato + cálculo + componente | `idadeDados.ts` (atual/envelhecendo/desatualizado/sem data/data inválida pela cadência) + `contratos.ts#IdadeDadosFonte` + `IdadeDosDados.tsx` · testes servidor e cliente | Fontes sem `collected_at` registrado aparecem como "sem data de coleta" até a coleta gravar a data | Ligar `avaliarIdadeDados` nas respostas que já têm `collected_at`/`source_updated_at` e renderizar `IdadeDosDados` no perfil |

## Decisão do item 6 (resumo)

Nome civil exato continua valendo para vincular **cargo** do Executivo
(docs/CARGOS_EXECUTIVO.md), mas **não** para patrimônio/doações: erro
nesse vínculo atribui bens e doadores à pessoa errada, dano maior que
a lacuna. Vínculo federal→TSE só por (1) mesmo SQ_CANDIDATO da mesma
eleição, (2) hash de CPF idêntico gerado de fonte oficial nos dois
lados (CPF em texto nunca armazenado/comparado), ou (3) revisão manual
com URL de evidência oficial + responsável + data. Sem vínculo, o
perfil federal mostra a lacuna `sem_vinculo_tse_verificado`.

## Verificação

- Testes novos: `npx vitest --run server/lista50/rodada1/rodada1.spec.ts
  client/components/lista50/rodada1/rodada1.spec.tsx` → 23/23 passando.
- CLI do plano conferida: `npx tsx server/lista50/rodada1/orquestradorCli.ts
  --plano` lista as 9 etapas na ordem, sem executar nada.
- Typecheck escopado nos arquivos da rodada (incl. CLI, com
  `server/types/pg.d.ts`): limpo. O `tsc` completo do repo não
  terminou em ~7 min com as frentes paralelas rodando e foi
  encerrado; rodar `pnpm typecheck` na integração das 5 rodadas.
- Nenhuma coleta ao vivo foi feita nesta rodada (sem rede/banco de
  produção); fontes bloqueadas neste ambiente seguem como lacuna
  nomeada, com parser existente testado por unidade.
