# Rodada 2 das 20 melhorias — itens 6 a 10

Escopo respeitado: só arquivos novos em `server/rodada2/**`,
`client/components/rodada2/**`, `client/pages/rodada2/**` e este documento.
Nenhum arquivo compartilhado foi editado (App.tsx, server/index.ts,
package.json, PoliticoProfile, RadarRegional etc. intactos por esta frente).
Sem commit/push/deploy, sem banco de produção, sem dado inventado: exemplos
só em fixtures de teste claramente fictícias. Notícia é camada separada
rotulada; monitoramento não é acusação; lacuna é explícita.

## Como o coordenador integra (ligação)

Servidor (`server/index.ts`, 2 linhas):

```ts
import { createRodada2Router } from "./rodada2/routes";
app.use("/api", createRodada2Router({ /* providers opcionais */ }));
```

Sem providers, as rotas de leitura devolvem estrutura vazia com lacuna
explícita. Providers esperados (`Rodada2Providers` em
`server/rodada2/routes.ts`): `discursoVotoPorSlug`, `promessasPorSlug`,
`municipio(uf, ibgeId)` — ligar ao banco/importadores existentes é a
integração; nenhuma tabela foi criada nesta rodada.

Cliente (`client/App.tsx`): rota sugerida `/municipio/:uf/:ibgeId` →
`MunicipioPage` de `client/pages/rodada2` (props-driven; buscar dados e
passar `dados`), e os componentes de `client/components/rodada2`
(`DiscursoVoto`, `TrackerPromessas`, `ComparadorPoliticos`) onde o perfil/
comparação forem montados. Tipos de exibição espelham estruturalmente os
modelos do servidor (`client/components/rodada2/tipos.ts`).

Rotas exportadas: `GET /api/rodada2/casas-legislativas`,
`GET /api/rodada2/discurso-voto/:slug`, `POST /api/rodada2/discurso-voto/avaliar`
(validação pura, não grava), `GET /api/rodada2/promessas/:slug`,
`POST /api/rodada2/promessas/validar-transicao` (validação pura, não grava),
`GET /api/rodada2/municipio/:uf/:ibgeId`.

Testes desta frente (só arquivos próprios):
`npx vitest --run server/rodada2/rodada2.spec.ts client/components/rodada2/rodada2.spec.tsx client/pages/rodada2/Municipio.spec.tsx`
→ 3 arquivos, 26 testes, todos passando. `tsc --noEmit` do repo inteiro
aponta erros em frentes paralelas (rodada1/rodada3/rodada4) fora deste
escopo; nenhum erro em arquivos `rodada2` após correção de `req.params`.

---

## Item 6 — Discurso × voto

- **Entregue:** `server/rodada2/discursoVoto.ts` (modelo + guardas),
  `server/rodada2/fonte.ts` (base de fonte), componente
  `client/components/rodada2/DiscursoVoto.tsx`, rotas de leitura/avaliação.
  Leitura de coerência só existe com os dois lados documentados (posição com
  fonte+data+citação; voto nominal com matéria tipo/número/ano, data, rótulo
  bruto e fonte oficial — notícia não sustenta voto) **e** revisão de
  contexto assinada (texto da matéria mudou? voto procedimental?
  justificativa pública?). `rotuloAutomatico` é sempre `null` por desenho:
  posição favorável + voto "Não" resulta em `aguardando_contexto`, nunca em
  rótulo de incoerência. Abstenção/ausência/presidência e posição
  condicional/não declarada não admitem leitura binária; posição posterior
  ao voto é avisada como declaração depois do fato.
- **Evidência:** testes das guardas em `server/rodada2/rodada2.spec.ts`
  (sem dois lados, sem rótulo automático, notícia não sustenta voto,
  políticos diferentes, abstenção/condicional, leitura só assinada) e do
  componente em `client/components/rodada2/rodada2.spec.tsx` (dois lados,
  lacuna explícita, nenhum "incoerente" no texto).
- **Lacuna:** não há coleta de posições/discursos nem persistência; nenhum
  par real posição×voto está na base por esta frente. Ligar votos nominais
  já importados (Câmara/Senado) ao modelo é integração.
- **Pós-deploy:** só após integração + curadoria editorial com revisor
  identificado por leitura; publicar leitura sem contexto revisado continua
  bloqueado pelo modelo.

## Item 7 — Tracker de promessas

- **Entregue:** `server/rodada2/promessas.ts` (modelo promessa/fonte/prazo/
  status, `transicionarStatus` imutável, `avaliarPrazo`), componente
  `client/components/rodada2/TrackerPromessas.tsx`, rotas de leitura e de
  validação de transição. Status só muda com evidência documentada e
  revisor; cumprimento exige entrega/ato oficial (notícia ou declaração
  sozinhas não cumprem); abandono exige declaração documentada; "não
  cumprida" exige prazo com data vencido + evidência oficial/documento
  público; status terminal exige contraditório buscado (resposta registrada
  ou sem resposta até a data). Prazo vencido gera alerta de revisão, nunca
  muda status sozinho. Sem prazo com data, promessa não vence por tempo.
- **Evidência:** testes em `server/rodada2/rodada2.spec.ts` (sem evidência
  não muda, notícia não cumpre, entrega oficial + contraditório cumpre com
  histórico e imutabilidade, terminal sem contraditório bloqueado, prazo
  futuro/sem prazo, alerta sem mudança automática) e componente (lista vazia
  = lacuna da base, notícia rotulada como camada separada). Fixtures são
  fictícias e rotuladas como tal; nenhuma promessa real foi embutida.
- **Lacuna:** sem cadastro/persistência de promessas reais nem fluxo de
  coleta de contraditório; estrutura e validação prontas para a integração.
