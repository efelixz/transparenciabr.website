# Camada local — piloto São Paulo/SP

Camada reutilizável por UF/município que liga o que já existe no portal:
políticos/cargos da UF (e do município quando a base traz vínculo explícito),
contratos locais do PNCP, radar regional e população oficial do IBGE.
O piloto é São Paulo/SP; trocar o piloto ou abrir outra cidade não exige
código novo, só recorte (`?state=UF&city=Município`) e cobertura de dados.

Princípios (os mesmos de `docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md`): não
inventar dado, mostrar fonte/período/limitação, lacuna honesta em vez de
placeholder, comparação só com base comparável, valor citado por usuário é
exemplo a verificar — nunca fato sem contrato e fonte. Um gasto chamativo
(ex.: enfeites de fim de ano) só entra com órgão, contrato/licitação,
fornecedor, finalidade declarada, duração e custo por habitante com
população do período; o site não chama gasto de inútil como fato.

## Implementado nesta rodada

| Peça | Onde | Como funciona |
|---|---|---|
| Recorte reutilizável + piloto | `client/lib/localidade.ts` | `LOCALIDADE_PILOTO` (SP, São Paulo, IBGE 3550308) é o padrão só quando a URL não traz recorte. Qualquer UF/município usa os mesmos tipos/funções. |
| População municipal IBGE | `client/lib/localidade.ts` | API de Agregados, agregado 6579, variável 9324 ("População residente estimada"): `GET https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/-15/variaveis/9324?localidades=N6[<codigo-ibge>]`. Sem chave; domínio já liberado no CSP. Parse descarta valores não numéricos (`...`, `-`) sem virar zero. |
| Custo por habitante | `client/lib/localidade.ts` + `client/components/ComoIssoTeAfeta.tsx` | Só com população oficial do **mesmo ano** do fato. Estados: `ok` (com fórmula valor ÷ habitantes, ano e fonte), `sem-valor`, `sem-municipio-identificado`, `sem-populacao-do-periodo` (lista os anos disponíveis). Nunca usa ano vizinho. A série do IBGE tem lacunas reais (anos de Censo sem estimativa), então a lacuna vai aparecer — é o comportamento correto. |
| Radar regional | `client/pages/RadarRegional.tsx` | Abre no piloto sem parâmetros; seletores de UF/município (IBGE Localidades); contratos do recorte com soma de valores publicados e nº sem valor; cargos da UF e, quando `jurisdictionName` casa com o município, lista filtrada do município (sem vínculo na base, diz que é lacuna da base, não ausência de representantes); população oficial do município; card de estado real do que falta (ANP, transporte, índices) com próximo passo, sem promessa de índice. Indicadores linkados são rotulados como nacionais (`/economia`). |
| Contratos: filtros e cobertura | `server/routes/contracts.ts` + `client/pages/Contratos.tsx` | Filtros novos: período de publicação (`dateFrom`/`dateTo`), faixa de valor (`minValue`/`maxValue`, só contratos com valor; sem valor não é zero), ordenação por whitelist (`publicacao-desc/asc`, `valor-desc/asc`, nulos por último). Resposta ganha `coverage.total`, `summary` do recorte (início/fim, com/sem valor, soma dos publicados) e `history` por ano de publicação; a página mostra histórico acumulado com aviso de que ano fraco pode ser cobertura curta de importação. Filtros vivem na URL (link do radar continua funcionando). Com recorte UF+município, a página casa o município com o código IBGE (nome normalizado dentro da UF, casamento único) e calcula custo por habitante por contrato. |
| ANP: núcleo do adaptador | `server/local/anpPrecos.ts` | Parse do CSV oficial da SHPC (16 colunas, `;`, BOM, decimal com vírgula, `dd/mm/aaaa`) + agregação por UF/município/produto/unidade/semana (média, mínimo, máximo, nº de coletas da amostra). Cabeçalho inesperado = erro, não adivinhação. Testado com fixture sintética no formato da fonte. **Não** está ligado a importador, banco, rota ou UI ainda — ver especificação abaixo. |
| Comparações | `client/lib/localidade.ts` | `saoComparaveis`: mesmo indicador, unidade, período e fonte/metodologia. Fora disso a UI mostra lacuna, não ranking. |

Testes: `client/lib/localidade.spec.ts`, `server/local/anpPrecos.spec.ts`,
acréscimos em `client/components/ComoIssoTeAfeta.spec.tsx`,
`client/pages/RadarRegional.spec.tsx` e `server/routes/contracts.spec.ts`.

## Especificado, ainda não implementado

### 1. Gasolina/combustível ANP por município (importador + rota + UI)

Fonte pública acessível, mas **sem API consultável**: CSVs estáticos da
Série Histórica de Preços de Combustíveis (SHPC), página oficial
`https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/serie-historica-de-precos-de-combustiveis`.
Arquivos das últimas 4 semanas (janela móvel, atualização semanal; o de
gasolina/etanol tem dezenas de milhares de linhas — proibido baixar no
caminho de uma requisição):

