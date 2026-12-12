# Ficha TSE completa + IA (Verificador/Economia)

Auditoria e rodada local de 2026-12-12 (Frente 5). Sem commit/push/deploy, sem
banco de produção, sem segredo real. Evidência de produção só por GET na API
pública. Regra de ouro mantida: nunca inventar dado; IA indisponível é fallback
determinístico rotulado, sem fingir análise de IA.

## Evidência ao vivo (GET, 2026-12-12)

- `GET /api/economia`: séries completas (7 séries, nenhuma stale), relatório do
  dia `mode: "rules"`, `model: null`, `providerStatus: "IA não configurada"`,
  3 propostas por regras. Ou seja: a IA de economia **não está configurada em
  produção** e a página já rotulava isso — mas sem dizer o que falta configurar.
- `GET /api/economia/noticias`: itens vieram do fallback Google Notícias RSS,
  com `domain: "Google Notícias"` (não a fonte real) e data que a UI não mostrava.
- `GET /api/politicos/dep-204379-acacio-favacho` (deputado federal): ficha com
  `patrimonioDeclarado` e `doacoesRecebidas` **unavailable/0 itens**,
  `dataNascimento: null`, naturalidade "Nao informada". O dado TSE da
  candidatura dele existe na fonte, mas o registro é da Câmara
  (`source=camara_api`) e nenhum importador TSE casa com ele — só casa
  `source=tse_consulta_cand_<ano>` pelo `SQ_CANDIDATO` da mesma eleição.
- `GET /api/politicos/:slug/initial` e `.../sections`: **404**. Os handlers
  `getPoliticianInitial`/`getPoliticianSections` existem em
  `server/routes/politicians.ts` e o cliente chama os dois
  (`client/lib/politicians-client.ts`), mas as rotas não estão registradas em
  `server/index.ts` (fora da área desta frente — ver Pendências).

## Matriz de lacunas da ficha TSE

| Área | O que a fonte TSE traz | O que o importador fazia | O que chegava à ficha | Nesta rodada |
|---|---|---|---|---|
| Bens | Item a item: tipo, descrição declarada, valor, por eleição | Somava tudo e guardava só o total; transação aberta durante o download; ano sem validação; sem cobertura/`sync_state`; candidato que zerava mantinha total velho | Um total por ano, sem contexto | `tseAssets.ts` agrega total+itens+tipos+maiores bens; importador em fluxo (range ZIP), trava, `sync_state tse:assets:<ano>`, relatório, apaga snapshot anterior de quem não tem bem; detalhe em `politician_field_values` (`patrimonio_bens_detalhe`), sem migração |
| Doações/receitas | Receitas itemizadas com doador, natureza, data, fonte | Resumo sólido (centavos, top-10, sem CPF/CNPJ do doador exposto), mas descartava natureza e datas | Só a coleta mais recente (`LIMIT 1` no adaptador): importar 2022+2024 mostrava um ano só | Agregador captura `DS_NATUREZA_RECEITA` e período `DT_RECEITA` quando as colunas existem; rota da ficha monta seção com **todos os anos importados** (`tseFichaSections.ts`) |
| Biografia | Nascimento (município+UF+data), ocupação, instrução, estado civil, gênero, e-mail de campanha | Backfill só 2024; gravava só a UF chamando de "naturalidade"; sobrescrevia `historicoDeTrabalho`; "NÃO DIVULGÁVEL" com encoding quebrado nunca casava | Naturalidade errada/incompleta, sem instrução | `tseBio.ts` mapeia município+UF, data ISO validada, instrução/estado civil/gênero; backfill aceita ano, merge conservador (não apaga seção rica nem escalar existente), `sync_state tse:bio:<ano>` |
| Histórico eleitoral | Situação final exata (`ELEITO POR QP`, 2º turno…), nº de candidatura, reeleição, coligação/federação, unidade eleitoral | Importador de eleitos descartava tudo além de nome/cargo/partido/UF; não eleitos e suplentes fora; zero linhas virava "sucesso" | "eleito" genérico; desempenho eleitoral sintetizado | Importador captura fragmento TSE (resultado exato, reeleição, coligação, unidade eleitoral) em `detail_json` com merge; falha alto se ZIP vier sem eleitos; foto oficial não volta a avatar em reimportação |
| Votos recebidos | Resultados por candidato/município (arquivo de votação, não o consulta_cand) | Nenhum importador | Nada | **Não implementado** — precisa importador de resultados + decisão de granularidade (ver Pendências) |
| Candidaturas anteriores / derrotas | Consulta_cand de cada ano, inclusive não eleitos | Só eleitos do ano importado; cada eleição é um registro solto, sem identidade da pessoa entre anos | Sem linha do tempo eleitoral | **Não implementado** — depende de vínculo de identidade entre eleições (nunca por nome) |
| Federal (Câmara/Senado) × TSE | Mesma pessoa, dois cadastros | Bens/doações/bio só casam registro TSE | Deputado/senador sem patrimônio/doações na ficha (evidência acima) | **Não implementado** — exige vínculo verificado pessoa↔candidatura (ex.: CPF com hash já existente, ou ID oficial cruzado), decisão de Jefferson |
| Gastos de campanha | Despesas na prestação de contas | Só receitas | Nada | **Não implementado** — mesmo padrão do importador de receitas, arquivo de despesas |
| Doador originário | Arquivo próprio de doador originário | Deliberadamente fora (não somar com receitas) | Nada | Mantido fora para não duplicar; exibir exige seção própria rotulada |
| Filiação histórica | Filiação partidária TSE | Partido atual do cadastro | Partido atual | **Não implementado** nesta frente |
| CPF/título do candidato | Vêm no consulta_cand | Backfill agressivo lia CPF para memória (sem uso) | Não exposto (correto) | Leitura removida; ficha segue sem CPF/título |

