# Votações nominais — Câmara e Senado

Como cada parlamentar votou, ligado à matéria, ao político (por ID oficial da
casa), partido/UF na data do voto, resultado e fonte oficial. Implementado em
2026-12-12; ver também `docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md`.

## Fontes oficiais

- **Câmara dos Deputados** (Dados Abertos, sem credencial):
  `GET https://dadosabertos.camara.leg.br/api/v2/votacoes?dataInicio&dataFim`
  (paginado via `links.next`, só mesmo host) e
  `GET /votacoes/{id}/votos` para o voto de cada deputado
  (`tipoVoto`, `deputado_.id/nome/siglaPartido/siglaUf`).
  Resultado: `aprovacao` 1 = aprovada, 0 = rejeitada, `null` = fonte não
  declarou resultado (nunca exibido como rejeição).
- **Senado Federal** (Dados Abertos, sem credencial):
  `GET https://legis.senado.leg.br/dadosabertos/votacao?dataInicio&dataFim`,
  em blocos de até 30 dias; cada item traz matéria e `votos` nominais
  (`codigoParlamentar`, `nomeParlamentar`, `descricaoVotoParlamentar`).

## Regras de honestidade

- Voto e presença só existem quando a fonte os traz. Nome fora da lista **não**
  é ausência comprovada; voto "Sim" **não** vira presença declarada.
  `presence` só é preenchido para ausência/presença explícitas da fonte.
- Votação simbólica (Câmara retorna `dados: []` em `/votos`) é contada à parte
  no resumo da coleta e nunca preenchida com nomes.
- Sigla ambígua (ex.: "A") não é adivinhada: vira `OUTRO` com o rótulo bruto
  preservado em `vote_label_raw`.
- Vínculo com político só por `source_house` + `external_id` oficiais, nunca
  por semelhança de nome. Sem vínculo, o voto aparece com nome/partido/UF da
  fonte, sem link de perfil.
- Estados parciais são explícitos: cobertura (período, total de votações/votos,
  última coleta, por casa) acompanha lista, detalhe da matéria e perfil;
  falha de consulta é "indisponível", diferente de "ainda não coletado".

## Coleta diária

O auto-sync (`server/postgres/autoSync.ts`, 09:00 e 20:00 America/Sao_Paulo)
roda a etapa `federal_votes` com janela de **7 dias** (sobreposição para
registros tardios). A gravação é idempotente
(`ON CONFLICT (matter_id, external_vote_id, voter_name)`), com retry/backoff
respeitoso em 429/5xx (`officialRequest`, respeita `Retry-After`) e pausa
entre chamadas. Falha de uma casa não apaga a outra: o resumo sai `parcial`
e fica registrado em `sync_state` na chave `nominal_votes:last_run`.
`AUTO_SYNC_VOTES_LIMIT` é o teto de votações por casa por rodada (mínimo 500).

## Comandos

Pré-requisito: schema atualizado (`pnpm db:pg:migrate` aplica as colunas novas
de `legislative_votes`: `voter_external_id`, `party_acronym`, `state`,
`vote_label_raw`, `presence`, `voting_description`, `voting_result`, `organ`,
`collected_at`) e `DATABASE_URL` do ambiente alvo. Sem credencial das casas.

```bash
# Coleta padrão (últimos 7 dias, Câmara + Senado)
pnpm db:pg:import:votes

# Backfill de 90 dias (blocos de 30 dias, idempotente)
pnpm db:pg:import:votes -- --days=90

# Janela explícita / uma casa só / teto por casa
pnpm db:pg:import:votes -- --inicio=2026-01-01 --fim=2026-01-31 --casa=camara --max=500

# Só Senado (padrão histórico deste script: 90 dias)
pnpm db:pg:import:senate-votes -- --days=30
```

Exit code: `1` só quando as duas casas falham (`erro`); `parcial` avisa no log
e mantém os dados da casa que respondeu.

## Onde aparece

- `GET /api/legislativo/materias` — `comVotacao` real, resultado da última
  votação importada por matéria, `aggregates.coberturaVotosNominais` e filtros
  `comVotacao=true`, `approved=true`, `rejected=true` (sobre o resultado
  importado). Página `/votacoes` mostra cobertura e esses filtros.
- `GET /api/legislativo/materias/:id` — `votacoesNominais` agrupadas por
  votação (placar, descrição, resultado, órgão, data/hora, fonte, votos com
  nome/partido/UF) + `coberturaVotosNominais`. Página `/votacoes/:id` tem a
  seção "Como cada parlamentar votou" com busca e filtro por voto.
- `GET /api/politicos/:slug/votos?escolha=SIM&casa=camara&ano=2026` — votos do
  político com resultado, partido/UF na data e fonte. Aba "Votações" do perfil
  filtra por voto e busca, e mostra o período importado.

## Testes

`server/postgres/nominalVotes.spec.ts` — fixtures no formato das APIs oficiais:
parsing Câmara/Senado, `aprovacao: null`, votação simbólica vazia, ausência
declarada sem inferência, deduplicação, janela/blocos, paginação só no host
oficial, persistência idempotente (mesmas chaves ao rodar de novo).

```bash
npx vitest --run server/postgres/nominalVotes.spec.ts
```

## Pendências / limites conhecidos

- Validar contra as APIs ao vivo e um banco de staging: nesta rodada não havia
  `.env`/banco local nem acesso de rede às APIs a partir do ambiente de
  trabalho; o parsing é defensivo quanto a campos opcionais do Senado
  (partido/UF/resultado podem vir ausentes e ficam `null`).
- Backfill histórico longo (legislatura inteira) deve rodar em janelas
  `--inicio/--fim` fora do horário de pico; a Câmara limita a janela de
  `/votacoes` (por isso os blocos de 30 dias).
- Presença em sessão (comparecimento) continua sendo frente separada
  (`importCamaraActivity`); aqui só entra presença declarada no registro do voto.
- Assembleias estaduais e câmaras municipais ainda sem votações nominais.
