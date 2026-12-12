# Backfill histórico — votos nominais e ficha TSE pré-2024

Frente 2 do benchmark Politicômetro (`docs/BENCHMARK_POLITICOMETRO.md`):
o maior gap para voto consciente é histórico de votos nominais (eles desde
2001; nós janela 2026) e ficha TSE pré-2024 (eles 2008–2026). Esta rodada
deixou o caminho pronto e testado localmente: janelas/anos idempotentes,
dry-run que não grava, relatório de cobertura (registros, casados/
não-casados, por janela/ano) e retomada segura por arquivo de estado.
**Nenhuma importação foi rodada contra produção**; dado histórico continua
pendente pós-deploy, na ordem abaixo. Sem commit/push/deploy nesta rodada.

## O que foi implementado

| Peça | Arquivo |
|---|---|
| Plano/catálogo de fontes, CLI consistente, janelas, estado de retomada | `server/postgres/backfillPlan.ts` |
| Orquestrador (votos + TSE, plano/dry-run/execução, relatório agregado) | `server/postgres/backfillHistorico.ts` (`pnpm db:pg:backfill:historico`) |
| Votos: dry-run, relatório por janela/casa, casados/não-casados, arquivo anual da Câmara | `server/postgres/importFederalVotes.ts`, `nominalVotes.ts` (`parseCamaraBulkVoting`, `persistNominalVotingDetailed`) |
| TSE bens/doações: dry-run sem banco (ou `--casar-com-banco` só leitura), cobertura, layout legado 2008–2016 | `importTseAssets.ts`, `importTseDonations.ts`, `tseAssets.ts`, `tseDonations.ts` |
| TSE eleitos: streaming por range ZIP, dry-run, `--uf`, relatório por cargo | `importTseMunicipalElected2024.ts` (`importTseElected`) |
| TSE bio: dry-run/relatório, ano parametrizado | `backfillTse2024BiographicalFields.ts` (`backfillTseBio`) |
| Testes | `server/postgres/backfillHistorico.spec.ts` (12 testes) + suítes existentes |

Regras mantidas: nunca inventar dado; janela/ano inválido é erro (não
"0 registros"); truncamento (`--max`, `--max-rows`, paginação não
esgotada) é explícito e nunca marca passo como concluído; dry-run não
toca banco nem `sync_state`; vínculo voto↔político e TSE↔candidato só por
ID oficial (`source_house`+`external_id`, `SQ_CANDIDATO` da mesma eleição),
nunca por nome.

### CLI consistente

Todos os importadores aceitam: ano posicional ou `--ano=AAAA`,
`--dry-run`, `--report=<path>`, `--max-rows=N` (amostra; resultado sai
`truncated: true` e **não** pode ser gravado como snapshot), e o
orquestrador aceita ainda `--plano` (só imprime o plano, sem rede/banco),
`--state=<path>`, `--force`, `--continuar-em-erro`, `--casar-com-banco`.
Flag desconhecida é erro com uso, não ignorada em silêncio.
Exit codes do orquestrador: `0` ok, `1` erro, `2` parcial/truncado.

### Estado de retomada

`reports/backfill-historico-state.json` (padrão), escrita atômica
(tmp+rename). Passo só é pulado se estiver `ok` **sem** dry-run;
erro/parcial/truncado refaz na próxima rodada (a gravação é idempotente:
`ON CONFLICT` nos votos e nos upserts TSE, snapshot por ano em
bens/doações). Relatório agregado em
`reports/backfill-historico-<timestamp>.json` ou `--report`.

## Fontes conferidas (2026-12-12, ambiente local)

### TSE — ZIPs existem para 2008–2022; nome da prestação muda por ano

Tamanhos por HEAD no CDN oficial (`cdn.tse.jus.br`), só para estimativa —
o TSE republica arquivos (vários com data de geração 2021–2026):

