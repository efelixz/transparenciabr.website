# Cobertura de dados para voto consciente

Atualizado em 2026-12-12, após as rodadas de votações nominais, camada local
(ANP/transporte SP), score v2, ficha TSE/IA, EC 143/2026, auditoria dos
10 + 50 políticos, escândalos e benchmark Politicômetro.

Objetivo do produto: a pessoa entender quem é o político, o que ele fez, com
que dinheiro, em que lugar e com qual fonte, para votar com consciência.

Princípios de toda linha abaixo: não inventar dado; separar fonte oficial,
notícia, monitoramento, investigação e condenação; preservar presunção de
inocência; mostrar fonte, data do fato, período, data de coleta e limitação.
Zero só aparece quando a coleta respondeu e o resultado é zero de verdade;
carregando, erro e não coletado têm estados próprios.

## Como ler este documento (não inflar cobertura)

Três estados distintos, nunca misturados:

1. **Em produção, verificado** — evidência por GET na API pública em
   12/12/2026 ou relatório de coleta datado. É o que o cidadão vê hoje.
2. **Código local pronto** — implementado e testado localmente, mas **sem
   commit/push/deploy e sem importação em produção**. Não é cobertura até
   publicar e importar; a ordem está em
   [`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md).
3. **Lacuna** — sem código, sem fonte integrada ou aguardando decisão de
   Jefferson (seção única de decisões no checklist).

Frentes paralelas em andamento (cargos ausentes, backfill histórico, dossiês
Banco Master/INSS) ainda não entregaram comandos finais; onde elas entram,
o checklist marca o ponto exato de encaixe em vez de presumir comando.

## Resumo honesto do estado real

- **Produção é só Congresso**: 513 deputados + **80** dos 81 senadores
  (falta 1 cadeira do PI). Presidente, vice, ministros sem mandato,
  governadores, prefeitos e ex-presidentes **não existem na base** — Lula,
  Bolsonaro, Haddad e Tarcísio retornam `total: 0`, e buscar "Lula" resolve
  para Lula da Fonte (outra pessoa) com confiança 0,9. Dos próximos 50
  auditados, 46 existem e 4 ministros com mandato estão ausentes.
  Detalhe: [`AUDITORIA_10_POLITICOS.md`](AUDITORIA_10_POLITICOS.md).
- **Perfil é esqueleto**: os 10 auditados preenchem 33% (deputados) a 43%
  (senadores) de 21 campos; bens, doações, presença, gastos, remuneração e
  notícias vazios em todos; `/votos` retorna HTTP 500 em produção; score 0
  com cobertura de 12,29%; nem presidente da Câmara/Senado aparece como
  cargo de direção. Correções de exibição já estão no código local.
- **Votações nominais**: código local completo (importador Câmara+Senado com
  janela, paginação, retry, idempotência, cobertura em `sync_state`, UI
  "como votou"), mas **nenhum voto novo em produção**. Histórico longo
  (legislatura) é backfill pós-deploy em janelas — maior gap contra o
  Politicômetro (votos desde 2001). Ver
  [`VOTACOES_NOMINAIS.md`](VOTACOES_NOMINAIS.md) e
  [`BENCHMARK_POLITICOMETRO.md`](BENCHMARK_POLITICOMETRO.md).
- **EC 143/2026 + PL 6155/2026**: fatos e placares verificados em fontes
  oficiais (promulgação em 11/12/2026; Senado 68x7/66x8; Câmara
  356x116/362x121; PL 361x122 e 47x25, conclusão na madrugada de 11/12 para
  sanção), fichas "Como isso te afeta?" e flag de importação
  `--ajuste-fiscal-2026` prontos localmente. Lacunas: texto no Planalto/DOU
  não localizado em 12/12, placar final do PL na Câmara não informado,
  lista nominal da Câmara ainda pendente nos Dados Abertos. Ver
  [`EC143_2026_AJUSTE_FISCAL.md`](EC143_2026_AJUSTE_FISCAL.md).
- **ANP**: importador semanal completo no código local, validado em memória
  com arquivo real (45.495 linhas → 4.683 agregados município/produto/
  semana, casamento com IBGE), rota e componente no radar. **Nada importado
  em produção**; decomposição do preço (produto/impostos/margem) segue
  lacuna honesta — o CSV de revenda só traz preço final. Ver
  [`ANP_COMBUSTIVEL.md`](ANP_COMBUSTIVEL.md).
- **Transporte SP**: só o piloto São Paulo/SP, só com fonte primária
  (tarifa R$ 5,30 desde 06/01/2026; 2,11 bilhões de passageiros em 2025;
  subsídio ≈ R$ 7,12 bi, ≈ R$ 3,37/passageiro com fórmula e aviso de
  aproximação). Outras cidades mostram lacuna, nunca estimativa. Ver
  [`TRANSPORTE_SP.md`](TRANSPORTE_SP.md) e
  [`CAMADA_LOCAL.md`](CAMADA_LOCAL.md).
- **Score v2.0.0**: código local separa completude da coleta e confirmação
  (não somados), tira integridade da nota (lista factual com fonte) e
  mantém `score_final` só como composto legado de compatibilidade. Em
  produção continua o v1 (score 0 nos auditados). Falta recálculo em lote
  pós-deploy. Ver
  [`SCORE_METODOLOGIA_E_CORRECAO.md`](SCORE_METODOLOGIA_E_CORRECAO.md).
- **Ficha TSE**: código local captura bens com itens/tipos, doações e bens
  multi-ano, bio/histórico eleitoral na origem e separa doações por tipo de
  doador (PF/PJ). Mas deputado/senador **não casa com o registro TSE**, então
  patrimônio/doações dos federais seguem vazios até existir vínculo
  verificado (decisão pendente). Anos anteriores a 2024 não importados.
  Ver [`FICHA_TSE_E_IA.md`](FICHA_TSE_E_IA.md).
- **Escândalos**: produção tem **0 dossiês confirmados e 99 em
  monitoramento**, todos com fonte estruturada "Google Notícias", nenhum
  documento oficial vinculado e nenhuma pessoa vinculada com documento.
  Banco Master tem 17 itens e INSS 2 no monitoramento; mensalão, Lava
  Jato/Petrolão, orçamento secreto, rachadinhas, joias, 8 de janeiro e
  Americanas têm zero. É fila de descoberta, não cobertura de casos. Ver
  [`COBERTURA_ESCANDALOS.md`](COBERTURA_ESCANDALOS.md).
- **Contratos PNCP**: 32.067 registros no site em janela curta (2.012 na
  coleta de 2026-11-19); histórico longo depende de importar janelas de até
  31 dias acumulando. Contrato não é irregularidade e não se associa a
  político sem vínculo verificado.
- **Economia**: séries oficiais completas em produção; análise de IA **não
  configurada** (modo `rules` rotulado, comportamento correto). Verificador
  é busca determinística em fontes oficiais, sem IA — e agora rotulada como
  tal, sem prometer confirmação de afirmação.

## Matriz por módulo

| Módulo | Em produção (verificado 12/12/2026) | Código local pronto, pendente de deploy/importação | Lacuna principal |
|---|---|---|---|
| Políticos e cargos | 513 deputados + 80/81 senadores; 71.753 registros no total com TSE (relatório 2026-11-19); ALMG 77 e ALEAM 24; Executivo/governadores/ex-presidentes ausentes; busca sensível a acento | Correções de exibição do perfil; seed de 68 figuras notáveis (`importNotablePublicFigures`) existe mas não está em produção; frente de cargos ausentes em andamento | Importar Executivo, governadores, ex-presidentes e a cadeira faltante do Senado; corrigir resolver ("Lula" ≠ Lula da Fonte) e busca com acento; demais assembleias e eleitos municipais |
| Localidades (UF/município) | UF no cadastro; radar estadual parcial; município só com dado importado | Piloto São Paulo/SP reutilizável, população IBGE oficial, custo por habitante só com população do mesmo ano | Base municipal de eleitos ligada por código IBGE; vínculo político–município; cidades além do piloto |
| Atividade legislativa e agendas | ~1.500 matérias recentes; agenda presente na página de votações | Busca com sinônimos (ex.: "financiamento empresarial" → PEC 26/2026/EC 143); fichas EC 143/PL 6155 | Anos anteriores, matérias estaduais, discursos/comissões completos, alertas de agenda |
| Votações nominais | 1.377 votos no relatório de 2026-11-19; site mostrava 0/Invalid Date; `/votos` do perfil em HTTP 500 | Importador diário Câmara+Senado (janela de 7 dias no auto-sync), backfill por `--days`/`--inicio`/`--fim`, flag `--ajuste-fiscal-2026`, UI de detalhe e perfil com cobertura | Rodar migração + importação recentes e EC 143/PL 6155; backfill da legislatura em janelas fora de pico; validar contra APIs ao vivo em staging |
| Presença | Evidências `available: false` (2025 e 2026) nos auditados | Presença Câmara por ano explícito (`importCamaraActivity`); presença declarada no registro do voto, sem inferência | Senado não publica lista de presença — lacuna permanente, **não** calcular a partir de votos; assembleias sem lista publicada idem |
| Remuneração e gastos | CEAP/CEAPS e remuneração parciais; painel de evidências vazio nos auditados | Módulo de gastos com dinheiro público em duas camadas ([GASTOS_DINHEIRO_PUBLICO.md](GASTOS_DINHEIRO_PUBLICO.md)): taxonomia separada (remuneração, cota, diárias/viagens, CPGF, estrutura), coletores CPGF/viagens do Portal da Transparência com dry-run real (CPGF Presidência 2025-01: 98,5% sob sigilo na fonte; Lula 2 viagens SCDP em 2025, Janja 0), imprensa como camada rotulada sem soma | Importação pós-deploy; série longa (benchmark: CEAP/CEAPS desde 2008); chave da API do Portal (decisão); governadores por UF; assembleias e câmaras municipais |
| Patrimônio e doações (TSE) | 58.232 bens e 65.347 doações casadas (2024 e parcial 2026); federais sem bens/doações na ficha | Bens com itens/tipos/maiores bens, doações multi-ano com natureza/período e separação PF/PJ, bio com município de nascimento, resultado eleitoral exato | Vínculo federal↔TSE (decisão); anos pré-2024; gastos de campanha; doador originário (seção própria, nunca somado às receitas) |
| Histórico eleitoral e filiação | Registros 2024 e parcial 2026; partido atual no cadastro | Fragmento TSE com situação final, reeleição, coligação/federação, unidade eleitoral | Candidaturas anteriores/derrotas e votos recebidos (decisão sobre não eleitos); histórico de filiação com datas; identidade da pessoa entre eleições nunca por nome |
| Contratos (PNCP) | 32.067 registros, janela curta; cobertura exibida | Filtros por período/valor, histórico por ano, custo por habitante com IBGE, "Como isso te afeta?" parcial honesto | Histórico acumulado em janelas de 31 dias; aditivos e licitação relacionada; fornecedor recorrente |
| Radar, ANP e transporte | Radar parcial, sem índices compostos integrados | ANP semanal por município (média, coletas, semana, comparação estado/Brasil, impacto por perfil com premissas); transporte SP com fonte por campo | Primeira importação ANP; histórico ANP mensal; decomposição de preço; transporte de outras cidades (um adaptador por órgão gestor); índices só com metodologia publicada |
| Indicadores e economia | Séries BCB/IBGE completas; análise em regras rotuladas; notícias via fallback | Fallback de provedores de IA com estado nomeado, fonte real e data nas notícias, cache | Chave de IA em produção (decisão) ou regras como estado permanente; indicadores municipais; RREO histórico completo |
| Score | v1: 0 nos auditados, cobertura 12,29%, três "completudes" convivendo | v2.0.0: completude × confirmação separados, integridade como lista factual, comportamento à parte, fórmula/pesos/limitações na tela | Recálculo em lote pós-deploy; destino do composto legado `score_final` (decisão); status processual estruturado na coleta |
| Escândalos e dossiês | 0 confirmados, 99 em monitoramento (Google Notícias 99/99, documento oficial 0/99) | Busca por sinônimos dos 9 temas, deduplicação, defaults honestos (nada vira órgão/status/fonte inventado), rótulos com ressalva | Curadoria com documento primário + vínculo pessoa–documento + contraditório + revisão dupla; temas históricos ausentes; frente Banco Master/INSS em andamento |
| Verificador | Busca por proposição nas duas casas; erro de rede virava "não encontrado" | Estados distintos (indisponível ≠ não localizado), homônimo como parcial, selo "sem IA" | Verificação de afirmação completa com fontes cruzadas é projeto próprio (decisão), não é ligar uma chave |
| "Como isso te afeta?" | Componente em contratos PNCP com análise parcial | Fichas EC 143/PL 6155, combustível e transporte no radar; fato/inferência/hipótese separados | Matéria/votação genérica, economia e dossiê revisado; IA só rascunhando a partir de fontes citadas, com revisão visível |

## Ordem de ataque (resumo)

A ordem operacional completa, com comandos, verificação por etapa e
rollback, está em [`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md).
Em uma linha: pré-condições (Redis, backup, migrações) → cargos
Executivo/governadores/ex-presidentes → votos recentes + EC 143/PL 6155 →
backfill histórico de votos/TSE em janelas → contratos PNCP → ANP (e
transporte SP já embutido) → economia → dossiês curados → recálculo do
score e auditoria final. Nada disso acontece sem aprovação de
commit → push → deploy, nessa ordem.

