# Lista 4 · Rodada 3 (itens 11–15) — Cidade viva

Escopo entregue só nas áreas da rodada: `server/lista4/rodada3/`,
`client/components/lista4/rodada3/` e este documento. Nenhum arquivo
compartilhado foi editado; montagem de rotas/páginas é do coordenador.
Sem commit/push/deploy, sem banco de produção, sem envio externo, nenhum
valor real semeado (fixtures dos testes são fictícias e rotuladas).

Regras aplicadas em código (não só em texto): fato só com fonte oficial
identificada (órgão + URL https em domínio oficial + data de coleta, reusando
`server/rodada3/fonte.ts`); lacuna explícita (ausente ≠ zero); comparação só
mesmo indicador/ano/unidade/definição (`compararIndicadoresCidade`); estimativa
não é produzida nesta rodada; imprensa não entra.

## Item 11 — Orçamento da cidade em linguagem simples

- **Entregue:** `montarOrcamentoCidade` (server) + `OrcamentoCidade` (client).
  Despesa por **função de governo** (RREO Anexo 02) e receita por **categoria
  econômica** (RREO Anexo 01) — receita não se classifica por função, e a UI
  declara isso em vez de inventar classificação.
- **Evidência/guardas:** total é a linha de total **oficial do anexo/coluna**
  (subtotal excluído; total ambíguo ou não positivo ⇒ sem percentual);
  fórmula visível em toda parcela (`100 × parcela ÷ total oficial`);
  subfunções/detalhes fora das parcelas e contados
  (`linhasDetalheIgnoradas`); duplicata exata conta uma vez; linhas de outro
  exercício/ente descartadas e contadas; função sem valor vira lacuna, não
  R$ 0; ano, bimestre, ente (IBGE/nome/UF) e coluna identificados. Reusa
  `RreoRow` de `server/fiscal/siconfi.ts` e a lista de funções de
  `server/lista2/rodada1/imposto.ts` ("para onde vai seu imposto"), sem
  duplicar contrato.
- **Lacunas:** sem loader ligado, a rota responde lacuna nomeada. Nomes exatos
  de coluna/conta do RREO variam por exercício/ente: o loader deve confirmar
  coluna e linha de total no anexo real antes de publicar (o núcleo recusa
  ambiguidade em vez de chutar).

## Item 12 — Saúde da cidade em indicadores

- **Entregue:** catálogo oficial (`CATALOGO_SAUDE_CIDADE`: cobertura APS,
  mortalidade infantil, leitos SUS/mil hab., cobertura vacinal infantil) com
  unidade/definição/órgão/faixa; `montarSaudeCidade` + `SaudeCidade`.
- **Evidência/guardas:** valor sem ano, sem unidade, sem definição, com
  unidade/definição divergente do catálogo, fora da faixa ou sem fonte oficial
  é **recusado com motivos** (`recusados`); item do catálogo sem valor vira
  lacuna nomeada (valor `null`, nunca zero); duplicata recusada.
- **Lacunas:** nenhum valor importado ainda. Definições do catálogo precisam
  ser conferidas contra o dicionário oficial da base carregada
  (SIM/SINASC, e-Gestor APS, CNES, SI-PNI) — divergência é recusada pelo
  validador, não ajustada em silêncio.

## Item 13 — Educação da cidade (IDEB e matrícula)

- **Entregue:** `montarEducacaoCidade` + `EducacaoCidade`, com ano, etapa e
  rede obrigatórios; IDEB 0–10 e matrícula inteira ≥ 0 validados.
- **Evidência/guardas:** IDEB é **bianual**: ano sem divulgação é lacuna
  explícita citando os anos disponíveis; série contém só pontos observados;
  `interpolarIdeb()` recusa interpolação/projeção/repetição por desenho
  (teste trava). Sem etapa/rede/ano/fonte ⇒ registro recusado.
- **Lacunas:** sem loader INEP ligado, rota responde lacuna (IDEB `null`,
  série vazia). Limitações exibidas: IDEB combina proficiência+fluxo;
  matrícula ≠ frequência/conclusão.

## Item 14 — Segurança da cidade

- **Entregue:** `montarSegurancaCidade` + `SegurancaCidade`: ocorrência só
  oficial com definição, período rotulado e fonte; contagem e, quando cabível,
  taxa por 100 mil com fórmula visível.