| Ano | Tipo | consulta_cand | bem_candidato | prestação de contas (arquivo) |
|---|---|---|---|---|
| 2008 | municipal | 86.953.836 B | 39.556.999 B | `prestacao_contas_2008.zip` 154.761.414 B |
| 2010 | geral | 4.939.410 B | 5.051.219 B | `prestacao_contas_2010.zip` 110.243.477 B |
| 2012 | municipal | 116.046.656 B | 49.986.124 B | `prestacao_contas_final_2012.zip` 671.229.467 B |
| 2014 | geral | 4.530.527 B | 6.280.980 B | `prestacao_final_2014.zip` 202.146.097 B |
| 2016 | municipal | 140.136.131 B | 72.862.941 B | `prestacao_contas_final_2016.zip` 1.095.335.631 B |
| 2018 | geral | 4.722.704 B | 5.098.559 B | `prestacao_de_contas_eleitorais_candidatos_2018.zip` 304.985.206 B |
| 2020 | municipal | 85.384.126 B | 81.675.261 B | `prestacao_de_contas_eleitorais_candidatos_2020.zip` 1.380.436.509 B |
| 2022 | geral | 4.998.351 B | 5.546.657 B | `prestacao_de_contas_eleitorais_candidatos_2022.zip` 471.354.956 B |

Layouts internos conferidos lendo o diretório do ZIP (range, sem baixar o
arquivo) e o cabeçalho da partição AC de cada ano:

- **consulta_cand / bem_candidato**: arquivo nacional
  `*_BRASIL.csv` presente em todos os anos 2008–2022, colunas modernas
  (`SQ_CANDIDATO`, `DS_SIT_TOT_TURNO`, `VR_BEM_CANDIDATO`…). E-mail é
  `NM_EMAIL` até 2012 e `DS_EMAIL` de 2014 em diante (alias corrigido em
  `tseBio.ts`). Anos gerais (2014/2018/2020/2022) não trazem município de
  nascimento nem `ST_REELEICAO` — bio sai parcial honesta, sem inventar.
- **receitas 2018+**: `receitas_candidatos_<ano>_BRASIL.csv` (moderno).
- **receitas 2016**: `receitas_candidatos_prestacao_contas_final_2016_brasil.txt`.
- **receitas 2014/2012**: `receitas_candidatos_<ano>_brasil.txt`.
- **receitas 2010**: sem nacional; `candidato/<UF>/ReceitasCandidatos.txt`
  (28 partições incl. BR) — conjunto incompleto é erro.
- **receitas 2008**: `prestacao_contas_2008/receitas_candidatos_2008_brasil.csv`.
- Colunas legadas em português (`Sequencial Candidato`, `Valor receita`,
  `Nome do doador`…), valor inteiro em reais ou com 1 casa decimal
  (`741,6`, `,04`), datas `d/m/aaaa`, `dd/mm/aa`, `dd/mm/aaaaHH:mm:ss` —
  parser estendido e testado. Comitê/partido/doador originário nunca são
  somados às receitas de candidatos.

### Votos — Câmara arquivo anual; Senado API por janela

- Câmara: arquivos anuais públicos
  `dadosabertos.camara.leg.br/arquivos/votacoes/csv/votacoes-<ano>.csv` e
  `.../votacoesVotos/csv/votacoesVotos-<ano>.csv` (colunas `idVotacao`,
  `voto`, `deputado_id/nome/siglaPartido/siglaUf`), importados por
  `--ano-camara=AAAA` / `--anos-camara=AAAA-AAAA` sem uma requisição por
  votação. `aprovacao` vazia continua "resultado não declarado".
- Senado: API `legis.senado.leg.br/dadosabertos/votacao` em janelas de
  30 dias pelo orquestrador (profundidade histórica da API a validar em
  staging — ver Lacunas).
