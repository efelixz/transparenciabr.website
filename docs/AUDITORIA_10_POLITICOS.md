# Auditoria dos 10 políticos mais famosos (+ próximos 50)

Data da coleta: **12/12/2026**. Fonte auditada: API pública de produção
`https://transparenciabr.website/api/*`, **somente GET**. Nenhum dado foi
inventado; ausência na base é registrada como ausência, e nenhum registro
judicial é tratado como culpa (presunção de inocência). Script repetível:
[`scripts/auditoria-politicos.mjs`](../scripts/auditoria-politicos.mjs).

## 1. Critério de seleção (não é medida objetiva de fama)

Não existe métrica pública e neutra de "fama". A lista usa relevância
institucional e visibilidade nacional, nesta ordem de prioridade:

1. **Cargo atual de maior relevância nacional** — presidente da República,
   presidentes da Câmara e do Senado, ministros de pastas de peso
   (Fazenda, Casa Civil, Relações Institucionais, Meio Ambiente etc.),
   governadores de grandes estados (SP, RJ, MG).
2. **Ex-presidentes e ex-vice-presidente** e ex-presidentes das casas.
3. **Lideranças do Congresso** e ministros do ciclo 2023–2026 com registro
   parlamentar.
4. **Parlamentares de alta visibilidade nacional** (mídia/redes), mesmo sem
   cargo de direção.

Desempate dentro do mesmo nível: projeção nacional recente e diversidade de
poderes/casas. Quem ficou de fora por pouco dos 10: Hamilton Mourão
(ex-vice-presidente), Flávio Bolsonaro, Gleisi Hoffmann, Marina Silva,
Randolfe Rodrigues, Renan Calheiros, Simone Tebet, Flávio Dino (hoje STF),
Rui Costa, Geraldo Alckmin, governadores do RJ e de MG. Os quatro primeiros
entraram como **substitutos auditáveis** (ver §2); os demais abrem a lista
dos próximos 50 (§6) ou ficaram fora por não terem registro parlamentar na
base (Tebet, Dino, Rui Costa, Alckmin) — ausência registrada, não esquecida.

### Lista-alvo dos 10

| # | Nome | Motivo no critério | Existe na base? |
|---|---|---|---|
| 1 | Luiz Inácio Lula da Silva | presidente da República | **não** |
| 2 | Jair Bolsonaro | ex-presidente | **não** |
| 3 | Fernando Haddad | ministro da Fazenda no ciclo 2023–2026 | **não** |
| 4 | Tarcísio de Freitas | governador de SP | **não** |
| 5 | Hugo Motta | presidente da Câmara | sim — `dep-160674-hugo-motta` |
| 6 | Davi Alcolumbre | presidente do Senado | sim — `sen-3830-davi-alcolumbre` |
| 7 | Arthur Lira | ex-presidente da Câmara | sim — `dep-160541-arthur-lira` |
| 8 | Sergio Moro | senador, ex-ministro e ex-juiz | sim — `sen-6331-sergio-moro` |
| 9 | Nikolas Ferreira | deputado de alta visibilidade | sim — `dep-209787-nikolas-ferreira` |
| 10 | Erika Hilton | deputada de alta visibilidade | sim — `dep-220645-erika-hilton` |

## 2. Achado estrutural: a base só tem deputados e senadores

Evidência (GET em produção, 12/12/2026):

- `GET /api/politicos/cobertura-exercicio` → `targetPositions: 593`,
  `coveredPositions: 593`, apenas 2 tipos de cargo: 513 deputados federais
  e **80 senadores**. O Senado tem 81 cadeiras (3 por UF); o PI aparece com
  2 senadores em `GET /api/politicos/cargos-em-exercicio` (Jussara Lima e
  Marcelo Castro) — falta, por exemplo, Ciro Nogueira (PP-PI, mandato
  2019–2027), e a busca por "Ciro Nogueira" e "Rodrigo Pacheco" retorna
  `total: 0`. A meta de cobertura é autorreferente (80/80 = "complete") e
  mascara a cadeira faltante.
