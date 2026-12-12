# Cargos ausentes: Executivo, governadores, ex-presidentes e mesas

Rodada local de 2026-12-12 (Frente 1). Sem commit/push/deploy, sem banco de
produção, sem segredo. Contexto: a auditoria
([AUDITORIA_10_POLITICOS.md](AUDITORIA_10_POLITICOS.md)) mostrou Lula,
Bolsonaro, Haddad e Tarcísio inexistentes na base (só 513 deputados e
80/81 senadores) e `resolver?query=Lula` devolvendo Lula da Fonte com
confiança 0,9 e método "exata".

## O que foi implementado

- `server/postgres/executiveOffices.ts` — módulo puro: parsers das fontes
  oficiais, mapeamento TSE, resolver de entidade, cargo atual para exibição.
- `server/postgres/importExecutiveOffices.ts` — importador CLI
  (`pnpm db:pg:import:executivo`), com `--dry-run` (coleta e relata sem
  gravar), `--tse-ano=2026,2022`, `--sem-tse`, `--sem-ministros`,
  `--sem-ex-presidentes`, `--sem-mesas`. Fonte que falha não apaga a base
  anterior nem derruba as demais; o relatório nomeia a falha. Fonte que
  volta vazia/estruturalmente quebrada falha alto (ministros <10,
  ex-presidentes <5, presidente/vice TSE ≠ 1, mesa ≠ 1 presidente).
- `server/postgres/schema.sql` — `politician_offices` ganha
  `office_title`, `status`, jurisdição, `election_year`, `source_name`,
  `source_updated_at`, `collected_at`, `note` + índices únicos
  (idempotência) e único em `politician_aliases`.
- Leitura (`politiciansReadAdapter`): cargo principal e `cargosAtuais` a
  partir de `politician_offices`; mandatos e seção "Cargos políticos" com
  fonte/período/observação; busca da lista insensível a acento e por
  apelido verificado; resolver reescrito (abaixo).
- UI: chips "Em exercício: …" no perfil, mandato com fonte/coletado em/
  observação, lista com origem "Executivo Federal · Planalto" e situação
  honesta para eleito sem exercício confirmado.
- Cobertura: metas fixas constitucionais — deputado 513, senador 81
  (antes autorreferentes: 80/80 = "complete"), presidente 1, vice 1,
  governador 27, vice-governador 27, presidências das casas 1+1;
  ministro = titulares da página do Planalto na coleta.
- Auto-sync: passo diário leve só Planalto (presidente/vice/ministros).
  TSE, ex-presidentes e mesas ficam manuais/semanais (ZIP completo do TSE;
  Senado consulta cargo a cargo).

## Fontes oficiais (validadas em dry-run em 2026-12-12, sem gravar)

| Cargo | Fonte oficial | Dry-run |
|---|---|---|
| Presidente e vice em exercício | Planalto, biografias oficiais: `https://www.gov.br/planalto/pt-br/conheca-a-presidencia/biografia-do-presidente` e `https://www.gov.br/planalto/pt-br/vice-presidencia/acesso-a-informacao/institucional/biografia-do-vice-presidente-da-republica-1` | 1 + 1 (Luiz Inácio Lula da Silva; Geraldo José Rodrigues Alckmin Filho, desde 2023-01-01 segundo a página) |
| Ministros em exercício | Planalto: `https://www.gov.br/planalto/pt-br/conheca-a-presidencia/ministros-e-ministras` (página declarava atualização em 05/05/2026) | 38 titulares |
| Ex-presidentes | Planalto, Biblioteca: `https://www.gov.br/planalto/pt-br/conheca-a-presidencia/biblioteca-da-pr/galeria-de-ex-presidentes` (paginada, deduplicada) | 45 pessoas |
| Presidente/vice/governadores/vices eleitos | TSE `consulta_cand`: `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_<ano>.zip` | 2026: 56 (1+1+27+27); 2022: 56 (1+1+27+27) |
| Presidente da Câmara | Câmara Dados Abertos: `https://dadosabertos.camara.leg.br/api/v2/legislaturas/{id}/mesa` | **não validado ao vivo neste ambiente** (proxy de saída bloqueou `dadosabertos.camara.leg.br:443` com 403); parser testado por unidade |
| Presidente do Senado | Senado Dados Abertos: `https://legis.senado.leg.br/dadosabertos/senador/lista/atual.json` + `/senador/{codigo}/cargos.json` | **não validado ao vivo neste ambiente** (mesmo bloqueio de proxy); parser tolerante a shape, testado por unidade — validar em staging |

Nenhuma lista de nomes é hardcoded: gabinete de dez/2026 já não é o de
2023 (ex.: Fazenda é Dario Carnevalli Durigan na página oficial, não
Haddad), então o importador sempre busca a fonte na hora da coleta e
grava `source_updated_at` + `collected_at`.

## Identidade: sem casar homônimo

Vínculo pessoa↔cargo só por, nesta ordem:

1. Mesmo registro da fonte (slug ou `source` + `external_id` oficiais:
   SQ_CANDIDATO do TSE, código Câmara/Senado). Slug TSE idêntico ao do
   importador geral (`tse-<ano>-<sq>-<cargo>`): reimportar não duplica.