- **Lacuna deste ambiente**: o egress local bloqueia
  `dadosabertos.camara.leg.br` e `legis.senado.leg.br` (proxy 403), então
  o dry-run ao vivo de votos falhou com erro explícito
  (`reports/backfill-amostra-votos-*.json`, status `erro`, 0 gravados) e o
  parser foi validado por fixtures no formato oficial. A primeira
  validação ao vivo é o passo 1 pós-deploy, em staging.

## Evidência de amostra real (dry-run, sem gravar)

Relatórios em `reports/backfill-amostra-*.json`:

| Amostra | Resultado |
|---|---|
| Plano TSE 2022→2008 | 32 passos (4/ano), URLs e tamanhos medidos |
| Eleitos 2022, só AC | 542 linhas lidas, 37 eleitos (8 dep. federal, 24 estadual, 1 senador, 1 governador, 1 vice, 2 suplentes), 2,2 s |
| Eleitos 2008, só AC | 1.510 linhas, 176 eleitos (22 prefeitos, 154 vereadores) |
| Bens 2022, amostra 20 mil linhas | 4.037 candidatos distintos, `truncated: true`, 23,7 s |
| Doações 2014 (legado), 20 mil linhas | 4.563 candidatos, 1.185 IDs de recibo repetidos (itens), truncado, 6,8 s |
| Doações 2008 (legado), 20 mil linhas | 2.863 candidatos, truncado, 4,4 s |
| Doações 2010 (28 partições), 20 mil linhas | 1.188 candidatos, truncado, 36,9 s (streams por range são lentos no início) |
| Orquestrador TSE 2022 eleitos+bens (dry-run) | estado gravado, parcial/truncado explícitos, nada marcado concluído |
| Votos Senado/Câmara dry-run | **erro de rede do ambiente** (proxy 403), 0 gravados — gap explícito |

Tempo de amostra **não** extrapola linearmente (abertura de range ZIP e
diretório dominam amostras pequenas). Medir tempo real por ano/janela em
staging e registrar no relatório antes de estimar a fila inteira.
Volume: somando os ZIPs medidos, TSE 2008–2022 ≈ 4,9 GB de download se
tudo for baixado uma vez (prestação domina: 2016+2020 ≈ 2,5 GB); o
importador lê em fluxo por range e só grava agregados por candidato
eleito, então disco do banco cresce muito menos que o download. Anos
municipais têm ordens de magnitude mais eleitos (vereadores) que anos
gerais — por isso vão depois na ordem abaixo.

## Ordem sugerida pós-deploy (staging primeiro)

Pré-requisitos: migração aplicada, `DATABASE_URL` do ambiente alvo,
backup, fora de horário de pico. Rodar em staging, conferir relatórios e
`sync_state` (`tse:eleitos|assets|donations|bio:<ano>`,
`nominal_votes:last_run`), só então produção. **Não** editar
`docs/CHECKLIST_PUBLICACAO.md`/`COBERTURA_DADOS_VOTO_CONSCIENTE.md` nesta
frente — a ordem abaixo é a sugestão para quem mantém o checklist.

