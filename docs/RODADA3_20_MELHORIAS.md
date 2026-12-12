# Rodada 3 das 20 melhorias — itens 11 a 15

Frente isolada: só arquivos novos em `server/rodada3/**`,
`client/components/rodada3/**` e este documento. Nenhum arquivo compartilhado
foi editado; a ligação em `server/index.ts` / páginas é do coordenador
(passo a passo no fim). Sem commit/push/deploy, sem banco de produção, sem
dado inventado: **nenhum valor real foi semeado** — os módulos são
modelo + parser + validação + rota + componente, prontos para o importador
oficial alimentar. Fixtures de teste são sintéticas e rotuladas como tal.

Regra comum (`server/rodada3/fonte.ts`): registro sem fonte oficial
(nome + URL https em `.gov.br`/`.jus.br`/`.leg.br` + data de coleta) é
rejeitado na validação e contado como descartado, nunca exibido. Notícia é
camada separada e não entra nestes módulos. Ausência vira lacuna explícita
(`status: indisponivel | sem-dado | nao-calculado` + motivo), nunca zero.

## Item 11 — Judiciário STF/STJ

**Entregue** (`server/rodada3/judiciario.ts`, `client/components/rodada3/Judiciario.tsx`)

- Modelo `Ministro` (tribunal, cargo presidente/vice/decano/ministro, posse
  só se a fonte informar), `DecisaoRelevante` e `CustoEstruturaTribunal`.
- Decisão só é "relevante" com critério registrado (repercussão geral,
  controle concentrado, súmula/repetitivo, julgamento de autoridade, ou
  "outro" com detalhe obrigatório) — curadoria silenciosa é recusada.
- Custo é da **estrutura do tribunal** num período, em bloco separado na API
  e na UI. O tipo não tem campo de pessoa e a validação rejeita registro com
  `ministro`/`pessoa`/`nome`. `custoPorMinistro()` devolve lacuna
  `nao-calculado` com o motivo (dividir custo do órgão por ministro
  atribuiria à pessoa um valor que não é remuneração nem gasto pessoal).
- Parser `parseComposicaoStfHtml(html, fonte)` para a página oficial
  "Composição Atual" do STF
  (https://portal.stf.jus.br/textos/verTexto.asp?servico=bibliotecaConsultaProdutoBibliotecaPastaMinistro&pagina=ComposicaoAtual,
  conferida via busca em 2026-12-12) e `parseDecisoesJson` genérico.
- `classificarFalhaColeta()` transforma 403 / página só-JS / erro de rede em
  lacuna nomeada ("lacuna de coleta, não ausência de dado").

**Evidência**: `judiciario.spec.ts` (8 testes) — parser com fixture no formato
observado da página, rejeição de decisão sem critério/data, recusa de custo
amarrado a pessoa, descarte contado de registro sem fonte oficial.

**Lacuna**: nenhum nome de ministro semeado (composição muda; nome fixo no
código viraria dado vencido — a busca de 2026-12-12 já mostrava composição
com vaga/indicado em tramitação). O portal do STF já respondeu 403/JS a
coletor automatizado em rodadas anteriores; a coleta em si (e a do STJ,
portal stj.jus.br) é do importador do coordenador. Custo de estrutura depende
de fonte oficial de despesa do tribunal (transparência do STF/STJ) ainda não
importada.

**Pós-deploy**: rodar o coletor em staging, conferir se o STF responde ou
segue 403/JS; se bloquear, exibir a lacuna e avaliar fonte oficial alternativa
(ex.: dados abertos do CNJ) sem trocar por notícia.

## Item 12 — Auditorias TCU/CGU

**Entregue** (`server/rodada3/auditorias.ts`, `client/components/rodada3/Auditorias.tsx`)

- Modelo com órgão auditor (TCU/CGU), número do processo/relatório, órgão
  auditado, status (em andamento / relatório publicado / recomendações em
  monitoramento / encerrada / julgada), documento primário, contraditório
  obrigatório (apresentado / aguardando / não localizado).
- Guardas: gestor só com documento primário **e** `vinculoNoDocumento=true`
  (nomeado no documento no cargo/período); status `julgada` exige documento;
  resumo com linguagem de condenação ("desviou", "culpado", "fraudou"…) é
  rejeitado sem julgamento; contraditório "apresentado" exige resumo ou URL.
