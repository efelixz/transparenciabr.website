# Rodada 1 de 4 — 20 melhorias (itens 1–5)

Escopo desta frente (concorrência com outras rodadas): **só arquivos novos** em
`server/rodada1/**`, `client/components/rodada1/**`, `scripts/rodada1-*` e este doc.
Nenhum arquivo compartilhado foi editado (App.tsx, server/index.ts, package.json,
PoliticoProfile, schema.sql etc.). O coordenador integra com as instruções de cada item.

Regras seguidas: sem commit/push/deploy, sem banco de produção/segredos, sem dado
inventado, fato só de fonte oficial, notícia fora desta camada, lacuna explícita
sempre que a fonte não entrega.

## Arquivos entregues

| Área | Arquivos |
|---|---|
| Staging | `scripts/rodada1-staging.mjs`, `server/rodada1/staging.spec.ts` |
| Presença/agenda | `server/rodada1/presencaAgenda.ts` (+ spec), `client/components/rodada1/PresencaAgenda.tsx` |
| Emendas | `server/rodada1/emendas.ts` (+ spec), `client/components/rodada1/EmendasDestino.tsx` |
| Patrimônio | `server/rodada1/patrimonio.ts` (+ spec), `client/components/rodada1/PatrimonioEvolucao.tsx` |
| Financiamento | `server/rodada1/financiamento.ts` (+ spec), `client/components/rodada1/QuemFinancia.tsx` |
| Rotas/barrels | `server/rodada1/routes.ts` (+ spec), `server/rodada1/index.ts`, `client/components/rodada1/{index.ts,comum.tsx,rodada1.spec.tsx}` |

Testes desta frente (só os arquivos novos, não a suíte inteira):

```bash
./node_modules/.bin/vitest run server/rodada1 client/components/rodada1
# Resultado em 2026-12-12: 7 arquivos, 43 testes, todos passando
# (1ª rodada 42/43; a falha era asserção do teste anti-vazamento, corrigida e reexecutada verde)
```

Envelope único das rotas: `{ status: "ok"|"parcial"|"lacuna", fonte, coletadoEm, lacunas[], dados }`.
Sem loader injetado, patrimônio/financiamento/Senado respondem **200 com lacuna
explícita** — nunca dado inventado, nunca 500.

Integração mínima (coordenador, em `server/index.ts`):

```ts
import { registerRodada1Routes } from "./rodada1/routes";
registerRodada1Routes(app, {
  carregarPatrimonio,      // item 4, ver abaixo
  carregarFinanciamento,   // item 5, ver abaixo
  // opcionais: carregarPresencaSenado, vinculosVerificados, indiceInflacao
});
```

Componentes (coordenador, onde fizer sentido no perfil/páginas):
`import { PresencaAgenda, EmendasDestino, PatrimonioEvolucao, QuemFinancia } from "@/components/rodada1";`
— cada um recebe `dados` do envelope da rota correspondente.

---

## Item 1 — Staging completo local PostgreSQL + Redis reais

**Entregue:** `scripts/rodada1-staging.mjs` (`check|up|smoke|down|purge`).

- Detecta, nesta ordem: docker/podman → binários `initdb`+`postgres`+`redis-server`
  → bloqueio explícito. **Não instala nada.**
- Container: gera compose próprio (postgres:17 + redis:7-alpine, mesmas imagens do
  `docker-compose.yml` do repo) fora do repo, em `os.tmpdir()/transparenciabr-rodada1-staging`,
  portas loopback isoladas **55432/56379**, projeto `transparenciabr-rodada1`,
  healthchecks `pg_isready`/PING.
- Credenciais locais descartáveis geradas com `crypto.randomBytes`, arquivo
  `.env.staging` **0600 fora do repo**; senhas nunca impressas (URLs redigidas).
  O script **ignora** `DATABASE_URL`/`POSTGRES_URL`/`REDIS_URL` do ambiente do
  chamador e os remove do ambiente da migração — impossível apontar para produção.
- `up` sobe serviços, espera health, roda a migração real do repo
  (`node_modules/.bin/tsx server/postgres/migrate.ts` com `POSTGRES_URL` do staging),
  e faz smoke com os clientes reais `pg`/`redis`: nº de tabelas, nº de políticos,
  tabela de probe, PING + SET/GET/DEL.
- `--sample-official`: busca 1 deputado real da Câmara Dados Abertos e guarda o JSON
  cru só na tabela de probe do staging (não vira político, não toca produção).
