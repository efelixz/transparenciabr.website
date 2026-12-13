# Lista 4 · Rodada 1 (itens 1–5) — Dinheiro público rastreável

Código isolado, pronto para o coordenador integrar (nenhum arquivo compartilhado
foi editado por esta frente; sem commit/push/deploy):

- Server: `server/lista4/rodada1/` (`fonte.ts`, `rastro.ts`, `contrato.ts`,
  `rankingCidade.ts`, `precoReferencia.ts`, `index.ts` + specs)
- Client: `client/components/lista4/rodada1/` (`comum.tsx`,
  `DinheiroPublico.tsx`, `index.ts` + spec)

## Como o coordenador monta

```ts
// server/index.ts
import { registerLista4Rodada1Routes } from "./lista4/rodada1";
registerLista4Rodada1Routes(app);            // sem loaders: lacuna explícita
registerLista4Rodada1Routes(app, loaders);   // com loaders reais pós-deploy
```

Rotas (somente leitura, nada é gravado nem enviado):

| Rota | Item |
|---|---|
| `GET /api/lista4/rodada1/rastro?titulo=` | 1 |
| `GET /api/lista4/rodada1/contrato?id=` | 2 |
| `GET /api/lista4/rodada1/aditivos-alerta?limiar=25` | 3 |
| `GET /api/lista4/rodada1/ranking-cidade?municipio=&uf=&ano=&limite=` | 4 |
| `GET /api/lista4/rodada1/preco-referencia?unidade=&codigo=\|descricao=&inicio=&fim=&preco=&amostraMinima=` | 5 |

Componentes client (recebem o JSON das rotas acima como prop `dados`):
`RastroDoReal`, `ContratoExplicado`, `AlertaAditivos`,
`RankingEmpresasCidade`, `PrecoReferencia`
(`client/components/lista4/rodada1/index.ts`).

Loaders que o coordenador injeta (`Lista4Rodada1Deps`):
`carregarEtapasRastro(titulo)`, `carregarContrato(id)`, `carregarContratos()`,
`carregarContratosCidade()`, `carregarItensCompra()`. Sem loader, toda leitura
responde lacuna explícita — nunca dado inventado, nunca zero no lugar de ausência.

## Regras comuns (código, não texto)

- Fato só com fonte oficial identificada: nome do órgão, URL https em domínio
  oficial (`.gov.br`/`.jus.br`/`.leg.br`/`.mp.br`/`.def.br`), data de coleta
  ISO — reutiliza `server/rodada3/fonte.ts`. Imprensa não entra: registro com
  fonte não oficial é descartado e contado.
- Lacuna ≠ zero em todo lugar: valor ausente é `null` + motivo nomeado; soma
  parcial nunca é apresentada como total; `R$ 0` documentado é fato distinto.
- CPF nunca é aceito nem exibido (documento de 11 dígitos rejeita o registro).
  CNPJ (PJ) é só chave interna de agrupamento e não aparece nas saídas.
- Nenhuma escrita pública, nenhum envio externo, nenhuma rota POST.

## Por item