- `rotuloPublicoAuditoria()` gera texto neutro com status + contraditório +
  "achado não é condenação". Parser `parseAuditoriasJson` conta rejeitadas.
- Leitura do existente (sem editar): `server/postgres/importCguData.ts` trata
  de sanções CEIS/CNEP de doadores, **não** de relatórios de auditoria — este
  módulo não reusa aquele fluxo nem o `severity_score` dele. Auditorias CGU:
  sistema e-Aud/e-CGU (eaud.cgu.gov.br, catálogo gov.br conferido em
  2026-12-12); TCU: acórdãos em tcu.gov.br.

**Evidência**: `auditorias.spec.ts` (8 testes) cobrindo cada guarda acima.

**Lacuna**: nenhum relatório real importado; o formato JSON do e-Aud/TCU
precisa ser confirmado contra a API real em staging (o parser aceita o mínimo
documentado e rejeita o resto, sem preencher campo inventado). Quem confere
`vinculoNoDocumento` é o importador/revisor — o código só recusa vínculo sem
essa conferência declarada.

**Pós-deploy**: importar um lote pequeno real (1 órgão), revisar manualmente
gestor/contraditório contra o documento antes de abrir para a base toda.

## Item 13 — Obras paradas

**Entregue** (`server/rodada3/obrasParadas.ts`, `client/components/rodada3/ObrasParadas.tsx`)

- Modelo com situação do cadastro (paralisada/inacabada), órgão
  contratante/repassador, executor, município/UF, **data-base obrigatória**,
  data/motivo de paralisação, previsto/pago/% executado.
- `tempoParada()` só com data da fonte + referência explícita (a data-base);
  sem data, lacuna — nunca "até hoje" implícito nem estimativa.
- `quantoFalta()`: valor publicado pela fonte (com fonte própria) >
  diferença previsto−pago rotulada como diferença contábil na data-base
  ("não é o custo para concluir") > lacuna. Nunca projeção.
- Parser CSV `;` de exportação oficial (números BR, datas dd/mm/aaaa; linha
  inválida ou situação desconhecida é rejeitada e contada).
- Agregados agrupados **por data-base**: somas de bases diferentes nunca se
  misturam. Fontes mapeadas: Painel de Obras Paralisadas do TCU
  (paineis.tcu.gov.br/obrasparalisadas, citado em documento oficial do TCU
  conferido em 2026-12-12), Obrasgov.br, ministérios setoriais (FNDE, Saúde)
  — bases com critérios diferentes, por isso fonte+data-base em cada registro.

**Evidência**: `obrasParadas.spec.ts` (5 testes) — guardas de data-base,
tempo parada, as três saídas de "quanto falta", parser e não-mistura de bases.

**Lacuna**: nenhuma obra real importada; o painel do TCU é aplicação JS —
confirmar em staging se há exportação CSV/API ou se a coleta é via
Obrasgov.br/ministérios. Percentual executado e motivo só existem se a fonte
publicar.

**Pós-deploy**: importar uma UF, conferir 5 obras contra a fonte na mão
(previsto/pago/data-base) antes de escalar.

## Item 14 — Saúde/educação/segurança por cidade

**Entregue** (`server/rodada3/indicadoresCidade.ts`, `client/components/rodada3/IndicadoresCidade.tsx`)

- Catálogo de definições (sem valores): mortalidade infantil e cobertura ESF
  (DataSUS), IDEB anos iniciais/finais rede municipal (INEP), homicídios por
  100 mil (MJ). Cada indicador carrega ano, unidade, definição, órgão e fonte;
  código IBGE de 7 dígitos obrigatório p/ casar com o radar local.
- Indicador do catálogo com unidade/área/órgão divergente é rejeitado;
  indicador fora do catálogo só entra com unidade+definição próprias.
- `compararIndicadores()`: só mesmo indicador + mesmo ano + mesma unidade +
  mesma definição; senão recusa **com motivos** (a UI mostra os motivos em vez
  de comparar). Percentual sobre base zero vira `null`, não número inventado.
- `rankingIndicador()` recusa conjunto misto. Parser CSV `;` usa
  unidade/definição do catálogo.

**Evidência**: `indicadoresCidade.spec.ts` (6 testes) — comparabilidade
(mesmo ano ok; anos/indicadores diferentes recusados), ranking, parser.