- `down` para mantendo dados locais; `purge` apaga volumes e o diretório descartável.

**Avaliação de pacotes embarcados npm:** nenhum presente no `node_modules`
(`@electric-sql/pglite`, `pg-mem`, `embedded-postgres`, `redis-memory-server` ausentes;
só os clientes `pg` e `redis`). Decisão: **não usar** — `pg-mem` não é PostgreSQL real
(não valida schema/migração de verdade) e baixar binário de banco via npm sem revisão
é risco de supply-chain. Staging de verdade = container ou binário do sistema.

**Evidência real neste ambiente (2026-12-12, Ubuntu 24.04, Node v24.22.1):**

```bash
$ node scripts/rodada1-staging.mjs check   # exit 0
{ "ferramentas": { "docker": null, "podman": null, "postgres": null, "initdb": null,
  "pg_ctl": null, "psql": null, "redis-server": null, "redis-cli": null },
  "embarcados": [], "clientes": ["pg", "redis"], "modo": "bloqueado" }
BLOQUEIO: sem docker/podman e sem binários postgres+redis neste ambiente. ...

$ node scripts/rodada1-staging.mjs up --sample-official   # exit 2
BLOQUEIO EXATO: `docker`/`podman` ausentes e binários `initdb`/`postgres`/`redis-server`
ausentes no PATH. Nada foi subido, nenhum pacote foi instalado e nenhum banco foi tocado.
```

Ou seja: **o staging não subiu aqui** porque a VM não tem Docker nem PostgreSQL/Redis.
Não foi fingido com banco em memória. `purge` executado depois para limpar o diretório
temporário criado.

**Lacuna:** validação ponta a ponta (migração + smoke + `/api/health` contra staging)
só acontece numa máquina com Docker ou binários. O caminho de binários usa
`--auth=trust` restrito a loopback descartável (documentado no script); o caminho
container usa senha gerada.

**Comando pós-deploy / numa máquina com Docker:**

```bash
node scripts/rodada1-staging.mjs up --sample-official
# API contra o staging (senhas no .env.staging 0600 fora do repo):
POSTGRES_URL=postgresql://rodada1_staging:***@127.0.0.1:55432/transparenciabr_staging \
REDIS_ENABLED=true REDIS_URL=redis://:***@127.0.0.1:56379 npm run dev:server
curl http://127.0.0.1:3001/api/health
node scripts/rodada1-staging.mjs down   # ou purge
```

---

## Item 2 — Presença e agenda parlamentares

**Entregue:** `server/rodada1/presencaAgenda.ts` + rota
`GET /api/rodada1/presenca-agenda?casa=camara|senado&idExterno=<código oficial>&dataInicio=&dataFim=`
+ componente `PresencaAgenda`.

- **Câmara (oficial):** parser de `GET /deputados/{id}/eventos` (formato `{dados, links}`,
  paginação `next` só dentro de `dadosabertos.camara.leg.br`, teto de 10 páginas com
  flag de truncamento) e parser dos arquivos anuais
  `eventosPresencaDeputados-{ano}.csv` × `eventos-{ano}.csv` × `eventosOrgaos-{ano}.csv`
  (mesmos arquivos de `importCamaraActivity.ts`, aqui como função pura).
  Classificação: evento encerrado no passado = `registrada`; futuro/convocado =
  `agenda` (nunca presença antecipada); cancelado/sem contexto = `nao_informada`.
- **Senado:** parser tolerante (JSON espelho do XML, item único como objeto) que só
  marca presença/ausência com **lista oficial explícita** (`ListaPresenca`/`ListaAusencia`
  com o código do senador) e exige fonte `legis.senado.leg.br`. **Presença nunca é
  inferida de votação** — há teste com voto "Sim" sem lista ⇒ `nao_informada`.
  Sem loader injetado, a rota do Senado responde lacuna explícita.
- **Sem denominador oficial** de sessões elegíveis (mandato/licenças/suplência),
  `percentualPresenca` é `null` e a lacuna é declarada; com denominador + fonte,
  calcula. Não contamos "faltas".

**Evidência:** 9 testes em `presencaAgenda.spec.ts` com fixture fiel ao formato
oficial da Câmara + casos Senado (voto≠presença, lista explícita, fonte fora do
domínio recusada) + paginação. Componente testado (agenda ≠ presença, lacuna).