## Decisões pendentes

Consolidadas numa seção única em
[`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md#7-decisões-pendentes-de-jefferson-seção-única)
— vínculo federal↔TSE, descrição de bens, não eleitos, chave de IA,
escândalos atuais × históricos e segunda revisão, score legado e
commit → push → deploy, entre outras. Enquanto não decididas, vale o
estado seguro descrito lá (lacuna rotulada, nunca dado presumido).

## Documentos específicos (detalhe não duplicado aqui)

- [`AUDITORIA_10_POLITICOS.md`](AUDITORIA_10_POLITICOS.md) — campo a campo
  dos 10 + 50, script repetível `scripts/auditoria-politicos.mjs`.
- [`VOTACOES_NOMINAIS.md`](VOTACOES_NOMINAIS.md) — fontes, regras de
  honestidade e comandos de votos.
- [`EC143_2026_AJUSTE_FISCAL.md`](EC143_2026_AJUSTE_FISCAL.md) — fatos,
  placares, lacunas e importação do pacote fiscal.
- [`ANP_COMBUSTIVEL.md`](ANP_COMBUSTIVEL.md),
  [`TRANSPORTE_SP.md`](TRANSPORTE_SP.md),
  [`CAMADA_LOCAL.md`](CAMADA_LOCAL.md) — camada local e "Como isso te
  afeta?" por cidade.
- [`SCORE_METODOLOGIA_E_CORRECAO.md`](SCORE_METODOLOGIA_E_CORRECAO.md) —
  desenho v2, por que o v1 foi substituído e limitações.
- [`FICHA_TSE_E_IA.md`](FICHA_TSE_E_IA.md) — matriz de lacunas TSE e estado
  real da IA (Verificador/Economia).
- [`COBERTURA_ESCANDALOS.md`](COBERTURA_ESCANDALOS.md) — matriz por tema,
  critério de saída de monitoramento e plano de curadoria.
- [`BENCHMARK_POLITICOMETRO.md`](BENCHMARK_POLITICOMETRO.md) — comparação
  módulo a módulo; maior gap: histórico de votos + ficha TSE pré-2024.
- [`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md) — publicação,
  ordem de importações pós-deploy e decisões pendentes.

