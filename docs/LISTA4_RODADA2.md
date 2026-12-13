# Lista 4 · Rodada 2 (itens 6–10) — político em profundidade — 2026-12-13

Implementação local isolada, sem commit/push/deploy, sem banco de produção,
sem dado inventado. Código em `server/lista4/rodada2/` e
`client/components/lista4/rodada2/`; nenhum arquivo compartilhado foi editado
(`server/index.ts`, `client/App.tsx`, `package.json` e docs de cobertura
intactos — integração é do coordenador).

Regras que valem para os cinco itens, impostas em código (não só em texto):
fato só com fonte oficial identificada (órgão + URL https em domínio oficial
+ data de coleta, validação reutilizada de `server/rodada3/fonte.ts`);
lacuna explícita (ausência ≠ zero); estimativa rotulada; documento de pessoa
física/jurídica (CPF/CNPJ) nunca exposto; relação/monitoramento não é
acusação; presunção de inocência nas limitações exibidas.

## Integração (coordenador)

```ts
// server/index.ts
import { registerLista4Rodada2Routes } from "./lista4/rodada2";
registerLista4Rodada2Routes(app, {
  carregarFicha,       // (politicoId) => EntradaFicha30s | null
  carregarPatrimonio,  // (politicoId) => EntradaPatrimonio | null (vínculo TSE + declarações)
  carregarDoacoes,     // () => DoacaoEntrada[] (prestação de contas TSE, sem documento)
  carregarPresenca,    // (politicoId) => EntradaPresenca | null (lista oficial da casa)
  carregarVotacoes,    // (politicoId) => VotacaoEntrada[] (placar + regra de maioria)
});
```

Rotas sob `/api/lista4/rodada2` (leitura; nada persistido):
`GET /ficha/:politicoId`, `GET /patrimonio/:politicoId`,
`GET /quem-financia?candidatoId=&ano=`, `GET /presenca/:politicoId`,
`GET /voto-decisivo/:politicoId` e `POST /voto-decisivo/avaliar`
(cálculo puro sobre placar+regra informados, fonte exigida).
**Sem loaders, toda leitura responde lacuna explícita** (200 com
`status: sem-dado`/`bloqueado-sem-vinculo-tse`/`parcial`), nunca dado
inventado. Componentes de `client/components/lista4/rodada2`:
`Ficha30Segundos`, `PatrimonioEntreMandatos`, `QuemFinanciaQuem`,
`PresencaReal`, `VotoDecisivo` (apresentação; recebem o resultado do server).

## Item a item

### 6. Ficha em 30 segundos — `ficha30s.ts` + `Ficha30Segundos`
- Essencial fixo (nome, cargo atual, partido, UF, início/fim do mandato) +
  indicadores que o chamador declara esperar (`indicadoresEsperados`).
  Campo/indicador só vira dado com fonte oficial válida; sem fonte, com
  fonte inválida ou sem valor, vira **lacuna visível lado a lado** com o que
  consta — nunca some da ficha nem aparece como zero.
- Cobertura da própria ficha (disponíveis ÷ total esperado, fórmula
  declarada no resultado) é contagem nossa, rotulada como cobertura — não é
  nota do político. Status: `completa` | `parcial` | `sem-dado`.

### 7. Patrimônio entre mandatos — `patrimonio.ts` + `PatrimonioEntreMandatos`
- **Bloqueado sem vínculo TSE verificado** (método documentado + fonte
  oficial): `bloqueado-sem-vinculo-tse`, lacuna total, zero variação — nome
  parecido não liga declaração a perfil. Documento que venha no registro é
  descartado e nunca sai na resposta.
- Com vínculo: declarações por ano de eleição (fonte oficial obrigatória;
  ano com totais conflitantes sai inteiro, não escolhemos um) e variação
  **nominal declarada** entre eleições consecutivas, com limitações
  explícitas (declaração do candidato, não auditoria; mistura valorização,
  compra/venda, herança e inflação; não prova enriquecimento ilícito nem
  regularidade). Base zero ⇒ percentual `null`.
- Correção monetária só com **índice oficial injetado** (nome + fator do
  intervalo exato de anos + fonte), rotulada como estimativa corrigida; sem
  índice — ou índice de outro período — `correcao: null` com motivo. Nenhuma
  constante de inflação no código.

### 8. Quem financia quem — `quemFinancia.ts` + `QuemFinanciaQuem`
- Rede doador→candidato só de **prestação de contas ao TSE**: aresta exige
  doador (nome + tipo PF/PJ), candidato, valor > 0, ano e fonte oficial;
  aresta inválida é rejeitada e contada com motivos.