2. Nome civil completo **exato e único** (sem acento/caixa). É assim que
   ministro com mandato parlamentar ganha o cargo no perfil existente, e
   que ex-presidente que é o presidente atual não vira um segundo perfil
   nem rebaixa o cargo atual.
3. Pessoa nova, só com o que a fonte afirma (sem partido/foto/posse
   inventados; foto é avatar até haver foto oficial).

Nome civil exato com mais de um registro = ambíguo: o cargo **não** é
vinculado e entra no relatório (`ambiguosNaoVinculados`) para revisão.
Ministro cujo nome civil da página do Planalto não confere exatamente com
o cadastro parlamentar (ex.: nome curto) vira registro do Executivo
separado — duplicidade visível é preferível a fusão errada; a lista de
`vinculadosPorNomeCivilExato` no relatório permite auditar.

### Resolver (`GET /api/politicos/resolver?query=`)

- `exata` (0,98): nome de exibição ou civil completo exato, sem acento.
- `alias` (0,95): apelido com vínculo verificado — hoje só "Lula" →
  Luiz Inácio Lula da Silva (integra o nome civil e é o nome de urna no
  TSE), gravado em `politician_aliases` pelo importador. Apelido novo só
  entra com fonte oficial que ligue apelido↔pessoa.
- `parcial` (≤0,55): prefixo/substring/subconjunto de tokens, com
  `aviso` explícito. "Lula" sem o presidente na base devolve Lula da
  Fonte como parcial de baixa confiança — nunca mais "exata" 0,9.
- `ambigua`: vários candidatos plausíveis; `slug: null` + `candidatos`.
- `nao_encontrada`: sem registro; se o apelido tem vínculo verificado mas
  a pessoa não está na base, o aviso diz isso em vez de chutar homônimo.
- Cache do resolver versionado (`resolver2`) para não servir a resposta
  antiga errada.

## Eleito ≠ em exercício (gaps explícitos)

- **Governadores/vices**: o TSE prova eleição (2022 e 2026), não exercício
  atual — renúncia para disputar outro cargo, afastamento e posse de
  sucessor não aparecem no registro eleitoral. Ficam `status=eleito`,
  fora de `elected_offices_current`, com a limitação escrita no perfil e
  cobertura `partial` (0/27 em exercício confirmado). Confirmar exercício
  exige fonte oficial estadual por UF (27 portais, sem padrão comum):
  **gap aberto**, não estimado.
- **Presidente/vice**: exercício vem das páginas oficiais do Planalto;
  eleição 2022/2026 fica como registro eleitoral separado no mesmo perfil.
- **Ministros**: titular segundo a página do Planalto, com a data de
  atualização declarada pela fonte exibida; data de posse não consta na
  página e fica nula. Quem sai da página perde `is_current` na próxima
  coleta (histórico preservado).
- **Ex-presidentes**: a galeria lista nomes sem período na listagem;
  período fica nulo com observação, até importar a ficha individual.
- **Ex-ministros do ciclo** (ex.: Fernando Haddad, ministro da Fazenda
  2023–2026 e candidato derrotado ao governo de SP em 2026) não entram:
  o escopo é em exercício (Planalto), eleitos (TSE) e ex-presidentes.
  Quem só foi ministro e não tem mandato/eleição recente segue ausente
  até uma frente de histórico ministerial — gap conhecido, não esquecido.
- **Mesas**: presidência da Câmara/Senado entra como cargo atual adicional
  (perfil continua deputado/senador, com chip da presidência). Shape do
  Senado precisa de validação em staging (proxy local bloqueou as APIs
  das casas; gov.br e TSE responderam).

## Ordem sugerida pós-deploy (para o checklist de publicação)

Pré-requisito: migração do schema (`db:pg:migrate`) e importação federal
(Câmara/Senado) já feita, para ministro/mesa vincularem no perfil
parlamentar existente.

```bash
pnpm db:pg:migrate
pnpm db:pg:import:federal
# 1) Conferir as fontes sem gravar (obrigatório na primeira vez):
pnpm db:pg:import:executivo -- --dry-run
# 2) Importação completa (TSE 2026+2022, Planalto, ex-presidentes, mesas):
pnpm db:pg:import:executivo
# 3) Cobertura federal com metas 513/81:
pnpm db:pg:sync:elected-offices
```

Conferir depois: `sync_state` chave `executivo:cargos` (relatório com
fontes, criados, vinculados e ambíguos), `GET
/api/politicos/resolver?query=Lula`, busca por "Tarcísio", "Bolsonaro",
"Rogério Marinho" (acento), `GET /api/politicos/cobertura-exercicio`
(presidente/vice/ministros/presidências completos; governador partial com
gap estadual; senador 80/81 partial até completar a cadeira faltante) e
perfis de presidente, um ministro com mandato, um governador eleito e os
presidentes das casas.

Rotina depois: auto-sync diário já atualiza presidente/vice/ministros do
Planalto; rodar `pnpm db:pg:import:executivo -- --sem-tse` semanalmente
(ex-presidentes + mesas) e com `--tse-ano=<ano>` a cada eleição/retificação
relevante do TSE.