Notas de honestidade nas seções novas: ano sem importação não aparece e o
resumo diz que ausência não é zero; descrição de bem é "descrição declarada ao
TSE" (texto do candidato, pode conter endereço/placa digitados por ele — por
isso só os 10 maiores itens); eleito não significa em exercício.

## IA — Verificador

Não há IA no Verificador e nunca houve endpoint de verificação de afirmação.
Problemas corrigidos em `client/pages/Verificador.tsx`:

- Erro de rede nas APIs virava "Não encontrado" — agora é **Consulta
  indisponível**, distinto de não localizado (status existia e nunca era usado).
- "Encontrado e confirmado" exagerava: achar registro não confirma afirmação.
  Rótulo virou **Registro localizado na fonte**, com selo "Busca determinística
  em fontes oficiais · sem IA".
- Homônimo: primeiro resultado era "confirmado"; agora é **parcial**, lista os
  registros compatíveis e avisa que homônimo não é a mesma pessoa. (O parâmetro
  `limit=3` era ignorado pela API; virou `pageSize=12`.)
- Indicador por substring ("o IPCA zerou?") retornava confirmado com o valor
  atual; agora consulta com afirmação é **parcial** com aviso explícito, e o
  casamento é por palavra inteira.
- Texto dizia que afirmação aberta "requer API de IA configurada" — enganoso:
  configurar chave, sozinho, não ativa nada porque o serviço não existe. Texto
  corrigido. Rodapé não promete mais "tempo real" para político/indicador
  (base integrada, coleta pode ser anterior).

## IA — Economia

Estado honesto já existia (`mode: rules|generative`, badge, aviso); lacunas:

- `providerStatus` não distinguia **não configurada** de **indisponível** nem
  dizia o que configurar. Agora o servidor nomeia as variáveis
  (`OPENROUTER_API_KEY` ou `GOOGLE_GEMINI_API_KEY`, opcionais `OPENROUTER_MODEL`
  / `ECONOMY_AI_MODEL`) — só nomes, nunca valor — e a UI mostra cada estado.
  `aiConfiguration()` exporta esse estado sem segredo (testado).
- OpenRouter configurado e falhando bloqueava o Gemini. Agora há cadeia de
  fallback entre provedores e o motivo fica no status da edição.
- Resumo da edição é sempre por regras, mesmo com propostas generativas; a UI
  agora diz isso.