- [`LISTA2_20_RESUMO.md`](LISTA2_20_RESUMO.md) — segunda lista de 20 melhorias (busca natural, Eleição 2026, imposto, supersalários, empresa, relações, licitações, Diário Oficial, vigência, dívida, aposentadoria, combustível, cesta, escola, saúde, ambiente, glossário, jovem cidadão, PWA, ranking de transparência); detalhe em `LISTA2_RODADA1.md`…`LISTA2_RODADA4.md`. Código local sem loaders ligados não é cobertura.

## Atualização diária (Frente C, 2026-12-13, código local)

- Diário sozinho (worker, com trava entre processos e relatório em
  `import_reports`): políticos federais, executivo Planalto, cargos,
  legislativo, votações nominais (janela configurável, padrão 7 dias),
  contratos PNCP (padrão ontem+hoje), economia (intervalo configurável)
  e monitoramento jornalístico p/ a fila editorial (nunca promove item).
- Semanal sozinho: ANP combustível (ter 06:30 SP, janela de 4 semanas).
- Blog: coleta desligada por padrão; ligada, gera só rascunho — publicação
  exige gate editorial com revisor.
- Manual por desenho (comando + frequência na tabela): TSE por eleição,
  executivo completo, assembleias MG/AM, DataJud, remuneração, gastos,
  despesas do Senado, biografias/atividade, RREO, notícias por político
  e o harvest oficial de escândalos (grava direto no público com status
  inferido — supervisionado, nunca agendado).