**Lacuna**: nenhum valor municipal importado. DataSUS (TabNet/arquivos),
INEP (planilhas do IDEB, bienal) e MJ/SINESP têm formatos e periodicidades
próprios; o importador de cada um é trabalho do coordenador/pós-deploy.
Homicídios municipais podem ter subnotificação e anos defasados — a definição
e o ano acompanham o número justamente por isso.

**Pós-deploy**: começar pelo IDEB (arquivo único do INEP) numa cidade piloto
do radar, conferir contra a planilha oficial, depois DataSUS e MJ.

## Item 15 — Alertas personalizados

**Entregue** (`server/rodada3/alertas.ts`, `client/components/rodada3/Alertas.tsx`)

- Assinatura seguir político ou cidade (cidade pelo código IBGE), só com
  **opt-in explícito**; canal externo (e-mail/push/SMS/WhatsApp) é recusado
  em código e no schema (`canal = 'interno'`, `envio_externo = 'nenhum'`).
  **Nenhum envio externo existe neste módulo.**
- Outbox local: `enfileirarEvento()` gera notificação interna p/ assinaturas
  ativas do alvo, com chave de deduplicação determinística
  (usuário+alvo+evento) — reprocessar o mesmo evento não duplica.
- Opt-out cancela, é idempotente e não reativa sem novo opt-in; pausar/
  reativar separados. Assinatura cancelada/pausada não gera notificação.
- Rotas de gestão `createAlertasRouter` (POST/GET/DELETE assinaturas,
  pausar/reativar, GET notificações, marcar lida) com resolver de usuário
  injetado — sem usuário, 401; notificação alheia não é marcável (404).
- `AlertasStore` (interface) + implementação em memória p/ dev/teste; tabelas
  em `server/rodada3/schema.sql`. UI exige marcar o consentimento antes de
  habilitar "Seguir" e diz que nenhum e-mail/SMS/push é enviado.

**Evidência**: `alertas.spec.ts` (4 testes, incluindo fluxo HTTP completo
401 → assinar → notificar → ler → cancelar) + teste de UI do opt-in.

**Lacuna**: persistência real (trocar store em memória pela tabela), ligação
com a autenticação existente (resolver) e produtores de evento (quem chama
`enfileirarEvento` quando um fato novo com fonte oficial entra). Canal
externo futuro exige opt-in próprio por canal e decisão do Jefferson.

**Pós-deploy**: ligar store no banco, resolver na sessão atual e um produtor
de evento piloto (ex.: nova obra paralisada na cidade seguida), conferindo
deduplicação em reprocessamento.

## Integração (coordenador)

1. **Servidor** — em `server/index.ts`:
   ```ts
   import { createRodada3Router } from "./rodada3";
   app.use("/api/rodada3", createRodada3Router({
     carregarJudiciario, carregarAuditorias, carregarObras, carregarIndicadores,
     alertas: { store, resolverUsuario },
   }));
   ```
   Sem carregadores, as rotas de leitura respondem lacuna explícita (nunca
   dado inventado). Rotas: `GET /judiciario`, `GET /auditorias?orgao=`,
   `GET /obras-paradas?uf=&municipio=`, `GET /indicadores-cidade?ibge=&ano=`,
   `/alertas/*`.
2. **Banco** — aplicar `server/rodada3/schema.sql` via migração própria
   (não foi executado; sem banco de produção nesta frente).
3. **Cliente** — importar de `client/components/rodada3` (`Judiciario`,
   `Auditorias`, `ObrasParadas`, `IndicadoresCidade`, `Alertas`); são
   componentes de apresentação: a página busca a rota e passa `dados`
   (mesmo padrão de `CombustivelCidade`/`TransporteCidade`). Sugestão de
   encaixe: Judiciário/Auditorias em página própria ou seção institucional;
   Obras e Indicadores no radar local da cidade; Alertas na área do usuário
   + botão seguir no perfil do político/página da cidade.
4. **Importadores** — um por fonte oficial, gravando só registro que passe
   nas validações exportadas (`validarMinistro`, `validarAuditoria`,
   `validarObra`, `validarIndicador`); falha de coleta vira lacuna via
   `classificarFalhaColeta`.

## Testes desta frente

`npx vitest --run server/rodada3 client/components/rodada3` →
6 arquivos, 37 testes, todos passando (2026-12-12). Typecheck do repo
rodado e filtrado por `rodada3`: sem erros nos arquivos desta frente após
correção em `fonte.ts` (erros de outras frentes em paralelo não são desta
rodada). Nenhum outro teste do repo foi rodado, conforme o escopo.