**Lacunas:** (1) endpoint oficial da lista de presença do Senado **não confirmado**
nesta rodada — por isso não há URL chutada; quando confirmado, injetar
`carregarPresencaSenado` usando `parseSenadoAgendaPresenca`. (2) Denominador de
sessões elegíveis não existe na base hoje. (3) Rota da Câmara busca ao vivo na API
oficial a cada chamada; coordenador pode trocar por snapshot/importador existente
(`politician_official_snapshots`, kind `attendance`) via `carregarPresencaCamara`.

**Integração:** registrar rota (acima) e exibir `<PresencaAgenda data={dados} />`
na ficha quando houver `idExterno` oficial da casa. **Pós-deploy:** conferir com um
deputado real e um senador (este deve mostrar a lacuna, não presença inventada).

---

## Item 3 — Emendas parlamentares com destino

**Entregue:** `server/rodada1/emendas.ts` + rota
`GET /api/rodada1/emendas?ano=AAAA&autor=&uf=SP&municipio=&limite=50`
+ componente `EmendasDestino`.

- **Fonte oficial primária:** Portal da Transparência (CGU), download anual sem chave
  `https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/{ano}`
  (ZIP com CSV `;` latin-1). Parser das colunas oficiais (ano, código, tipo, autor,
  número, localidade, função/subfunção, empenhado/liquidado/pago/restos) e parser do
  JSON da API de dados (`api.portaldatransparencia.gov.br/api-de-dados/emendas`, que
  exige chave `chave-api-dados` — segredo só do servidor, injetado por quem chama;
  nenhum segredo neste módulo).
- Destino: município/UF só quando a localidade oficial traz `MUNICÍPIO - UF` (ou só
  UF); `MÚLTIPLO`/nacional **não é repartido**; texto original sempre preservado.
- Execução: empenhado/liquidado/pago/restos separados em centavos, com aviso de que
  **não se somam**; `% pago sobre empenhado` só com empenho positivo; valor
  ilegível/ausente = `null`, nunca zero. Resumo por destino/função/autor.
- Autor é o nome como a fonte escreve; filtro `autor` é **busca textual** rotulada
  como tal, não vínculo verificado com político da base.
- Cache em memória por ano (6h) para não rebaixar o ZIP a cada chamada.

**Evidência:** 6 testes com fixture fiel às colunas do CSV oficial e ao JSON da API,
incluindo múltiplo não repartido, valor inválido ⇒ null, etapas não somadas.

**Lacunas:** (1) **Órgão executor não consta** do arquivo principal de emendas
(fica no arquivo de favorecidos/documentos) ⇒ `orgaoExecutor: null` + lacuna na UI.
(2) Download anual é pesado; o certo é importador/snapshot no banco com
`source_url`/hash como os demais importadores — o fetcher atual é ponte, não destino.
(3) Vínculo autor↔político exige mapa verificado (nome da fonte ≠ identidade);
não foi criado por semelhança de nome. (4) O ZIP real não foi baixado nesta rodada
(sem rede de coleta aqui); parser validado por fixture fiel + colunas obrigatórias
conferidas no download (`Ano da Emenda`, `Autor da Emenda`, `Valor Pago` — se o
Portal mudar o layout, o fetcher falha alto em vez de gravar lixo).

**Integração/pós-deploy:** registrar rota; primeira chamada do ano baixa o ZIP
oficial (esperar latência); conferir um autor/município conhecido contra a consulta
do Portal. Próximo passo sugerido: importador `importPortalEmendas.ts` no padrão dos
existentes + tabela própria (decisão do coordenador, fora desta frente).

---

## Item 4 — Evolução de patrimônio declarado

**Entregue:** `server/rodada1/patrimonio.ts` (função pura sobre o modelo existente
`AssetSummary` de `server/postgres/tseAssets.ts`, sem editar esse arquivo) + rota
`GET /api/rodada1/politicos/:slug/patrimonio` + componente `PatrimonioEvolucao`
(tabela acessível com `caption`/`scope`, barras só como apoio visual `aria-hidden`).

- Série por eleição importada, variação absoluta e percentual nominal vs. declaração
  anterior e total; anos entre declarações; duplicata divergente vira **conflito**
  e bloqueia a variação do ano; total anterior zero ⇒ percentual `null` com lacuna.
- Limitações viajam com o número: valor **declarado** ao TSE (não avaliação de
  mercado, não patrimônio atual, sem causa atribuída); eleição ausente ≠ zero.