- Idade dos dados por fonte visível no admin
  (`/api/admin/importacoes/relatorios`, `ageSeconds`) e no
  `/api/health` (`checks.data.byImporter`).
- Em produção verificado: nada novo — é código local até deploy do
  worker com as flags conferidas. Detalhes:
  [`ATUALIZACAO_DIARIA.md`](ATUALIZACAO_DIARIA.md).

## Blog automatizado (2026-12-13, código local)

- Código local pronto: coleta RSS de fonte oficial habilitada (Agência
  Brasil), deduplicação, rascunho com resumo automático rotulado e fila de
  revisão com gate editorial; `/blog`, post, RSS e sitemap implementados.
- Em produção verificado: nada — blog não publicado, coleta real bloqueada
  neste ambiente, demais fontes oficiais desligadas até conferência em
  staging. Sem revisor nomeado, nenhum post publica.
- Detalhes: `docs/BLOG_AUTOMATIZADO.md`.

## Terceira lista de 20 melhorias (2026-12-13, código local)

- Código local pronto em 4 rodadas (`server/lista3/`, componentes em
  `client/components/lista3/`), rotas montadas em `server/index.ts` sem
  loaders: leituras respondem lacuna explícita, cálculo/simulação puros
  funcionam, nenhum envio externo e nenhuma escrita pública de
  newsletter/zeladoria.