- Buscas por "Luiz Inácio Lula da Silva", "Jair Bolsonaro",
  "Fernando Haddad" e "Tarcísio de Freitas" retornam `total: 0`;
  `GET /api/politicos/resolver?query=Lula` resolve para **Lula da Fonte**
  (deputado PP-PE) com `confidence: 0.9` e `metodo: "exata"` — risco real de
  o usuário abrir o perfil errado achando que é o presidente.
- Não há presidente, vice, ministros sem mandato parlamentar, governadores,
  prefeitos nem ex-presidentes na base. Ministros que têm mandato
  parlamentar aparecem só com o registro da casa de origem (ex.: Gleisi
  Hoffmann e Marina Silva como "Deputado Federal / em_exercicio", sem
  nenhuma menção ao período como ministras no perfil).

Para auditar 10 perfis de verdade, os 4 ausentes foram substituídos pelos
próximos do critério que existem na base: **Hamilton Mourão**
(`sen-6341-hamilton-mourao`), **Flávio Bolsonaro**
(`sen-5894-flavio-bolsonaro`), **Gleisi Hoffmann**
(`dep-107283-gleisi-hoffmann`) e **Marina Silva**
(`dep-220637-marina-silva`). A ausência dos 4 originais continua sendo o
achado nº 1 — a troca não a apaga.

## 3. Método e endpoints reais

Descobertos no client (`client/lib/politicians-client.ts`,
`client/pages/PoliticoProfile.tsx`) e em `server/index.ts`:

| Endpoint | Uso na auditoria | Resultado típico |
|---|---|---|
| `GET /api/politicos?search=&pageSize=` | existência | 200; `limit` é ignorado, o parâmetro é `pageSize` |
| `GET /api/politicos/resolver?query=` | resolução de nome | 200; "Lula" → Lula da Fonte (errado) |
| `GET /api/politicos/cargos-em-exercicio` | cargos em exercício | 200; 593 itens, só Câmara/Senado |
| `GET /api/politicos/cobertura-exercicio` | cobertura | 200; 513 + 80, meta autorreferente |
| `GET /api/politicos/:slug` | detalhe | 200; esqueleto (ver §4) |
| `GET /api/politicos/:slug/votos` | votações nominais | **HTTP 500 em todos os 10** |
| `GET /api/politicos/:slug/alertas` | registros judiciais | 200, `[]` em todos |
| `GET /api/politicos/:slug/evidencias?kind=expenses\|attendance\|work` | gastos/presença/ocupações | 200, `available: false` (2025 e 2026) |
| `GET /api/politicos/:slug/score` e `/score/audit` | score | 200; `score_final: 0`, cobertura 12,29% |
| `GET /api/politicos/:slug/foto` | foto | 200 `image/jpeg` em todos os 10 |
| `GET /api/politicos/:slug/initial` e `/sections` | citados no client | **404** (não registrados no server) |

## 4. Campo a campo nos 10 perfis auditáveis

Os 10 perfis são o mesmo esqueleto: deputados preenchem 33% e senadores
43% do checklist de 21 campos do script (a diferença é nome civil distinto
e "redes sociais" do Senado, ver notas). Legenda: ✅ preenchido ·
⬜ vazio/placeholder · ⚠️ preenchido mas errado/enganoso.