- **Documento nunca exposto**: campos extras (CPF/CNPJ) são descartados,
  nome que parece documento rejeita a aresta, e a chave do nó é
  nome normalizado + tipo ou hash truncado (8–16 hex) fornecido pelo
  coletor. PF e PJ resumidos e totalizados separadamente.
- Aviso permanente no resultado e no componente: relação documentada **não é
  acusação** — doar/receber doação declarada é legal e não prova
  contrapartida. Sem doação carregada = lacuna de cobertura, não prova de
  ausência de financiamento.

### 9. Presença real por sessão — `presenca.ts` + `PresencaReal`
- Só **lista oficial explícita da casa**: cada sessão exige data ISO,
  situação conhecida (presente/ausente/ausência justificada/licença/missão
  oficial) e fonte oficial; sessão duplicada conflitante é excluída e
  contada, não resolvida por chute. **Presença nunca é inferida de voto** —
  votos na entrada são ignorados de propósito (teste cobre: só votos =
  `sem-dado`).
- Percentual só com **denominador oficial** (total de sessões do período com
  fonte) **e** lista declarada completa **e** contagem fechando com o
  denominador. Sem denominador, lista incompleta ou inconsistência:
  `percentualPresenca: null` declarado com motivo — contagens são mostradas
  sem virar taxa. Fórmula declarada; justificada/licença/missão contam
  separados, não são presença nem falta simples.

### 10. Voto decisivo — `votoDecisivo.ts` + `VotoDecisivo`
- Decisivo ⇔ remover o voto do parlamentar muda o resultado, dado o
  **placar oficial** (fonte obrigatória) e a **regra de maioria daquela
  votação**: simples (com desempate declarado — empate sem desempate =
  indeterminado), absoluta (total de membros) ou qualificada (fração + base
  membros/votos válidos). Fórmula e placar sem o voto viajam no resultado.
- Sem regra conhecida, sem fonte, voto incompatível com o placar ou
  resultado oficial conflitante com placar+regra: `decisivo: null`
  (indeterminado) — não afirmamos nem negamos. Abstenção/ausência com regra
  conhecida = não decisivo (remover não muda sim×não). Aviso: decisivo é só
  matemática do placar, não importância política nem mérito.

## Testes
`npx vitest --run server/lista4/rodada2 client/components/lista4/rodada2` —
**3 arquivos, 21 testes, todos verdes** (fixtures sintéticas rotuladas):
lacuna visível e indicador sem fonte fora da ficha (6); patrimônio bloqueado
em 5 formas de vínculo ausente/inválido, variação nominal, correção só com
índice do período exato, base zero e documento fora da resposta (7); rede
sem documento exposto, PF/PJ separados, aviso de não-acusação e rejeições
(8); presença sem denominador = percentual nulo, lista incompleta/
inconsistente = nulo, nunca inferida de voto (9); voto decisivo simples/
absoluta/qualificada, casos não-decisivos (inclusive 256×257 removendo o
"não", que continua rejeitando) e indeterminados sem regra/fonte (10);
rotas sem loaders respondendo lacuna e componentes exibindo
lacuna/aviso/null em texto. `npx tsc --noEmit` no repo inteiro: **0 erros
nesta rodada**; 1 erro pré-existente de outra frente em paralelo
(`server/lista4/rodada4/index.ts:61`, rodada 4) para o coordenador
consolidar.

## Lacunas e pendências pós-deploy (não são cobertura até importar)
1. **Nenhum loader real ligado.** Falta o coordenador ligar: ficha a partir
   do perfil já existente (com fonte por campo); patrimônio ao vínculo TSE
   verificado + declarações de bens importadas (a decisão federal→TSE por
   hash de CPF ou cross-ID oficial segue pendente com o Jefferson — sem ela,
   o item 7 vive bloqueado, que é o comportamento honesto); doações à
   prestação de contas TSE já importada, **sem documento** na projeção;
   presença à lista oficial de cada casa com denominador do período (hoje
   presença é lacuna conhecida da auditoria); votações ao placar oficial
   **com a regra de maioria de cada votação** cadastrada (sem regra, tudo é
   indeterminado — cadastrar regra por tipo de matéria é trabalho editorial
   com fonte, não inferência).
2. Montagem em `server/index.ts`/`client/App.tsx` e página pública do perfil
   são do coordenador; validar em staging antes de produção, na ordem do
   `CHECKLIST_PUBLICACAO.md`.
3. Índice de correção do item 7 (ex.: IPCA oficial do período) precisa ser
   injetado com fonte pelo loader — deliberadamente não há constante no
   código.