- Inflação: sem índice oficial injetado, variação é nominal e diz isso. Com
  `indiceInflacao` (nome + fonte https + número-índice por ano, ex. IPCA/IBGE),
  calcula também a real: `anterior × (índiceAtual ÷ índiceAnterior)`. Índice sem
  fonte https é ignorado.

**Evidência:** 7 testes (ordenação, nominal, real com fórmula conferida à mão,
índice sem fonte recusado, zero anterior, conflito, série vazia).

**Lacuna/integração:** a rota precisa do loader do coordenador reusando as consultas
que já existem em `server/routes/politicians.ts` (`politician_assets` +
`politician_field_values` com `field_key='patrimonio_bens_detalhe'`):

```ts
carregarPatrimonio: async (slug) => {
  // totais: SELECT a.asset_year, a.declared_total, a.source_url
  //         FROM politician_assets a JOIN politicians p ON p.id=a.politician_id WHERE p.slug=$1
  // detalhe: field_value_json de 'patrimonio_bens_detalhe' (AssetSummary)
  // mapear para PatrimonioEntrada[] (totalCents = round(declared_total*100)
  // ou detalhe.totalCents; usar patrimonioEntradaDeAssetSummary quando houver detalhe)
}
```

Sem loader, a rota responde lacuna. **Pós-deploy:** conferir um perfil com 2+
eleições importadas e um sem nenhuma (lacuna, não zero). Índice IPCA oficial é
decisão de integração (fonte IBGE/SIDRA já usada no projeto para população).

---

## Item 5 — Quem financia quem

**Entregue:** `server/rodada1/financiamento.ts` (sobre `DonationSummary` existente de
`server/postgres/tseDonations.ts`, sem editar esse arquivo) + rota
`GET /api/rodada1/politicos/:slug/financiamento` + componente `QuemFinancia`.

- Agregação multi-eleição com **PF / PJ / não identificado separados**
  (`byDonorKind`); eleição sem essa separação ⇒ total por tipo **parcial** rotulado,
  nunca zero presumido. Percentual sobre o total com tipo coletado.
- Top doadores agregados entre eleições por **hash** quando presente (exibição
  truncada em 12 hex) ou nome declarado + tipo; recorte rotulado (não é lista completa).
- **Anti-vazamento:** campos de documento (`cpf`/`cnpj`/`documento`/`NR_CPF_CNPJ_DOADOR`)
  removidos recursivamente de qualquer entrada e de novo antes de responder na rota;
  nome que é só documento formatado vira rótulo genérico. Teste prova que CPF/CNPJ
  de fixture não aparece no JSON de saída.
- **Vínculo só verificado:** `vinculosVerificados` injetado com `verificado: true` +
  fonte https + slug; sem isso, `vinculo: null` mesmo com nome idêntico.

**Evidência:** 6 testes (PF/PJ parcial, agregação por hash, anti-vazamento,
remoção aninhada, vínculo só verificado, vazio com lacuna) + teste de rota provando
que documento não sai no corpo HTTP.

**Lacuna/integração:** loader do coordenador reusando a consulta existente
(`politician_field_values` com `field_key IN ('doacoes_recebidas','doacoesRecebidas')`,
`field_value_json` = `DonationSummary`). A base atual **não persiste o hash do doador**
no top 10 (o importador calcula e descarta) — a lacuna é declarada na resposta;
persistir `donorHash` no `sumarioTop10` é mudança do importador (fora desta frente,
recomendada). **Pós-deploy:** conferir perfil com doações 2022 (PF/PJ) e um sem
prestação importada (lacuna).

---

## Resumo para o coordenador

1. Ligar `registerRodada1Routes(app, { carregarPatrimonio, carregarFinanciamento })`
   em `server/index.ts` (loaders = consultas já existentes em `routes/politicians.ts`).
2. Exibir os 4 componentes onde couber (ficha do político / página de emendas).
3. Rodar o staging numa máquina com Docker: `node scripts/rodada1-staging.mjs up --sample-official`.
4. Decisões pendentes: endpoint oficial de presença do Senado; importador/snapshot
   de emendas (+ arquivo de favorecidos p/ órgão executor); persistir `donorHash`;
   índice IPCA oficial para variação real; denominador de sessões elegíveis.
5. Nada foi commitado, publicado ou deployado por esta frente.
