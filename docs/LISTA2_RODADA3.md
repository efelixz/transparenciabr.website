# Lista 2 · Rodada 3 (itens 11–15) — 2026-12-12

Implementação local isolada, sem commit/push/deploy, sem banco de produção,
sem dado inventado. Código em `server/lista2/rodada3/` e
`client/components/lista2/rodada3/`; nenhum arquivo compartilhado foi editado
(`server/index.ts`, `client/App.tsx`, `package.json`, docs comuns intactos).

## Integração (coordenador)

```ts
// server/index.ts
import { registerLista2Rodada3Routes } from "./lista2/rodada3";
registerLista2Rodada3Routes(app, {
  carregarAgregadosAnp,   // ex.: leitura da tabela anp_combustivel_municipio_semana
  carregarPostosAnp,      // ex.: parseAnpCsvPostos(csv bruto da ANP)
  carregarCestas, carregarSalariosMinimos, carregarEscolas, carregarUnidadesSaude,
});
```

Sem loaders, as rotas de leitura respondem lacuna explícita (200 com
`status: sem-*`); a simulação (item 11) funciona sem loader. Rotas:
`POST /api/lista2/rodada3/aposentadoria/simular`,
`GET /api/lista2/rodada3/combustivel/ranking?produto=&uf=&municipio=`,
`GET .../cesta-basica?municipio=&uf=&periodo=`, `GET .../escolas?municipio=&uf=`,
`GET .../saude?municipio=&uf=&tipo=`. Componentes: `SimuladorAposentadoria`,
`CombustivelRanking`, `CestaBasica`, `Escolas`, `SaudePerto`
(de `client/components/lista2/rodada3`).

## Item a item

### 11. Simulador de aposentadoria — `aposentadoria.ts` + `SimuladorAposentadoria.tsx`
- Regras parametrizadas da EC 103/2019 (fórmulas do cronograma, não tabela
  digitada), conferidas em 2026-12-12 na página do INSS "Regras de transição
  mudam os requisitos para aposentadoria em 2026" (gov.br/inss): 2026 =
  pontos 93/103, idade progressiva 59,5/64,5, pedágios 50%/100%, geral
  62+15 / 65+20. Teste fixa esses números.
- Cenários rotulados "simulação", com premissas e limitações na resposta;
  sem promessa de concessão e **sem estimar valor do benefício**.
- Entradas mínimas não sensíveis (sexo da regra, idade, anos de
  contribuição, filiação pré-2019 e, opcional, contribuição até 13/11/2019
  p/ pedágios); POST, nada persistido. Pedágio sem o dado de 2019 =
  "não calculado", nunca presumido. Rural/professor/especial/PcD/RPPS =
  lacuna orientada (Meu INSS), sem aproximação. Formulário acessível
  (labels, fieldset/legend, `aria-live` no resultado).

### 12. Combustível mais barato — `combustivelRanking.ts` + `CombustivelRanking`
- Sobre os agregados ANP existentes (`server/local/anpPrecos.ts`, ver
  `ANP_COMBUSTIVEL.md`): ranking por município só no mesmo
  produto/unidade/semana, diferença contra a média ponderada pelas coletas
  da **mesma semana**, datas de coleta por linha, amostra <5 coletas
  rotulada "amostra pequena". Sem geolocalização: recorte é UF/município.
- Posto só quando o CSV da fonte traz `Revenda` (`parseAnpCsvPostos`, com
  nome/bairro/bandeira/preço/data; CNPJ descartado por minimização); sem a
  coluna, lacuna explícita e só agregado municipal.

### 13. Cesta básica da cidade — `cestaBasica.ts` + `CestaBasica`
- Só pesquisa identificada com metodologia publicada (lista fechada em
  `fonte.ts`: hoje DIEESE) ou fonte oficial; a natureza vai no tipo e a UI
  rotula "pesquisa identificada (não é dado do governo)".
- Itens/quantidades da metodologia acompanham o registro; variação só vs.
  mês anterior da mesma cidade/fonte; comparação com salário mínimo só com
  valor oficial do **mesmo período** (outro período = lacuna).
- Cidade sem pesquisa = lacuna ("não estimamos pela capital nem por
  índice"). Loader CSV documentado no módulo.

### 14. Escola por escola — `escolas.ts` + `Escolas`
- Parser/loader CSV (INEP/Ideb/evasão/infraestrutura/repasses); cada
  indicador com ano, fonte oficial obrigatória e limitação própria
  (Ideb ausente ≠ zero; infraestrutura é declaração; repasse ≠ gasto).
- Escola sem dado = lacuna **por indicador**; valor fora da faixa possível
  é descartado, nunca zerado. `compararEscolas` recusa fora de mesmo
  indicador + mesmo ano + ambos divulgados.

### 15. Saúde perto de você — `saude.ts` + `SaudePerto`
- UBS/hospitais, repasses e indicadores só oficiais via loader (CSV de
  unidades documentado; repasse/indicador com fonte oficial ou caem).
- Fila/tempo de espera **só** com valor + data de referência + fonte
  oficial (`validarEspera`); recebido sem isso é descartado e vira lacuna
  nomeada. Sem dado local: lacuna honesta + orientação CNES/DATASUS e
  Ministério da Saúde. Sem geolocalização obrigatória.

## Testes
`npx vitest --run server/lista2/rodada3 client/components/lista2/rodada3` —
**6 arquivos, 19 testes, todos verdes** (fixtures sintéticas rotuladas).
`npx tsc --noEmit` limpo no repo inteiro após corrigir 2 erros desta frente
(0 erros alheios no momento da rodada).

## Lacunas e pendências pós-deploy (não são cobertura até importar)
1. Nenhum loader real ligado: ANP depende da primeira importação já prevista
   em `ANP_COMBUSTIVEL.md` (+ guardar o CSV bruto se quiser ranking por
   posto); cesta depende de importar a pesquisa DIEESE e o salário mínimo
   oficial por período; escolas, de mapear os arquivos reais do INEP
   (Ideb/Censo) para o CSV do loader; saúde, do cadastro CNES e de fontes
   oficiais datadas de espera (a maioria dos municípios não publica —
   espera seguirá lacuna onde não houver).
2. Montagem em `server/index.ts`/`App.tsx` e página/rota pública são do
   coordenador; validar em staging antes de produção, na ordem do
   `CHECKLIST_PUBLICACAO.md`.
3. Simulador: revisar as regras a cada virada de ano contra o INSS (o
   cronograma é fórmula, mas mudança legal exige atualização + teste).