### 1. Rastro do real — `rastro.ts` / `RastroDoReal`
Etapas encadeadas sempre na ordem origem (emenda/dotação) → empenho/contrato →
pagamento → entrega. Cada etapa só consta `documentada` com registro de fonte
oficial; sem documento, vira lacuna nomeada (ex.: entrega: "não afirmamos que
foi entregue"). Vários registros por etapa (ex.: pagamentos), total por etapa
só quando todos os valores constam; valores de etapas diferentes nunca são
somados entre si.
- **Evidência:** specs de etapa sem documento nomeada, imprensa não documenta
  entrega, total `null` com valor-lacuna, rastro vazio = 4 lacunas.
- **Lacuna/pendência:** loader real ligando emenda (ex.: dados abertos da
  Câmara/Senado/Transferegov), empenho/pagamento (Portal da Transparência/
  SIAFI quando público) e documento de entrega (termo de recebimento/medição)
  ainda não existe; sem ele a rota responde as 4 lacunas.

### 2. Contrato explicado em 1 página — `contrato.ts` / `ContratoExplicado`
Objeto, órgão, empresa, valor original, valor atual, assinatura, vigência,
número, id PNCP e aditivos em linguagem simples, com resumo montado só dos
campos presentes e link para o registro oficial (PNCP). Campo ausente continua
visível como lacuna; aditivos `null` (desconhecidos) ≠ `[]` (nenhum
documentado); aditivo sem valor ⇒ total de acréscimos não calculado.
- **Evidência:** specs de campo-lacuna visível, sem contrato = `sem-dado`,
  fonte de imprensa/CPF rejeitados, soma parcial recusada.
- **Lacuna/pendência:** loader PNCP por id (a base já tem `importPncpData`;
  falta mapear para `ContratoOficial`, incluindo aditivos do PNCP).

### 3. Aditivos que estouram — `contrato.ts` / `AlertaAditivos`
Alerta quando `(acréscimos − supressões) ÷ valor original × 100 > limiar`
(padrão 25%, configurável via `?limiar=`, validado 0–1000). Limiar e fórmula
viajam na resposta e aparecem na tela. Só fato oficial: aditivo com fonte
própria inválida, sem valor, contrato sem valor original ou com aditivos
desconhecidos vai para `naoCalculados` com lacuna — não vira 0% nem alerta.
Nota fixa: alerta é comparação aritmética, não declara irregularidade.
- **Evidência:** specs de limiar (= limiar não alerta; limiar 50% desliga o
  alerta de 30%), fórmula presente, lacunas não calculadas, imprensa fora.
- **Lacuna/pendência:** depende do mesmo loader de contratos/aditivos do
  item 2; definir com Jefferson se o limiar padrão exibido é 25%.

### 4. Empresa que mais recebe da sua cidade — `rankingCidade.ts` / `RankingEmpresasCidade`
Ranking por município/UF/ano de assinatura sobre contratos oficiais (PNCP),
metodologia visível na resposta e na tela (o que soma, período, agrupamento
por CNPJ/nome, duplicado por id PNCP conta uma vez, contrato sem valor fora
da soma e contado, valor contratado ≠ pago/entregue). Empate compartilha a
posição (1, 1, 3) e é sinalizado. Município/ano sem contrato = `sem-dado`;
só contrato sem valor = `nao-calculado` — nunca ranking zerado.
- **Evidência:** specs de metodologia, empate, duplicado, recorte
  cidade/ano, sem-dado/não-calculado, CNPJ agrupa sem aparecer, CPF descarta.
- **Lacuna/pendência:** loader PNCP por município/ano e cobertura real do
  PNCP por município (município que não publica no PNCP aparece como lacuna,
  o que é honesto, mas a cobertura precisa ser medida pós-deploy).

### 5. Preço de referência de compra pública — `precoReferencia.ts` / `PrecoReferencia`
Mediana de itens comparáveis de compras oficiais: mesmo código de catálogo
(ou mesma descrição normalizada, com aviso de que é critério mais fraco),
mesma unidade, dentro do período — critério, amostra, período e fontes na
resposta e na tela. Amostra mínima padrão 5 (configurável 3–100); abaixo
disso, mediana `null` (lacuna), nunca zero nem precisão fingida. Desvio do
preço comparado é só posição em relação à mediana, com limitações listadas
(qualidade, quantidade, região, prazo, cobertura); nenhum texto conclui que
o preço é justo ou indevido.
- **Evidência:** specs de mediana/amostra/critério, amostra insuficiente,
  incomparável/sem-preço/imprensa fora e contados, ausência de linguagem de
  acusação na saída.
- **Lacuna/pendência:** loader de itens de compra oficiais (PNCP itens /
  Painel de Preços quando acessível) com código de catálogo e unidade
  normalizados; sem ele, a rota responde `sem-dado`.

## Validação executada

- `npx vitest --run server/lista4/rodada1 client/components/lista4/rodada1`
  → 3 arquivos, 22 testes, todos passando (lógica 15, rotas sem loader 2,
  componentes 5).
- `npx tsc --noEmit` (repo inteiro, com as outras rodadas em andamento):
  nenhum erro nos arquivos desta rodada; o único erro apontado foi em
  `server/lista4/rodada4/index.ts` (frente paralela).

## Pendências pós-deploy (coordenador/Jefferson)

1. Ligar `registerLista4Rodada1Routes` em `server/index.ts` e os componentes
   numa página/rota em `client/App.tsx`.
2. Implementar os loaders PNCP (contrato+aditivos, contratos por
   município/ano, itens de compra) e o loader do rastro (emenda → empenho →
   pagamento → entrega), sempre com fonte oficial + data de coleta.
3. Medir cobertura PNCP por município antes de divulgar o ranking como
   completo; manter a nota de cobertura na tela.
4. Confirmar limiar padrão de aditivos (25%) e amostra mínima de preço (5).
