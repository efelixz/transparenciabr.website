# Combustível ANP por município — importador, rota e UI

Implementa a seção 1 de `docs/CAMADA_LOCAL.md` (gasolina/combustível ANP),
sem tocar `server/index.ts`, `shared/api.ts`, `RadarRegional.tsx` nem
`CAMADA_LOCAL.md`: a ligação final é do coordenador (checklist no fim).

## Fato / inferência / hipótese

**Fato (verificado em 2026-12-12, leitura leve — HEAD e GET com `Range` de
1–2 KB, amostra em `/tmp`, nenhum arquivo inteiro baixado):**

- Os 3 CSVs das últimas 4 semanas respondem `GET` com `text/csv` e o
  cabeçalho de 16 colunas esperado por `parseAnpCsv` (BOM, `;`, decimal com
  vírgula, `Valor de Compra` vazio). Tamanhos então: gasolina/etanol
  7.878.654 bytes, diesel/GNV 3.528.769, GLP 2.189.749. Primeira coleta
  amostral: 16–17/11/2026.
- `HEAD` nesses arquivos responde **403**; `GET` com User-Agent honesto
  (`TransparenciaBR/1.0 (+https://transparenciabr.website)`) responde normal.
  Por isso o importador só usa GET e não tenta checar frescor via HEAD.
- A página da SHPC lista arquivos mensais fechados com nomes irregulares por
  era (ex. em 2026: `.../shpc/dsan/2026/11-gasolina-etanol.csv`, mas também
  `02-cados-abertos-preco-gasolina-etanol.csv` e arquivos de abril sem
  `.csv`). Nome mensal **não** é padrão confiável: histórico exige descoberta
  pela página, nunca chute de URL.
- IBGE Localidades (`/estados/{UF}/municipios`) responde 200 sem chave e é o
  mesmo endpoint que o radar já usa.
- Validação em memória (sem banco) com o arquivo real de gasolina/etanol
  baixado para `/tmp` em 2026-12-12: 45.495 linhas válidas, 557 descartadas
  pelo parse, 4.683 agregados município/produto/semana (semanas de
  16/11 a 07/12/2026, 27 UFs), 4.671 casados com o IBGE por nome normalizado.
  Único nome não casado: `SANTANA DO LIVRAMENTO` (RS, 12 agregados) — o IBGE
  grafa `Sant'Ana do Livramento` (4317103); alias revisado semeado no schema
  com essa evidência. Exemplo do piloto: São Paulo/SP, gasolina, semana de
  07/12/2026 — 210 coletas, média R$ 6,3791, mín R$ 5,49, máx R$ 8,97
  (valor daquela coleta/importação em memória, não dado publicado no site).

**Inferência:** média municipal é média da amostra de revendas coletada na
semana (com nº de coletas), e estado/Brasil são a mesma média ponderada pelas
coletas na mesma semana/produto/unidade. Impacto por perfil é aritmética
sobre premissas editáveis (km/mês, km/l), rotulada como inferência.

**Hipótese (não afirmada como fato):** horário do cron semanal (terça 06:30
America/Sao_Paulo) é escolha operacional; premissas padrão dos perfis
(1.000 km/mês carro, 4.000 entregador, 1.200 moto) são exemplos editáveis,
não médias oficiais. Repasse do combustível a frete/alimentos **não** é
estimado: sem fonte, fica fora.

## Peças entregues

| Peça | Onde |
|---|---|
| Parse + agregação (já existia) | `server/local/anpPrecos.ts` (`parseAnpCsv`, `agregarAnpPorMunicipio`) |
| Casamento município → IBGE | `server/local/combustivelCasamento.ts` — nome normalizado dentro da UF, casamento único; ambíguo/sem correspondência/UF sem lista vão para o relatório, nunca para a UI; alias só manual e validado contra a lista da UF |
| Schema próprio | `server/local/combustivelSchema.sql` (+ espelho embutido `combustivelSchema.ts`, com teste anti-divergência). Tabelas: `anp_combustivel_municipio_semana` (PK `municipio_ibge_id, produto, unidade, semana_inicio`), `anp_combustivel_importacao` (auditoria: SHA-256 do bruto, bytes, lidas/descartadas, casados, `nao_casados` JSONB, status), `anp_municipio_alias` (revisão manual, com nota obrigatória) |
| Repositório/upsert | `server/local/combustivelRepositorio.ts` — `garantirSchema`, `listarAliases`, `gravarAgregados` (upsert `ON CONFLICT` na PK), `registrarImportacao`, `consultarCidade` (série + comparação estado/nacional mesma semana/produto/unidade ponderada por coletas + cobertura) |
| Importador agendável | `server/local/combustivelImportador.ts` — `importarArquivoAnp(url)`, `importarUltimasQuatroSemanasAnp()` (3 arquivos em sequência; um falhar não derruba os outros), `agendarImportacaoCombustivelAnp()` (node-cron, sem sobreposição; env `ANP_IMPORT_ENABLED`, `ANP_IMPORT_CRON`, `ANP_IMPORT_TIMEZONE`) e CLI manual |
| Rota exportável | `server/local/combustivelRota.ts` — `handleCombustivelCidade` (+ fábrica `criarHandleCombustivelCidade` p/ teste) |
| UI | `client/components/CombustivelCidade.tsx` — apresentação pura + `combustivelCidadeUrl()`; tipos espelham a resposta da rota |
| Testes | `server/local/combustivel{Casamento,Importador,Rota,Schema}.spec.ts`, `client/components/CombustivelCidade.spec.tsx` (+ `anpPrecos.spec.ts` existente) |