- Em produção verificado: nada — não publicado; cada item só conta como
  cobertura após deploy + loader/coletor oficial + verificação na rota
  pública.
- Detalhes: `docs/LISTA3_20_RESUMO.md` e `LISTA3_RODADA1.md`…
  `LISTA3_RODADA4.md`.

## Quarta lista de 20 melhorias (2026-12-13, código local)

- Código local pronto em 4 rodadas (`server/lista4/`, componentes em
  `client/components/lista4/`), rotas montadas em `server/index.ts` sem
  loaders: leituras respondem lacuna explícita, cálculo puro funciona,
  nenhum envio externo e nenhuma escrita pública sem moderação/gate.
- Em produção verificado: nada — não publicado; cada item só conta como
  cobertura após deploy + loader/coletor oficial + verificação na rota
  pública. Achados medidos locais: contraste `destructive` 3,58:1
  (abaixo de AA) e carga inicial de 390 KB gzip acima do orçamento de
  250 KB declarado.
- Detalhes: `docs/LISTA4_20_RESUMO.md` e `LISTA4_RODADA1.md`…
  `LISTA4_RODADA4.md`.

## Quinta lista de 20 melhorias (2026-12-13, código local)

- Correções dos achados da lista 4 + preparo para deploy/descoberta:
  carga inicial 391.023 → 155.681 B gzip (orçamento 250.000), contraste
  `destructive` 3,58:1 → 5,32:1, SEO/sitemap/robots/schema.org, páginas
  `/como-trabalhamos` e `/cobertura`, health profundo, relatório de
  importação, backup/restore com travas, logs estruturados e smoke
  pós-deploy executável.
- Em produção verificado: nada — não publicado. Matriz responsiva
  visual e ciclo real de backup/restore seguem lacunas nomeadas
  (harness/Postgres indisponíveis neste ambiente).
- Detalhes: `docs/LISTA5_20_RESUMO.md` e `LISTA5_RODADA1.md`…
  `LISTA5_RODADA4.md`.