| Campo | Hugo Motta | Alcolumbre | Lira | Moro | Nikolas | Erika | Mourão | F. Bolsonaro | Gleisi | Marina |
|---|---|---|---|---|---|---|---|---|---|---|
| Existe / slug | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Foto (`/foto` 200 jpeg) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Cargo | ✅ dep. | ✅ sen. | ✅ dep. | ✅ sen. | ✅ dep. | ✅ dep. | ✅ sen. | ✅ sen. | ⚠️ só dep. | ⚠️ só dep. |
| Cargo de direção/executivo (pres. da casa, ministério, ex-VP) | ⬜ | ⬜ | ⬜ | ⬜ | — | — | ⬜ | — | ⬜ | ⬜ |
| Status exercício × registro eleitoral | ⚠️ `em_exercicio` cru | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ |
| Partido (sigla) | ✅ REPUBLICANOS | ✅ UNIÃO | ✅ PP | ✅ PL | ✅ PL | ✅ PSOL | ✅ REPUBLICANOS | ✅ PL | ✅ PT | ✅ REDE |
| Nome do partido (`partidoNome`) | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| UF | ✅ PB | ✅ AP | ✅ AL | ✅ PR | ✅ MG | ✅ SP | ✅ RS | ✅ RJ | ✅ PR | ✅ SP |
| Região | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Nome civil completo | ⚠️ = nome parlamentar | ✅ | ⚠️ = parlamentar | ✅ | ⚠️ = parlamentar | ⚠️ = parlamentar | ✅ | ✅ | ⚠️ = parlamentar | ⚠️ = parlamentar |
| Idade / nascimento / naturalidade | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Biografia | ⚠️ texto-modelo | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ |
| Mandatos com datas | ⬜ 1 mandato, sem início/fim | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Bens/patrimônio (TSE) | ⬜ `unavailable` | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Doações recebidas | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Votações (seção + `/votos`) | ⬜ + HTTP 500 | ⬜ + 500 | ⬜ + 500 | ⬜ + 500 | ⬜ + 500 | ⬜ + 500 | ⬜ + 500 | ⬜ + 500 | ⬜ + 500 | ⬜ + 500 |
| Presença em plenário | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Gastos/verba + evidências | ⬜ `available:false` | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Remuneração | ⬜ (campo inexistente no perfil) | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Empresas/contratos/processos | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |
| Alertas judiciais (`/alertas`) | ✅ `[]` | ✅ `[]` | ✅ `[]` | ✅ `[]` | ✅ `[]` | ✅ `[]` | ✅ `[]` | ✅ `[]` | ✅ `[]` | ✅ `[]` |
| Notícias | ⬜ 0 | ⬜ 0 | ⬜ 0 | ⬜ 0 | ⬜ 0 | ⬜ 0 | ⬜ 0 | ⬜ 0 | ⬜ 0 | ⬜ 0 |
| Redes sociais reais | ⚠️ e-mail+ficha | ⚠️ e-mail+ficha | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ |
| Score | ⚠️ 0 / indefinido | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ |
| Fonte + data | ✅ Câmara, 12/12/2026 | ✅ Senado (`http://`) | ✅ | ✅ (`http://`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

Evidências resumidas (endpoint → campo → valor):

- Detalhe de todos: `resumo: ""`, `partidoNome: null`, `regiao: null`,
  `detalhe.idade/dataNascimento: null`,
  `naturalidade: "Nao informada na base integrada"`,
  `mandatos: [{titulo, casa, estado, inicio: null, fim: null, status: "em_exercicio"}]`
  (um único mandato, sem histórico), 8 `camposEstruturados`,
  `dossieMeta.completudePercentual: 70` (7/10 campos básicos) — número que
  convive com `coverage_score: 12.29` e 10/35 campos no `/score`: três
  "completudes" diferentes para o mesmo perfil.
- Biografia é texto-modelo idêntico trocando nome/partido/casa
  ("X aparece na base integrada como Deputado Federal pelo PL…") em
  `sumarioIA` e na seção `historico` (1 item). Nada sobre Hugo Motta ser
  presidente da Câmara, Alcolumbre presidente do Senado, Lira ex-presidente,
  Mourão ex-vice-presidente, Moro ex-ministro/juiz, Gleisi/Marina ministras.
- Nome civil: senadores vêm completos (ex.: "David Samuel Alcolumbre
  Tobelem", "Sergio Fernando Moro"); deputados repetem o nome parlamentar
  em `nomeCompleto` — conferência pontual: Hugo Motta é Hugo Motta
  Wanderley da Nóbrega, nascido em 11/09/1989 em João Pessoa/PB, dado que a
  API da Câmara (fonte do perfil) publica e a base não importou.
- `redesSociais` = `[{label:"Email publico", url:"mailto:…"},
  {label:"Ficha publica", url:"https://dadosabertos.camara.leg.br/…"}]`
  (senadores: página do Senado em `http://`). Não há rede social de verdade
  em nenhum dos 10, nem mesmo dos parlamentares mais seguidos do país.
- Score: lista traz `scoreRisco: 0, nivelRisco: "indefinido"`; `/score`
  traz `score_final: 0`, `score_band: "baixa"`, `coverage_score: 12.29`,
  `fields_with_data: 10/35`, cap por cobertura. No perfil o card de score
  está desligado (`SHOW_PUBLIC_LEGITIMACY_INDEX = false`), então o usuário
  não vê score — mas também não vê explicação da ausência.
- Datas: `atualizadoEm` de todos = 12/12/2026 (sync do dia) — fresco, mas
  é data de sincronização do esqueleto, não de conferência dos campos
  vazios. `fonteUrl` de deputado é a URL JSON da API de dados abertos, não
  a página humana; a do senador é `http://` (sem TLS).
- Plausibilidade do que existe: cargo, sigla, UF e foto dos 10 conferem
  com a casa de origem e são plausíveis para dez/2026. O problema não é
  valor errado nesses campos básicos — é tudo o que falta ao redor e os
  rótulos crus/placeholders exibidos como dado.

## 5. Correções priorizadas

### (a) Bug de exibição/mapeamento — corrigível no código (feito nesta frente)

Em `client/pages/PoliticoProfile.tsx` (+ `PoliticoProfile.spec.tsx`, 6 testes):

1. Códigos crus na tela: `camara`/`senado` no cabeçalho e na síntese,
   `em_exercicio` em situação eleitoral, mandato, itens de seção e
   carreira — agora via `labelCasa`/`humanizeLabel` de `client/lib/format`.
2. "Dossie ativo" fixo para qualquer perfil → situação real
   (`statusAtual` humanizado) ou "Situação não informada".
3. Placeholder com/sem acento ("Nao informado na base integrada") era
   exibido como valor real → `isPendingValue` normaliza acentos e cobre
   "não divulgado/integrado", "dados não disponíveis".
4. Seção só com descrição real (filiação, histórico) era marcada "Em
   triagem / Dados ainda nao coletados" e escondia o conteúdo → descrição
   real conta como dado coletado.
5. "Redes sociais" mostrava `@dep.nome@camara.leg.br` (e-mail) e a ficha
   oficial como se fossem redes, sem link → filtra `mailto:` e domínios
   oficiais; rede real vira link; sem rede real, mostra o estado vazio.
6. Região sempre "N/D" apesar da UF conhecida → deriva da UF (geografia
   fixa). Idade "N/D" mesmo com data de nascimento → deriva da data.
   Data de nascimento crua (ISO) → formatada pt-BR.
7. Mandato sem datas virava "N/D ate atual" → "Período não informado".
8. `nomeCompleto` igual ao nome parlamentar era apresentado como nome
   civil → rotulado "(nome parlamentar; nome civil não integrado)".
9. `alert.tipo` nulo quebraria a aba Integridade → guarda com
   `humanizeLabel(alert.tipo, "Registro")`.

Pendente de código fora da minha área: `client/lib/politicians-client.ts`
expõe `fetchPoliticianInitial/Sections` para rotas que retornam 404 em
produção e não existem em `server/index.ts` — remover ou implementar.

### (b) Dado faltante/errado na base de produção — só corrige com importação pós-deploy

Para a frente de `server/routes/politicians.ts`/importadores, em ordem:

1. **Importar o Executivo e os ex-presidentes**: presidente, vice,
   ministros (com e sem mandato), governadores e ex-presidentes. Hoje os
   4 nomes mais relevantes do país não existem no site, e "Lula" resolve
   para outra pessoa com confiança 0,9 — corrigir também o resolver para
   não marcar correspondência parcial como `exata`.
2. **Completar o Senado**: 80 → 81 (PI com 2/3; Ciro Nogueira e Rodrigo
   Pacheco ausentes na busca) e corrigir a meta de cobertura para o total
   constitucional, não para o total importado.
3. **`/votos` HTTP 500 em produção** para todos: o código local já tem o
   adapter de votos nominais; falta deploy + importação (tabela/colunas)
   e monitoramento — a aba Votações do perfil hoje só mostra erro.
4. **Evidências** (`expenses`/`attendance`/`work`) `available: false` para
   2025 e 2026 nos 10: importar cota parlamentar/CEAPS, presença e
   ocupações, ou esconder o painel até haver dado.
5. **Campos básicos da casa de origem**: nome civil, data/local de
   nascimento, nome do partido, região, redes sociais reais, histórico de
   mandatos com datas e cargos de direção (presidência das casas,
   ministérios, vice-presidência) — tudo publicado por Câmara/Senado/TSE e
   hoje nulo/modelo. Distinguir **cargo em exercício × registro eleitoral**
   com data da fonte (ministro licenciado, suplente, afastado).
6. **TSE**: patrimônio declarado, doações, desempenho eleitoral, ID TSE e
   número de candidatura — hoje `unavailable`/nulos nos 10.
7. **Unificar as três completudes** (70% do `dossieMeta`, 12,29% de
   cobertura do score, checklist real ~33–43%) e não exibir score 0 como
   se fosse avaliação: sem cobertura mínima, o estado é "não calculado".
8. `fonteUrl` humana e HTTPS (senador hoje `http://`; deputado é JSON da
   API), `resumo` vazio e biografia-modelo substituídos por texto com
   fonte ou removidos.
9. **Busca sensível a acento** (ver §6): normalizar acentos na busca e no
   resolver dos dois lados; hoje "Rogério Marinho" retorna zero resultado.

## 6. Próximos 50

Mesmo critério do §1. Lista executável em `PROXIMOS_50` no script
(reservas em `RESERVAS`); checagem automatizada de completude rodada via
GET em 12/12/2026 — resultados na seção 7. Auditoria manual profunda dos
50 é a etapa seguinte.

| # | Nome | Motivo no critério | Slug | Cargo/UF | Checklist |
|---|---|---|---|---|---:|
| 1 | Sônia Guajajara | ministro(a) no ciclo 2023-2026, registro de deputada | `dep-220643-sonia-guajajara` | Deputado Federal/SP | 33% |
| 2 | Alexandre Padilha | manual | **ausente** | — | — |
| 3 | Alexandre Silveira | manual | **ausente** | — | — |
| 4 | Carlos Fávaro | ministro(a) no ciclo 2023-2026, registro de senador | `sen-6295-carlos-favaro` | Senador/MT | 43% |
| 5 | Camilo Santana | ministro(a) no ciclo 2023-2026, registro de senador | `sen-6336-camilo-santana` | Senador/CE | 43% |
| 6 | Renan Filho | ministro(a) no ciclo 2023-2026, registro de senador | `sen-5207-renan-filho` | Senador/AL | 43% |
| 7 | Silvio Costa Filho | ministro(a) no ciclo 2023-2026, registro de deputado | `dep-204425-silvio-costa-filho` | Deputado Federal/PE | 33% |
| 8 | Paulo Teixeira | ministro(a) no ciclo 2023-2026, registro de deputado | `dep-141488-paulo-teixeira` | Deputado Federal/SP | 33% |
| 9 | Luiz Marinho | manual | **ausente** | — | — |
| 10 | Macaé Evaristo | manual | **ausente** | — | — |
| 11 | Randolfe Rodrigues | senador, liderança do governo | `sen-5012-randolfe-rodrigues` | Senador/AP | 43% |
| 12 | Renan Calheiros | senador, ex-presidente do Senado | `sen-70-renan-calheiros` | Senador/AL | 43% |
| 13 | Omar Aziz | senador, ex-governador | `sen-5525-omar-aziz` | Senador/AM | 43% |
| 14 | Eduardo Braga | senador, ex-governador e ex-ministro | `sen-4994-eduardo-braga` | Senador/AM | 43% |
| 15 | Jaques Wagner | senador, ex-governador e ex-ministro | `sen-581-jaques-wagner` | Senador/BA | 38% |
| 16 | Humberto Costa | senador, ex-ministro | `sen-5008-humberto-costa` | Senador/PE | 43% |
| 17 | Paulo Paim | senador histórico | `sen-825-paulo-paim` | Senador/RS | 43% |
| 18 | Fabiano Contarato | senador de alta visibilidade | `sen-5953-fabiano-contarato` | Senador/ES | 38% |
| 19 | Alessandro Vieira | senador de alta visibilidade | `sen-5982-alessandro-vieira` | Senador/SE | 38% |
| 20 | Eliziane Gama | senadora de alta visibilidade | `sen-5718-eliziane-gama` | Senador/MA | 43% |
| 21 | Rogério Marinho | manual | `sen-4694-rogerio-marinho` | Senador/RN | 43% |
| 22 | Marcos Rogério | senador de alta visibilidade | `sen-5422-marcos-rogerio` | Senador/RO | 43% |
| 23 | Eduardo Girão | senador de alta visibilidade | `sen-5976-eduardo-girao` | Senador/CE | 43% |
| 24 | Jorge Seif | senador, ex-secretário nacional | `sen-6342-jorge-seif` | Senador/SC | 43% |
| 25 | Damares Alves | senadora, ex-ministra | `sen-6335-damares-alves` | Senador/DF | 43% |
| 26 | Magno Malta | senador de alta visibilidade | `sen-631-magno-malta` | Senador/ES | 43% |
| 27 | Romário | senador, ex-atleta de projeção nacional | `sen-5322-romario` | Senador/RJ | 43% |
| 28 | Astronauta Marcos Pontes | senador, ex-ministro | `sen-6009-astronauta-marcos-pontes` | Senador/SP | 43% |
| 29 | Mara Gabrilli | senadora de projeção nacional | `sen-5376-mara-gabrilli` | Senador/SP | 43% |
| 30 | Cleitinho | senador de alta visibilidade | `sen-6337-cleitinho` | Senador/MG | 43% |
| 31 | Lindbergh Farias | deputado, liderança partidária | `dep-74858-lindbergh-farias` | Deputado Federal/RJ | 33% |
| 32 | Sóstenes Cavalcante | deputado, liderança partidária | `dep-178947-sostenes-cavalcante` | Deputado Federal/RJ | 33% |
| 33 | Marcel van Hattem | deputado de alta visibilidade | `dep-156190-marcel-van-hattem` | Deputado Federal/RS | 33% |
| 34 | Kim Kataguiri | deputado de alta visibilidade | `dep-204536-kim-kataguiri` | Deputado Federal/SP | 33% |
| 35 | Tabata Amaral | deputada de alta visibilidade | `dep-204534-tabata-amaral` | Deputado Federal/SP | 33% |
| 36 | André Janones | deputado de alta visibilidade | `dep-204515-andre-janones` | Deputado Federal/MG | 33% |
| 37 | Talíria Petrone | deputada, liderança partidária | `dep-204464-taliria-petrone` | Deputado Federal/RJ | 33% |
| 38 | Sâmia Bomfim | deputada de alta visibilidade | `dep-204535-samia-bomfim` | Deputado Federal/SP | 33% |
| 39 | Glauber Braga | deputado de alta visibilidade | `dep-152605-glauber-braga` | Deputado Federal/RJ | 33% |
| 40 | Benedita da Silva | deputada histórica, ex-governadora | `dep-73701-benedita-da-silva` | Deputado Federal/RJ | 33% |
| 41 | Jandira Feghali | deputada histórica | `dep-74848-jandira-feghali` | Deputado Federal/RJ | 33% |
| 42 | Amom Mandel | deputado de alta visibilidade | `dep-220715-amom-mandel` | Deputado Federal/AM | 33% |
| 43 | Duda Salabert | deputada de alta visibilidade | `dep-220623-duda-salabert` | Deputado Federal/MG | 33% |
| 44 | Célia Xakriabá | deputada de projeção nacional | `dep-206018-celia-xakriaba` | Deputado Federal/MG | 33% |
| 45 | Carlos Jordy | deputado, liderança partidária | `dep-204460-carlos-jordy` | Deputado Federal/RJ | 33% |
| 46 | Gustavo Gayer | deputado de alta visibilidade | `dep-220568-gustavo-gayer` | Deputado Federal/GO | 33% |
| 47 | André Fernandes | deputado de alta visibilidade | `dep-220657-andre-fernandes` | Deputado Federal/CE | 33% |
| 48 | Maurício Marcon | manual | `dep-220550-mauricio-marcon` | Deputado Federal/RS | 33% |
| 49 | Gilvan da Federal | deputado de alta visibilidade | `dep-220526-gilvan-da-federal` | Deputado Federal/ES | 33% |
| 50 | Zé Trovão | deputado de alta visibilidade | `dep-220558-ze-trovao` | Deputado Federal/SC | 33% |

Reservas que entram pelos 4 ausentes (todos existem, checklist 33%, mesmo
esqueleto): Fernanda Melchionna (`dep-204407-fernanda-melchionna`),
Chico Alencar (`dep-74171-chico-alencar`), Orlando Silva
(`dep-178987-orlando-silva`), Alice Portugal (`dep-74057-alice-portugal`).

### Resultado da checagem automatizada (12/12/2026)

- **46 dos 50 existem; 4 ausentes**: Alexandre Padilha, Alexandre
  Silveira, Luiz Marinho e Macaé Evaristo — ministros do ciclo 2023–2026
  com mandato parlamentar, mas sem perfil na base (a cadeira aparece
  ocupada pelo suplente, sem vínculo com o titular licenciado). É o mesmo
  buraco do §2: quem está no Executivo some do site.
- **Busca sensível a acento**: "Rogério Marinho" e "Maurício Marcon"
  retornam `total: 0` porque o registro está sem acento ("Rogerio
  Marinho", `sen-4694-rogerio-marinho`). Usuário que digita o nome correto
  conclui que o político não existe. O script passou a tentar a forma sem
  acento antes de declarar ausência; a correção definitiva é na busca do
  server (normalizar acentos dos dois lados) — frente de
  `server/routes/politicians.ts`.
- **Uniformidade total do esqueleto**: os 46 têm foto 200, alertas `[]`,
  evidências de despesas `available: false`, `/votos` HTTP 500, score
  final 0 com cobertura 12,29%. Checklist: deputados 33% (22), senadores
  43% (19) ou 38% (3 — Jaques Wagner, Fabiano Contarato, Alessandro
  Vieira, cujo `nomeCompleto` repete o nome parlamentar). Nenhum dos 50
  tem patrimônio, doações, presença, gastos, votações, notícias ou redes
  sociais reais preenchidos.
- Piores casos, portanto, não são perfis individuais: são (1) os 4
  ministros ausentes, (2) a busca que esconde quem tem acento no nome e
  (3) os 25 deputados a 33% — incluindo líderes e os parlamentares mais
  visíveis do país, indistinguíveis de um perfil recém-importado.


## 7. Como repetir

```bash
node scripts/auditoria-politicos.mjs                 # 10 alvo + substitutos
node scripts/auditoria-politicos.mjs --grupo 50      # próximos 50
node scripts/auditoria-politicos.mjs --grupo todos --json /tmp/auditoria.json --md /tmp/auditoria.md
node scripts/auditoria-politicos.mjs --nomes "Nome Um,Nome Dois"
```

Só GET, sequencial com pausa de 350 ms, sem credencial; a saída resume
presença/ausência de campos sem despejar CPF/e-mail/JSON completo.
"Não encontrado" exige ausência de correspondência exata de nome na busca.