Uso manual do importador (banco local/staging, nunca produção sem aprovação):

```bash
npx tsx server/local/combustivelImportador.ts            # 3 arquivos, últimas 4 semanas
npx tsx server/local/combustivelImportador.ts <url-csv>  # um arquivo (ex.: mensal descoberto na página)
```

## Contrato da rota

`GET /api/local/combustivel?state=SP&city=São Paulo&produto=GASOLINA&semanas=12`
ou `?ibgeId=3550308&produto=GASOLINA` (`produto` padrão `GASOLINA`, whitelist
da SHPC; `semanas` 1–52, padrão 12). Filtro inválido = 400. Caso contrário
sempre 200 com `status` explícito, para a UI mostrar lacuna honesta:

- `ok` — `municipio`, `unidade`, `serie[]` (semana mais recente primeiro:
  `semanaInicio`, `coletas`, `precoMedio/Minimo/Maximo`, `primeira/ultimaColeta`,
  `arquivoUrl`, `coletadoEm`), `comparacao` (estado/nacional da mesma semana),
  `cobertura`, `decomposicao`, `limitacoes`, `fonte`.
- `municipio-sem-coleta` — há cobertura importada do produto, mas o município
  não está na amostra; `cobertura` diz semana mais recente e nº de municípios.
- `sem-dados` — nada importado ainda para o produto.
- `indisponivel` — tabela ainda não criada neste ambiente (42P01 tratado).

`decomposicao` hoje é sempre `{status:"indisponivel", motivo}`: o CSV de
revenda traz preço final e **não** decompõe produto/impostos/distribuição/
margem. Só muda com fonte própria verificável (ANP/SEFAZ/Confaz) do mesmo
período integrada — não estimar fatias.

## Componente

```tsx
import CombustivelCidade, { combustivelCidadeUrl } from "@/components/CombustivelCidade";
// página busca (useQuery como os outros cards do radar) e passa:
<CombustivelCidade dados={query.data} carregando={query.isPending} erro={query.isError} recorteLabel={`${city} · ${state}`} />
```

Mostra: preço médio da amostra + nº de coletas + semana (com datas das
coletas) + mín/máx, comparação estado/Brasil da mesma semana, tabela das
semanas importadas, decomposição como lacuna, impacto por perfil (só
`R$ / litro`; premissas visíveis/editáveis, cálculo e delta vs. semana
anterior mostrados, repasse rotulado hipótese sem fonte), limitações e fonte
com link p/ página da ANP e p/ arquivo CSV. Estados carregando/erro/sem
município/fora da amostra/sem-dados não exibem preço nenhum.

## Limitações e pendências conhecidas

- **Histórico** anterior às últimas 4 semanas não é importado ainda: exige
  descobrir os arquivos mensais na página da SHPC (nomes irregulares, ver
  fato acima) e rodar o CLI/importador por arquivo. O upsert já suporta
  semanas antigas; falta a descoberta + backfill aprovado.
- **Não casados**: grafia ANP divergente só entra via linha manual em
  `anp_municipio_alias` (com nota). O relatório fica em
  `anp_combustivel_importacao.nao_casados` de cada rodada — revisar após a
  primeira importação real e decidir aliases com evidência.
- Upsert é linha a linha (milhares de agregados/semana): suficiente para
  rodada semanal; se o backfill histórico ficar lento, agrupar em lotes.
- `normalizarNomeMunicipio` (server) duplica `normalizarNomeLocal` (client)
  porque cliente não importa de `server/`; mudar uma exige mudar a outra.
  Tipos da resposta duplicados rota/componente pelo mesmo motivo — promover
  para `shared/api.ts` na integração, se o coordenador quiser.
- Schema **não** entra em `server/postgres/schema.sql` por esta frente: quem
  aplica é `garantirSchema()` no importador. Se o coordenador preferir
  migração única, colar o conteúdo de `combustivelSchema.sql` em
  `schema.sql` (idempotente) e manter o arquivo como referência.

## Checklist de integração (coordenador)

1. `server/index.ts`: `import { handleCombustivelCidade } from "./local/combustivelRota";`
   e `app.get("/api/local/combustivel", handleCombustivelCidade);` (perto de
   `/api/contratos`). Sem CSP novo: a chamada é same-origin; links externos
   são só `<a href>` para gov.br.
2. `server/worker.ts`: `import { agendarImportacaoCombustivelAnp } from "./local/combustivelImportador";`,
   chamar na subida e `stop()` no shutdown, junto do auto-sync. Conferir env
   `ANP_IMPORT_*` no `.env.example` se quiser documentar.
3. `client/pages/RadarRegional.tsx`: `useQuery` com
   `combustivelCidadeUrl({ ibgeId: selectedCity?.id, state, city })`
   (habilitar só com município selecionado), renderizar
   `<CombustivelCidade ... />` e atualizar o card "o que ainda não está
   integrado" (ANP sai da lista; transporte/índices continuam).
4. Primeira importação em staging/local (`npx tsx server/local/combustivelImportador.ts`),
   conferir `anp_combustivel_importacao` (descartadas, não casados) e só então
   decidir aliases/backfill histórico. Produção só com aprovação específica.