```bash
# 0) Plano completo (sem rede/banco) e conferência de volume
pnpm db:pg:backfill:historico -- --fonte=tse --anos=2022-2008 --plano
pnpm db:pg:backfill:historico -- --fonte=votos --anos-camara=2025-2001 --plano
pnpm db:pg:backfill:historico -- --fonte=votos --casa=senado --inicio=2001-01-01 --fim=2025-12-31 --plano

# 1) Validação ao vivo pequena (staging): 1 semana de cada casa + 1 ano
#    Câmara em dry-run, depois gravando a mesma janela
pnpm db:pg:import:votes -- --inicio=2019-03-01 --fim=2019-03-07 --dry-run --report=reports/votos-dry-2019.json
pnpm db:pg:import:votes -- --ano-camara=2019 --dry-run --max=50
pnpm db:pg:backfill:historico -- --fonte=votos --casa=senado --inicio=2019-03-01 --fim=2019-03-31

# 2) TSE anos gerais, do mais recente ao mais antigo (menor volume,
#    maior valor para voto consciente federal/estadual)
pnpm db:pg:backfill:historico -- --fonte=tse --anos=2022 --dry-run --casar-com-banco
pnpm db:pg:backfill:historico -- --fonte=tse --anos=2022
pnpm db:pg:backfill:historico -- --fonte=tse --anos=2018,2014,2010

# 3) Votos Câmara pelo arquivo anual, recente → antigo
pnpm db:pg:backfill:historico -- --fonte=votos --anos-camara=2025-2023
pnpm db:pg:backfill:historico -- --fonte=votos --anos-camara=2022-2015
pnpm db:pg:backfill:historico -- --fonte=votos --anos-camara=2014-2001

# 4) Votos Senado em janelas de 30 dias, recente → antigo
#    (validar até onde a API responde; janela vazia ≠ erro, conferir relatório)
pnpm db:pg:backfill:historico -- --fonte=votos --casa=senado --inicio=2023-01-01 --fim=2025-12-31
pnpm db:pg:backfill:historico -- --fonte=votos --casa=senado --inicio=2015-01-01 --fim=2022-12-31
pnpm db:pg:backfill:historico -- --fonte=votos --casa=senado --inicio=2001-01-01 --fim=2014-12-31

# 5) TSE anos municipais (maior volume: prefeitos/vereadores)
pnpm db:pg:backfill:historico -- --fonte=tse --anos=2020,2016,2012,2008

# Retomada após interrupção: repetir o mesmo comando (passos ok são
# pulados). Refazer um passo: --force. Seguir apesar de erro: --continuar-em-erro.
```

Comandos avulsos equivalentes continuam existindo, ex.:
`pnpm db:pg:import:tse:assets:2022 -- --dry-run`,
`npx tsx server/postgres/importTseDonations.ts --ano=2014 --dry-run --max-rows=20000`,
`npx tsx server/postgres/importTseMunicipalElected2024.ts --ano=2008 --uf=AC --dry-run`,
`pnpm db:pg:import:votes -- --ano-camara=2019 --dry-run`.

## Lacunas e decisões pendentes

1. **Vínculo federal↔TSE continua ausente** (decisão de Jefferson, ver
   `docs/FICHA_TSE_E_IA.md`): o backfill cria registros TSE por eleição e
   bens/doações casam com eles, mas deputado/senador da base Câmara/Senado
   segue sem patrimônio/doações na ficha até existir vínculo verificado
   (CPF com hash ou ID oficial cruzado). Idem identidade da mesma pessoa
   entre eleições: cada ano é um registro, sem linha do tempo.
2. **Votos históricos casam só com quem está na base**: parlamentar de
   legislatura antiga sem registro atual entra com nome/partido/UF da
   fonte e `votesUnmatchedPolitician` no relatório, sem link de perfil.
   Ampliar a base de parlamentares históricos é frente de cargos.
3. **Profundidade real das APIs/arquivos de votos a validar em staging**:
   Câmara arquivo anual desde 2001 é a declaração do benchmark; Senado
   via API idem. Janela/ano que a fonte não tiver deve sair vazio no
   relatório — conferir antes de declarar cobertura.
4. **Só eleitos** no consulta_cand (como hoje; suplentes de senador
   aparecem como cargo próprio). Não eleitos, votos recebidos e despesas
   de campanha seguem fora — decisão de Jefferson sobre histórico
   eleitoral completo.
5. **Bio** ainda baixa o ZIP inteiro do consulta_cand (teto 350 MB;
   maior ano 2016 = 140 MB) em vez de streaming por range como eleitos.
6. **Foto oficial** só é buscada em eleição ≥2024 (ou `--fotos=true`);
   histórico fica com avatar até existir fonte de foto por ano.
7. Presença no Senado segue indisponível (o Senado não publica lista;
   não calculamos a partir de votos) — mesma regra do Politicômetro.