- Notícias: cache de 15 min no servidor, fonte real do RSS (não "Google
  Notícias"), data de publicação exibida, estados carregando/erro/vazio
  distintos, falha vira lista vazia honesta.
- `.env.example` **não lista `GOOGLE_GEMINI_API_KEY`** (só OpenRouter), embora
  código, README e compose a usem — arquivo fora da área desta frente, corrigir
  junto do registro de rotas.
- Edição do dia em modo regras não tenta IA de novo até `--force-ai` ou o dia
  seguinte; a UI já orienta o comando no caso de credencial recusada.

O que falta configurar no servidor (sem expor segredo): uma das chaves acima
nas variáveis de ambiente do serviço web **e** do worker, modelo opcional, e
regenerar a edição (`pnpm economy:refresh --force-ai`). Sem isso, a página
segue em regras rotuladas — comportamento correto, não erro.

## Arquivos desta frente

- Novos: `server/postgres/tseAssets.ts`, `server/postgres/tseBio.ts`,
  `server/postgres/tseFichaSections.ts`, `server/postgres/tseFicha.spec.ts`,
  `client/pages/Verificador.spec.tsx`, este documento.
- Editados: `server/postgres/importTseAssets.ts` (reescrito),
  `server/postgres/importTseMunicipalElected2024.ts`,
  `server/postgres/backfillTse2024BiographicalFields.ts` (ano parametrizado),
  `server/postgres/tseDonations.ts` (natureza/período opcionais),
  `server/postgres/backfillAllPoliticianFields.ts` (sem leitura de CPF,
  `nationality`→`birthCity`), `server/routes/politicians.ts` (enriquecimento
  TSE multi-ano na ficha), `client/pages/Verificador.tsx`,
  `client/pages/Economia.tsx`, `server/economy/report.ts`,
  `server/economy/news.ts`, `server/economy/economy.spec.ts`.
- Não tocados (outras frentes): `client/pages/PoliticoProfile.tsx`,
  `server/scoring/*`, `server/index.ts`, adaptador de leitura, schema.

## Pendências pós-deploy (importações e registros)

1. Registrar em `server/index.ts`: `GET /api/politicos/:slug/initial` →
   `getPoliticianInitial` e `GET /api/politicos/:slug/sections` →
   `getPoliticianSections` (antes de `/:slug` não é necessário; são dois
   segmentos). Hoje o cliente chama e recebe 404.
2. Adicionar `GOOGLE_GEMINI_API_KEY=` ao `.env.example`.
3. Rodar, nesta ordem, por ano desejado (2022, 2024; 2026 quando houver dado):
   eleitos/geral → bens → doações → backfill bio do ano. Ex.:
   `db:pg:import:tse:geral-2022`, `db:pg:import:tse:assets:2022`,
   `db:pg:import:tse:donations:2022`,
   `tsx server/postgres/backfillTse2024BiographicalFields.ts 2022`.
   Conferir `sync_state` (`tse:eleitos|assets|donations|bio:<ano>`) e os
   relatórios `reports/tse-assets-<ano>.json` / `tse-donations-<ano>.json`.
4. Nenhum importador TSE está no auto-sync — decisão: manter manual por eleição
   (recomendado) ou agendar retificações de prestação de contas.
5. Campos novos em `detail_json` (`grauInstrucao`, `estadoCivil`, `genero`,
   `unidadeEleitoral`) já chegam na API do detalhe; renderizar na ficha é da
   frente do `PoliticoProfile`.

## Decisões para Jefferson

1. **Vínculo federal↔TSE**: sem ele, deputado/senador segue sem
   patrimônio/doações. Autoriza vincular por CPF com hash (já há
   `migrateCpfHashes`) ou prefere só ID oficial cruzado quando existir?
2. **Descrição de bens**: mostrar os 10 maiores itens com a descrição declarada
   (pode conter endereço/placa digitados pelo candidato) ou só tipo+valor?
3. **Histórico eleitoral completo**: importar também não eleitos/suplentes e
   votos recebidos (mais base, ficha vira linha do tempo) ou manter só eleitos?
4. **IA de economia**: configurar OpenRouter ou Gemini em produção, ou manter
   regras rotuladas como estado permanente?
5. **Verificador de afirmações**: construir serviço de IA com fontes cruzadas
   (projeto próprio, com revisão) ou manter busca determinística rotulada?