## Pendências e decisões para Jefferson

1. **Governadores em exercício**: aceitar o estado honesto "eleito,
   exercício não confirmado" ou investir em coletores estaduais por UF
   (27 fontes heterogêneas, manutenção contínua)? Recomendação: começar
   pelos estados mais buscados e manter o gap rotulado nos demais.
2. **Ministros duplicados**: quando o nome civil do Planalto não casa
   exatamente com o cadastro parlamentar, hoje nasce um segundo registro.
   Autoriza uma fila de revisão manual de vínculos (sugestões por nome
   parecido, aprovação humana) ou mantém só vínculo automático exato?
3. **Período dos ex-presidentes**: importar a ficha individual da
   Biblioteca do Planalto (período de governo por pessoa) ou manter só a
   galeria sem datas?
4. **Seed editorial `notable_seed`** continua existindo e pode duplicar
   pessoas agora importadas de fonte oficial (a leitura já suprime parte
   dos duplicados por nome exato). Decidir: aposentar o seed após a
   primeira importação do Executivo ou manter como reforço de busca?

## Rodada "Lula, Janja e etc" (2026-12-12, local)

Ampliação para autoridades famosas além do presidente, sem commit/push/deploy.

### Quem entrou no importador

| Pessoa/função | Fonte oficial | Tipo | Dry-run ao vivo (sem gravar) |
|---|---|---|---|
| **Janja — Rosângela Lula da Silva**, primeira-dama do Brasil | Planalto, Agenda da Primeira-Dama (função atual) + notícia oficial do Planalto (nome civil completo, "a Janja") | `funcao_institucional`: função institucional **não eletiva, sem mandato**; sem salário/patrimônio/período estimados | ✅ 1 registro, nome civil completo |
| **Lu Alckmin — Maria Lúcia Guimarães Ribeiro Alckmin**, segunda-dama do Brasil | Pronunciamento oficial do Planalto (jan/2026, datado) + Fundo Social de São Paulo (nome completo) | `funcao_institucional`, idem | ✅ 1 registro; limitação: não há página permanente da segunda-dama no Planalto, conferir data da fonte |
| Presidente do STF | STF, Composição Atual | cargo em exercício (judiciário) | ❌ lacuna neste ambiente: portal do STF respondeu HTTP 403; parser testado por unidade, validar em staging |
| Procurador-Geral da República | MPF, página da PGR | cargo em exercício | ❌ lacuna: a página coletada não nomeia o titular no padrão esperado; parser testado por unidade |
| Presidente do Banco Central | BCB, Presidentes | cargo em exercício | ❌ lacuna: página depende de JavaScript e não entregou o titular ao coletor; parser testado por unidade |
| Advogado-Geral da União | Planalto, Ministros e Ministras | já entrava como ministro (Advocacia-Geral da União) | ✅ na coleta de ministros (38 titulares) |
| Presidentes de Câmara/Senado, ministros, governadores | já cobertos na rodada anterior | — | mesas seguem sem validação ao vivo neste ambiente (proxy) |

Cônjuges de ex-presidentes vivos: **lacuna documentada** — não há fonte
oficial única e atual que liste cônjuges de ex-presidentes; criar registro
por notícia avulsa viraria lista manual sem manutenção. Só entra com fonte
oficial verificável por pessoa e decisão editorial de Jefferson.

### Busca/resolver

Apelidos verificados novos: `janja` → Rosângela Lula da Silva e
`lu alckmin` → Maria Lúcia Guimarães Ribeiro Alckmin, cada um com fonte
oficial registrada. Auditoria de busca em teste automatizado: Lula, Janja,
nome completo da Janja, Alckmin, Tarcísio, Motta e Alcolumbre resolvem para
a pessoa certa; **Haddad (ex-ministro) continua ausente de forma honesta** —
busca devolve `nao_encontrada`, sem inventar registro de ex-ministro.

### UI e cobertura

- Status novo `funcao_institucional`, rótulo "Função institucional não
  eletiva"; chips dizem "Atual: Primeira-dama do Brasil (função
  institucional não eletiva)", nunca mandato/cargo eletivo.
- Cobertura ganha metas 1 para primeira-dama, segunda-dama, presidente do
  STF, PGR e presidente do BCB, sem inflar: meta de função institucional é
  só a função atual, rotulada como tal.
- Flag nova `--sem-autoridades` no importador para pular esta frente.

### Ordem pós-deploy (atualizada)

```bash
pnpm db:pg:migrate
pnpm db:pg:import:federal
pnpm db:pg:import:executivo -- --dry-run   # conferir fontes e lacunas nomeadas
pnpm db:pg:import:executivo                # inclui Janja/Lu e autoridades de topo
pnpm db:pg:sync:elected-offices
```

Conferir depois: resolver `Lula`, `Janja`, `Rosângela Lula da Silva`,
`Lu Alckmin`; perfil da primeira-dama sem mandato/salário inventados;
cobertura com primeira/segunda-dama completas e STF/PGR/BCB conforme a
fonte responder em staging (403/JS aqui podem não se repetir lá).
