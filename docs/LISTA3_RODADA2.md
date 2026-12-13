# Lista 3 · Rodada 2 (itens 6–10) — 2026-12-13

Implementação local isolada, sem commit/push/deploy, sem banco de produção,
sem dado inventado. Código em `server/lista3/rodada2/` e
`client/components/lista3/rodada2/`; nenhum arquivo compartilhado foi editado
(`server/index.ts`, `client/App.tsx`, blog e notícias intactos).

## Integração (coordenador)

```ts
// server/index.ts
import { registerLista3Rodada2Routes } from "./lista3/rodada2";
registerLista3Rodada2Routes(app, {
  carregarIndicesImovel,        // ex.: parseImovelCsv(csv, fonte, limitacao)
  carregarRegistrosTransito,    // ex.: parseTransitoCsv(csv, fonteOficial)
  carregarPromessasMobilidade,  // cadastro editorial com fonte oficial
  carregarQualidadeAr,          // ex.: parseQualidadeArCsv(csv, fonteOficial)
});
```

Sem loaders, as rotas de leitura respondem lacuna explícita (200 com
`status: sem-*`/`desatualizado`); os cálculos puros (6, 7, 9-tempo) funcionam
sem loader e nada é persistido. Rotas:
`POST /api/lista3/rodada2/impostos/estimar`,
`POST .../financiamento/simular`,
`GET .../imovel-bairro?municipio=&uf=&bairro=&tipo=aluguel|venda`,
`POST .../transito/tempo`, `GET .../transito?municipio=&uf=`,
`GET .../qualidade-ar?municipio=&uf=&maxIdadeHoras=`.
Componentes: `CalculadoraImpostos`, `SimuladorFinanciamento`,
`TempoDeslocamento`, `ImovelBairro`, `TransitoCidade`, `QualidadeAr`
(de `client/components/lista3/rodada2`).

## Item a item

### 6. Calculadora de carga de impostos — `impostos.ts` + `CalculadoraImpostos`
- **Estimativa em faixa, nunca valor exato pessoal**: folha (alíquota efetiva
  informada, ex.: do holerite) + consumo (faixa mín–máx informada ou com
  fonte identificada anexada) + patrimônio anual informado (IPTU/IPVA ÷ 12).
  Resultado: componentes, total mensal/anual em faixa, % da renda em faixa e
  dias equivalentes/ano, sempre com `status: "estimativa"` e aviso.
- Cada alíquota sai na resposta como parâmetro com origem
  (`parametro-do-usuario` | `fonte-identificada`); fonte inválida é recusada.
  Faixa invertida, alíquota >100% e renda ≤0 são erro. Não separa
  ICMS/PIS/ISS (sem cesta/UF seria precisão inventada) nem inclui FGTS/INSS
  patronal. Entradas agregadas, sem dado pessoal, nada salvo.

### 7. Simulador de financiamento da casa — `financiamento.ts` + `SimuladorFinanciamento`
- Price e SAC lado a lado (primeira/última parcela, juros totais, custo
  total de aquisição com entrada + custos informados) e comparação de
  desembolso com aluguel no mesmo prazo (reajuste anual é parâmetro
  explícito, padrão 0 declarado). Taxa anual efetiva informada convertida
  p/ mensal equivalente, premissa visível.
- Aviso permanente: não é proposta de banco, não promete aprovação/taxa/
  parcela. Sem valorização presumida do imóvel; seguros/ITBI só se
  informados nos custos. Testes conferem PMT pela fórmula fechada, SAC
  decrescente com menos juros, taxa zero e total de aluguel com reajuste.

### 8. Aluguel/imóvel por bairro — `imovelBairro.ts` + `ImovelBairro`
- Só índice de pesquisa identificada com metodologia publicada (lista
  fechada em `fonte.ts`: Fipe, FGV, DIEESE) ou fonte oficial; registro exige
  período, escopo bairro/cidade, R$/m², amostra quando declarada e a
  **limitação da própria fonte**. Natureza viaja no tipo: pesquisa nunca é
  rotulada dado do governo.
- Bairro/cidade sem registro = lacuna ("não estimamos por cidade vizinha,
  outro bairro nem índice nacional"). Índice da cidade, quando pediram
  bairro, vai em `contextoCidade` separado e rotulado — nunca como valor do
  bairro. Parser CSV documentado no módulo (bairro vazio = cidade).

### 9. Trânsito/deslocamento — `transito.ts` + `TempoDeslocamento`/`TransitoCidade`
- Tempo perdido **estimado** dos minutos informados, com premissas visíveis
  e editáveis (dias úteis/mês, meses/ano; padrões 22/12 declarados), horas
  mês/ano, dias equivalentes (24h e úteis de 8h), cenário alternativo e
  custo de oportunidade só com valor-hora informado.
- Dado de trânsito da cidade e promessa de mobilidade só com **fonte
  oficial** (promessa: órgão + prazo/status exatamente como declarados;
  sem fonte não entra). Sem registro oficial = lacuna nomeada; número de
  aplicativo/notícia não é apresentado como oficial. Parser CSV de trânsito.

### 10. Qualidade do ar — `qualidadeAr.ts` + `QualidadeAr`
- Índice oficial por estação com data/hora da medição, classificação e
  orientação **só como a fonte publica** (classificação é obrigatória no
  registro; aqui não se classifica nem se recomenda, e não há média entre
  estações — uma linha por estação, medição mais recente).
- Sem estação = `sem-estacao`; dado mais velho que o limite declarado
  (`maxIdadeHoras`, padrão 24) = `desatualizado` com último conhecido
  rotulado e separado. Índice atual ausente é `null`/lista vazia, **nunca
  zero**. Medição no futuro é descartada. Parser CSV documentado.

## Testes
`npx vitest --run server/lista3/rodada2 client/components/lista3/rodada2` —
**6 arquivos, 30 testes, todos verdes** (fixtures sintéticas rotuladas;
cálculo e rotulagem do item 6, matemática Price/SAC/aluguel do 7, lacuna
sem substituição do 8, premissas/fonte oficial do 9, atualidade/nunca-zero
do 10, rotas sem loaders e componentes acessíveis).
`npx tsc --noEmit` limpo no repo inteiro (0 erros, inclusive alheios, no
momento da rodada). Sem build completo, por instrução.

## Lacunas e pendências pós-deploy (não são cobertura até importar)
1. Nenhum loader real ligado: índice imobiliário depende de importar a
   pesquisa identificada escolhida (ex.: Fipe/FGV) com metodologia e
   limitação cadastradas; trânsito, de fonte oficial/aberta por cidade e de
   cadastro editorial de promessas com fonte; ar, das estações oficiais
   (órgãos ambientais estaduais/municipais) com coleta periódica — sem
   coleta frequente, o item 10 viverá em `desatualizado`, que é o
   comportamento honesto.
2. Montagem em `server/index.ts`/`App.tsx` e página/rota pública são do
   coordenador; validar em staging antes de produção, na ordem do
   `CHECKLIST_PUBLICACAO.md`.
3. Item 6: se um dia houver faixa de consumo padrão, ela só pode entrar com
   estudo identificado + metodologia anexados via `fonteAliquotaConsumo` —
   nunca como constante solta no código.