- **Evidência/guardas:** **sem ranking** (`ranking: null` + nota;
  `rankingSegurancaCidade()` recusa; saída não é ordenada por valor); rótulo/
  definição com linguagem sensacionalista/de medo é recusado (lista de termos
  em código — usar o termo oficial neutro); **taxa só com população oficial
  do mesmo ano** (população de outro ano ⇒ contagem fica, taxa vira lacuna);
  sem dado ≠ zero ocorrências.
- **Lacunas:** sem loader (MJ/SINESP ou base oficial estadual) ligado, rota
  responde lacuna. Definições variam entre bases: cada registro carrega a
  definição da própria fonte; comparação entre cidades só pela regra comum.

## Item 15 — Saneamento e água

- **Entregue:** catálogo (`CATALOGO_SANEAMENTO_CIDADE`: cobertura de água,
  cobertura de coleta de esgoto, esgoto tratado) com definição e **o que
  conta como atendido** em linguagem simples; `montarSaneamentoCidade` +
  `SaneamentoCidade`.
- **Evidência/guardas:** percentual fora de 0–100, sem ano/definição/fonte ou
  de outro município/ano é recusado (média estadual não substitui o
  município); município sem dado tem **lacuna nomeada** (nome/UF/IBGE/ano),
  nunca 0%.
- **Lacunas:** sem loader SNIS/SINISA ligado, rota responde lacuna nomeada.
  Conferir definições contra o glossário oficial do ano carregado antes de
  publicar.

## Como montar (coordenador)

```ts
// server/index.ts
import { registerLista4Rodada3Routes } from "./lista4/rodada3/routes";
registerLista4Rodada3Routes(app);            // lacuna explícita
registerLista4Rodada3Routes(app, providers); // loaders reais pós-deploy
```

Rotas `GET /api/lista4/rodada3/{orcamento,saude,educacao,seguranca,saneamento}`
com query `ibge` (7 dígitos), `nome`, `uf`, `ano`; orçamento aceita
`bimestre` (padrão 6); educação aceita `etapa`/`rede` (padrão
`anos-iniciais-fundamental`/`municipal`). Query inválida ⇒ 400.

```tsx
import { OrcamentoCidade, SaudeCidade, EducacaoCidade, SegurancaCidade, SaneamentoCidade }
  from "@/components/lista4/rodada3";
```

Providers (`Lista4Rodada3Providers`) devolvem registros crus já coletados de
fonte oficial; a validação roda no núcleo puro desta rodada.

## Pendências pós-deploy (loaders)

1. **Siconfi/RREO:** loader por ente/exercício/bimestre reusando
   `fetchRreo` (`server/fiscal/siconfi.ts`) para Anexos 01 e 02, com cache e
   confirmação de coluna/linha de total por exercício; registrar fonte com
   data de coleta.
2. **DATASUS/MS:** importação dos indicadores do catálogo (SIM/SINASC,
   e-Gestor APS, CNES, SI-PNI) conferindo definição/unidade contra o
   dicionário oficial; atualizar o catálogo se a metodologia mudar.
3. **INEP:** IDEB por município/etapa/rede (só anos divulgados) e matrícula do
   Censo Escolar, com etapa/rede explícitas.
4. **Segurança:** base oficial (MJ/SINESP e/ou estadual) com definição por
   indicador + população oficial IBGE do mesmo ano para a taxa.
5. **SNIS/SINISA:** cobertura de água/esgoto/tratamento por município,
   conferindo o glossário do ano; município sem declaração permanece em
   lacuna nomeada.
6. Ligar providers no `server/index.ts`, páginas no `client/App.tsx` e
   conferir responsivo/acessibilidade na integração (componentes já usam
   tabelas com rolagem horizontal e `min-w-0`).

## Validação

- `npx vitest --run server/lista4/rodada3 client/components/lista4/rodada3`:
  3 arquivos, 19 testes, todos passando (fórmula/não-duplicidade/sem-total,
  indicador sem ano/definição recusado, IDEB sem interpolação, segurança sem
  ranking e taxa só com população do mesmo ano, saneamento com definição e
  lacuna nomeada, rotas sem provider em lacuna, componentes).
- Typecheck (`npx tsc --noEmit`, repo inteiro): nenhum erro nas áreas desta
  rodada; o único erro apontado foi em `server/lista4/rodada4/index.ts`
  (rodada paralela, fora do escopo — não editado aqui).