- **Pós-deploy:** cadastrar promessas só com texto/fonte/data conferidos;
  cada transição terminal precisa de evidência + contraditório registrados.

## Item 8 — Comparador lado a lado de 2 políticos

- **Entregue:** `client/components/rodada2/comparadorModelo.ts` (modelo puro,
  reutiliza `PoliticianListItem` de `@shared/api` só em leitura) e
  `ComparadorPoliticos.tsx` (tabela acessível com caption e `th scope`,
  mesma régua/ordem dos dois lados, sem ranking nem vencedor calculado).
  Régua fixa: cargo, casa/órgão, partido, estado, situação atual; campos
  extras (patrimônio, presença, gastos etc.) entram por
  `CampoExtraComparavel` com período e fonte por lado. Lacuna é visível
  ("Sem dado na base (lacuna, não é zero)"), zero publicado continua zero,
  períodos diferentes são marcados como não comparáveis.
- **Evidência:** testes em `client/components/rodada2/rodada2.spec.tsx`
  (lacuna ≠ zero, zero real preservado, períodos diferentes, tabela
  acessível com lacuna rotulada).
- **Lacuna:** campos extras ainda não ligados às seções do perfil
  (patrimônio/presença/votos); seletor de políticos e rota são integração.
  Score não entrou na régua de propósito (índice do portal não é campo
  comparável entre pessoas sem metodologia ao lado).
- **Pós-deploy:** ligar campos extras só com período/fonte por lado; campo
  sem período comparável deve ficar fora ou marcado como não comparável.

## Item 9 — Página de município (escala o piloto SP)

- **Entregue:** `client/pages/rodada2/Municipio.tsx` (`MunicipioView`
  props-driven + `MunicipioPage` padrão no piloto SP só com lacunas),
  `client/pages/rodada2/municipioModelo.ts` (reutiliza `LocalidadeRef`,
  `PopulacaoMunicipal` e `custoPorHabitante` de `client/lib/localidade.ts`
  sem editá-lo) e `server/rodada2/municipio.ts` (payload + lacunas por campo
  + mesma regra do ano no servidor) com rota
  `GET /api/rodada2/municipio/:uf/:ibgeId`. Estrutura: prefeito, vereadores
  (só com fonte; sem fonte vira lacuna, nome não é exibido), contratos
  (valor ausente não vira zero), indicadores (valor ausente é lacuna) e
  seção "O que falta nesta página". Custo por habitante só com população
  IBGE do **mesmo ano** do fato, com fórmula exibida; ano sem estimativa
  mostra lacuna e os anos disponíveis — nunca ano vizinho.
- **Evidência:** testes em `client/pages/rodada2/Municipio.spec.tsx` (regra
  do ano, página sem dados só com lacunas, prefeito com fonte, contrato de
  outro ano sem custo/habitante, valor ausente ≠ zero, cargo sem fonte
  omitido) e em `server/rodada2/rodada2.spec.ts` (custo só mesmo ano,
  lacunas do payload, rota sem provider).
- **Lacuna:** dados não ligados (eleitos municipais TSE por código IBGE,
  contratos PNCP do recorte, série IBGE) — é a integração, reusando o que a
  camada local já tem (ver `docs/CAMADA_LOCAL.md`). Sem provider, a rota
  devolve município não identificado com todas as lacunas.
- **Pós-deploy:** validar casamento município↔IBGE e cobertura PNCP/TSE por
  cidade antes de anunciar a página; custo/habitante de contrato segue
  usando o ano de publicação (limitação já documentada na camada local).

## Item 10 — Câmaras municipais e assembleias estaduais

- **Entregue:** `server/rodada2/casasLegislativas.ts` — inventário estadual
  honesto das 27 casas a partir do que o repo comprova: só **ALMG/MG**
  (API própria, `server/postgres/almg.ts`) e **ALEAM/AM** (SAPL/Interlegis,
  `server/postgres/saplAssembly.ts`) constam com parlamentares integrados;
  as outras 25 constam `nao_integrado`, sem URL chutada e sem sistema
  presumido. Matérias e votações constam não integradas até nas duas casas
  com coletor. Resumo de cobertura conta só o inventário conhecido e avisa
  que não é cobertura nacional. Parser SAPL genérico
  (`parseParlamentaresSapl`, `parsePaginaSapl`, `coletarParlamentaresSapl`
  com fetch injetável, paginação conferida, snapshot incompleto = erro,
  duplicado = erro, base só HTTPS) pronto para qualquer casa que rode
  SAPL/Interlegis, sem gravar nada. Rota
  `GET /api/rodada2/casas-legislativas`.
- **Evidência:** testes em `server/rodada2/rodada2.spec.ts` (27 casas, só
  AM/MG integradas, resto sem URL, aviso de cobertura, parser com fixture
  fictícia, e-mail inválido vira null, duplicado/HTTP rejeitados, coleta
  paginada confere total e falha em snapshot incompleto).
- **Lacuna:** câmaras municipais não listadas uma a uma (são milhares):
  entram no modelo `CasaLegislativa` (esfera municipal) só com registro
  verificado e URL oficial conferida casa a casa — nenhuma foi verificada
  nesta rodada, e fingir lista nacional seria inventar cobertura. Sistema/
  URL das outras 25 assembleias também não verificados nesta rodada.
  Persistência de novas casas reaproveita `assemblyPersistence` na
  integração (não editado aqui).
- **Pós-deploy:** para cada casa nova: verificar URL oficial e sistema na
  fonte da casa, rodar coleta em modo de conferência (snapshot completo,
  contagem plausível), só então marcar `integrado` com `verificadoEm`.
  Matérias/votações SAPL têm endpoints mapeados em `urlsSapl`, mas parser e
  importação são trabalho posterior, casa a casa.