- `https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-gasolina-etanol.csv`
- `https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-diesel-gnv.csv`
- `https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-glp.csv`

Histórico fechado: arquivos mensais/semestrais na mesma página (nomes mudam
por era; o importador deve descobrir pela página ou por padrão com fallback
registrado, nunca assumir silenciosamente).

Campos (16 colunas): `Regiao - Sigla`, `Estado - Sigla`, `Municipio` (nome em
maiúsculas, em geral sem acento, **sem código IBGE**), `Revenda`,
`CNPJ da Revenda`, endereço, `Produto` (GASOLINA, GASOLINA ADITIVADA, ETANOL,
DIESEL, DIESEL S10, GNV, GLP), `Data da Coleta`, `Valor de Venda`,
`Valor de Compra` (vazio nos arquivos recentes), `Unidade de Medida`
(R$/litro, R$/m³, R$/13 kg), `Bandeira`.

Ordem de implementação:

1. Importador agendado semanal (worker) usando `parseAnpCsv` +
   `agregarAnpPorMunicipio`; guardar arquivo bruto ou hash + data de coleta
   para auditoria; registrar linhas descartadas.
2. Casamento município ANP → código IBGE por nome normalizado dentro da UF
   (mesma regra dos contratos); não casados vão para relatório, não para a
   UI. Homônimos na mesma UF não existem no IBGE, mas grafia divergente
   existe: manter tabela de aliases revisada manualmente.
3. Tabela agregada (UF, código IBGE, produto, unidade, semana, coletas,
   média/mín/máx, primeira/última coleta, coletado em) com upsert por chave;
   histórico vem dos arquivos mensais, não da janela de 4 semanas.
4. Rota `GET /api/local/combustivel?state=&city=&produto=` retornando série
   semanal do município + estado/nacional **só** se agregados com a mesma
   metodologia e semana (`saoComparaveis`).
5. UI no radar e no "Como isso te afeta?": preço médio da amostra com nº de
   coletas, semana, fonte; decomposição em produto/impostos/distribuição/
   revenda só com fonte própria (ANP/SEFAZ/Confaz) — o CSV de revenda
   sozinho não decompõe. Impacto por perfil (motorista, entregador etc.) só
   com premissas visíveis (km/mês, consumo) e cálculo mostrado, separando
   efeito direto de repasse provável.

Limitações a exibir: pesquisa por amostra de revendas (não é censo nem média
de todos os postos), município pode ficar fora da amostra numa semana,
unidades diferentes não se comparam.

### 2. Transporte público municipal

Não há fonte pública única nacional. Para o piloto (São Paulo/SP), mapear
nesta ordem, validando acesso e licença antes de codar:

1. **SPTrans**: tarifa vigente e histórico de reajustes (páginas oficiais e
   Diário Oficial do Município para o ato que fixa a tarifa); GTFS estático
   de linhas/horários; API Olho Vivo (tempo real) exige cadastro/token —
   tratar como credencial de servidor, nunca no cliente.
2. **Contratos de concessão e subsídio**: PNCP (já integrado, filtrar órgão
   gestor) + portal de transparência municipal e SICONFI (função transporte
   no RREO municipal) para custo/subsídio; custo por passageiro só com
   passageiros transportados oficiais do mesmo período.
3. **Qualidade**: frequência/cumprimento só com dado do órgão gestor
   (índices de qualidade publicados), não inferir de GTFS programado como se
   fosse realizado.

Modelo mínimo por município: tarifa, data e ato de vigência, subsídio do
período, passageiros do período, custo por passageiro (com fórmula),
concessionárias e contratos ligados, fonte e data de coleta de cada campo.
Sem esses campos, a seção mostra lacuna e próximo passo — como o radar faz
hoje. Para outras cidades, o adaptador é por órgão gestor; a estrutura de
exibição e as regras de comparação são as mesmas.

### 3. Expansão para outras cidades/UFs

1. Recorte já funciona para qualquer UF/município; o que limita é cobertura:
   contratos dependem da importação PNCP, cargos municipais dependem do
   vínculo `jurisdictionName`/eleitos municipais TSE ligados por código IBGE.
2. Comparação entre cidades semelhantes só com indicador, unidade, período e
   fonte iguais (`saoComparaveis`), mostrando também média estadual/nacional
   apenas quando agregadas com a mesma metodologia.
3. Índices compostos (integridade, risco fiscal) continuam fora até haver
   metodologia publicada com fórmula, fontes, período e limitação.

## Pendências conhecidas desta camada

- Custo por habitante de contrato usa o ano de **publicação** no PNCP como
  período; se o contrato tiver vigência longa, o ideal futuro é ratear por
  ano de vigência com população de cada ano — não fazer sem datas de
  vigência confiáveis na importação.
- Município do contrato casa por nome dentro da UF; contrato sem município
  ou com nome que não casa fica sem custo por habitante (lacuna exibida).
- População é estimativa IBGE, não Censo; a UI diz isso e mostra o ano.
