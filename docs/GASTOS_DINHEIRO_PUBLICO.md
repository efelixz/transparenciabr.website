# Gastos com dinheiro público no perfil — metodologia das duas camadas

Rodada local de 2026-12-12. Sem commit/push/deploy, sem banco de produção.
Pedido: mostrar quanto Lula, Janja e os demais custaram ao dinheiro público,
incluindo o que a imprensa noticiou. Regra central: **busca/Google e
imprensa são descoberta, nunca fonte final de número**.

## Camada 1 — oficial (fato com fonte primária)

Taxonomia separada; **nunca somar categorias diferentes num total**:

| Categoria | O que é | Fonte primária |
|---|---|---|
| `remuneracao` | Subsídio/salário oficial do cargo | Decreto Legislativo nº 172/2022 (presidente, vice, ministros, parlamentares: R$ 46.366,19/mês desde fev/2025); Portal da Transparência (servidores) |
| `cota_parlamentar` | CEAP (Câmara), CEAPS (Senado) e equivalentes | Arquivos oficiais Câmara/Senado já importados (`politician_official_snapshots`) |
| `diarias_viagens` | Diárias, passagens e outros gastos de viagem oficial por pessoa | Portal da Transparência, download de dados de viagens (SCDP) |
| `cartao_corporativo` | CPGF por portador quando público | Portal da Transparência, download mensal do CPGF |
| `estrutura_gabinete` | Custo do órgão/gabinete/estrutura — **não é gasto pessoal** | CPGF por unidade gestora, despesas do órgão |
| `eventos_viagens_orgao` | Eventos/viagens custeados pelo órgão (comitiva, FAB etc.) | Órgão pagador; nunca atribuído à pessoa sem documento |

Cada valor exibido exige: período, categoria, órgão pagador, fonte oficial
com URL, data de coleta e limitação. Registro sem fonte oficial https é
rejeitado no código. Comparação entre pessoas só na mesma categoria e
período (deputado com deputado; presidente não é comparado a deputado como
se fosse igual). Custo por habitante só com população do mesmo ano.

### O que as fontes realmente entregam para Lula e Janja (amostra real)

Verificado em 2026-12-12 com downloads oficiais, sem gravar:

- **CPGF, extrato 2025-01** (`download-de-dados/cpgf/202501`): órgão
  superior Presidência da República com 878 linhas somando
  R$ 1.454.014,28 — das quais **768 linhas "Sigiloso" somando
  R$ 1.432.581,39 (98,5%)**. Portador Lula ou Janja: **0 linhas**. Ou seja:
  o cartão da Presidência é quase todo sigiloso na fonte e o restante é
  estrutura (Secretaria de Administração, GSI, ABIN, Vice-Presidência),
  não gasto pessoal do presidente ou da primeira-dama. O sigilo aparece no
  perfil como lacuna com o valor agregado que a própria fonte publica,
  sem detalhe inventado.
- **Viagens SCDP 2025** (`download-de-dados/viagens/2025`): Lula com
  **2 registros** (Roma e Jacarta/Kuala Lumpur), diárias e passagens
  R$ 0,00, outros gastos R$ 3.004,65. Janja por nome completo
  ("Rosângela Lula da Silva"): **0 registros** — mas há 7 registros de
  "ROSANGELA DA SILVA" (líquido R$ 100.434,19), 5 pela Presidência em
  destinos da agenda da primeira-dama e 1 homônima professora da UNIFAL
  no mesmo arquivo. Sem vínculo de identidade verificado (ex.: cruzamento
  com a agenda oficial do Planalto), esses registros **não são atribuídos**
  à Janja: ficam como candidata relatada no dry-run. Viagem
  presidencial é majoritariamente estrutura/comitiva/FAB, não diária
  pessoal — ausência no SCDP não significa custo zero da viagem.
- **Remuneração**: subsídio do presidente é o do Decreto Legislativo
  nº 172/2022. Primeira-dama não é cargo remunerado previsto: função
  institucional não eletiva (ver CARGOS_EXECUTIVO.md); despesas da agenda
  oficial são estrutura da Presidência, rotuladas como tal, nunca como
  "salário" ou gasto pessoal dela.
- **API do Portal da Transparência** exige chave (`401` sem chave): os
  downloads abertos são o caminho sem segredo; chave, se um dia houver,
  entra como decisão de Jefferson, nunca embutida no código.

Gasto público não é irregularidade por si só; a seção informa custo e
fonte, sem acusar.

## Camada 2 — imprensa (alegação rotulada)

Seção separada no perfil, "O que a imprensa noticiou", depois do oficial:

- Selo claro de **fonte não oficial — alegação, não fato confirmado** e
  presunção de inocência visível. Investigação noticiada não é condenação.
- Cada item: veículo, data, link, manchete/resumo fiel, tipo de alegação
  (custo alegado, investigação, denúncia, processo, decisão), valor
  alegado com período e cobertura quando a matéria disser, status
  processual quando a fonte disser e contraditório quando a matéria trouxer.
- **Nunca somar** valor de notícia com valor oficial, nem valores entre
  notícias.
- **Deduplicação**: republicação/sindicação da mesma agência conta como
  1 origem independente; a tela mostra origens independentes e nº de
  republicações. 20 cópias não são 20 confirmações.
- **Divergência explícita**: notícia que diverge do dado oficial ou de
  outra notícia mostra os dois lados rotulados, sem escolher vencedor sem
  documento primário.
- **Promoção**: item de imprensa só vira fato/dossiê confirmado com
  documento primário e pelo gate editorial existente
  (DOSSIES_BANCO_MASTER_INSS.md).
- Coleta reutiliza o monitoramento existente (`politician_news`); nenhuma
  matéria ou valor é inventado.

## Implementação local

- Contrato: `shared/public-spending.ts`.
- Coletores/parsers e agregação: `server/postgres/publicSpending.ts`;
  CLI `pnpm db:pg:import:gastos-publicos` (`--dry-run` não grava).
- Tabela `politician_public_spending` (schema.sql) e rota
  `GET /api/politicos/:slug/gastos-publicos`.
- Camada imprensa: `server/press/pressLayer.ts` (classificação, valor
  alegado conservador, deduplicação, divergência, não-soma).
- UI: `client/components/GastosPublicos.tsx` no perfil, categorias
  separadas, lacunas visíveis, imprensa separada com filtros por tipo.

## Pós-deploy (ordem)

1. `pnpm db:pg:migrate`
2. `pnpm db:pg:import:gastos-publicos -- --dry-run` conferindo Lula/Janja
3. Importação dos meses/anos desejados (CPGF mensal, viagens anual)
4. Conferir perfis de Lula, Janja, um ministro, um deputado e um senador:
   categorias separadas, sigilo como lacuna, imprensa rotulada.

## Decisões de Jefferson

1. Chave da API do Portal da Transparência (cadastro gratuito na CGU) ou
   seguir só com downloads abertos?
2. Janela histórica inicial de CPGF/viagens (ex.: desde 2023) — volume e
   tempo de importação crescem com a janela.
3. Governadores: fontes estaduais são heterogêneas; começar por quais UFs?
