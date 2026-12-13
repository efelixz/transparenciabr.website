# Lista 3 · Rodada 3 — itens 11 a 15 (2026-12-13)

Implementação local isolada, sem commit/push/deploy. Código em
`server/lista3/rodada3/` e `client/components/lista3/rodada3/`.
Não toca `server/blog/`, `shared/blog.ts`, notícias, `server/index.ts`
nem `client/App.tsx`. Reutiliza `server/rodada2/fonte.ts` (fonte
documental) e o glossário existente
(`client/components/lista2/rodada4/glossario.ts` via `TextoComGlossario`).
Regra geral: fato só com fonte oficial; lacuna explícita; nenhum dado
inventado; nenhum envio externo; nenhum dado pessoal coletado.

## Montagem (coordenador)

```ts
// server/index.ts
import { registerLista3Rodada3Routes } from "./lista3/rodada3/routes";
registerLista3Rodada3Routes(app); // sem providers: lacuna explícita
// pós-deploy, com loaders reais:
registerLista3Rodada3Routes(app, { alertasClima, calendarioEleitoral, beneficios, concursos });
```

Rotas: `GET /api/lista3/rodada3/alertas-clima?uf=&municipioIbgeId=`,
`GET /api/lista3/rodada3/calendario-eleitoral?uf=`,
`POST /api/lista3/rodada3/calendario-eleitoral/local-votacao`,
`GET /api/lista3/rodada3/processo` (lacuna sem fonte ligada),
`POST /api/lista3/rodada3/processo/traduzir` (puro),
`GET /api/lista3/rodada3/beneficios`,
`POST /api/lista3/rodada3/beneficios/triagem` (puro),
`GET /api/lista3/rodada3/concursos?uf=&cidade=&municipioIbgeId=&escolaridade=&incluirExpirados=true`.
Componentes exportados de `client/components/lista3/rodada3/index.ts` —
montar nas páginas só com provider real ligado, para não exibir lacuna
como se fosse a ficha.

## Item 11 — Alertas chuva/enchente (INMET/Defesa Civil)

- Entregue: `alertasClima.ts` — parser exige fonte oficial em domínio
  `.gov.br`, área/severidade (amarelo/laranja/vermelho/informativo)/
  início/validade do aviso; validade ausente = lacuna e estado
  `sem_validade_publicada` (nunca afirmado vigente); vencido =
  `expirado`, rotulado e separado em histórico só oficial; filtro por
  UF/município IBGE; loader com fetch/URL injetados e contagem de
  descartados; aviso de emergência (193/199) e de que o portal não
  envia e-mail/SMS/push. Componente `AlertasClima.tsx`.
- Lacuna: nenhum loader ligado — endpoint/formato exato do INMET e da
  Defesa Civil (nacional/estadual/municipal) a confirmar em staging;
  sem provider, a rota responde lacuna ("ausência não prova…").
- Pós-deploy: confirmar fonte oficial primária, mapear o payload real
  para o parser, definir janela de retenção do histórico.

## Item 12 — Calendário eleitoral personalizado (TSE)

- Entregue: `calendarioEleitoral.ts` — evento só com fonte oficial da
  Justiça Eleitoral (`.jus.br`); data sem fonte oficial não é afirmada
  (vai para `semDataConfirmada` com lacuna, fora da lista datada);
  personalização só por UF; documentos apenas os citados nas fontes;
  `orientacaoLocalVotacao` aceita só UF/município e RECUSA título de
  eleitor/CPF/nome/zona/seção (400), orientando a consulta no TSE/
  e-Título/TRE. Componente `CalendarioEleitoral.tsx`.
- Lacuna: nenhum evento coletado — calendário oficial do TSE/TRE
  precisa ser coletado com URL por evento antes de exibir prazo.
- Pós-deploy: coletor do calendário oficial + revisão humana das datas
  antes de publicar; nunca consultar local de votação de ninguém.

## Item 13 — Processo em linguagem simples (DataJud/tribunal)

- Entregue: `processoSimples.ts` — número CNJ validado com dígito
  verificador (módulo 97); fonte oficial `.jus.br` obrigatória;
  segredo de justiça (`nivelSigilo > 0`/flag) = lacuna total, sem
  andamento/partes; CPF mascarado em qualquer texto (e nunca propagado),
  e-mail/telefone mascarados, nome de parte particular só com iniciais
  (nome completo só com flag de figura pública no exercício); tradução
  do andamento por regras ao lado do texto oficial, movimento
  desconhecido rotulado sem inventar significado; glossário processual
  local + glossário geral existente reutilizado no componente
  `ProcessoSimples.tsx` (tabela acessível). Loader com fetch injetado.
- Lacuna: consulta não ligada — endpoint/credencial do DataJud e
  mapeamento do `_source` real a confirmar em staging; flag de figura
  pública precisa vir de curadoria, nunca inferida por nome.
- Pós-deploy: ligar DataJud com chave própria (segredo fora do chat),
  validar mascaramento em amostra real, revisão jurídica amostral das
  traduções.

## Item 14 — Benefícios sociais (triagem orientativa)

- Entregue: `beneficios.ts` — catálogo só com regra oficial citada
  (`.gov.br`) e link oficial de inscrição/informação; nenhum benefício
  ou regra hardcoded; critérios só em faixas/categorias (campo sensível
  no critério descarta o benefício); triagem pura, sem gravar nada,
  recusa resposta sensível ou fora dos critérios; resultado sempre
  orientativo terminando em "pode ter direito, confirme no órgão" —
  nunca decide elegibilidade. Componente `BeneficiosSociais.tsx`.
- Lacuna: catálogo vazio — regras oficiais vigentes de cada programa
  precisam ser coletadas/citadas do órgão antes de qualquer triagem.
- Pós-deploy: curadoria do catálogo com data de vigência da regra e
  revisão periódica; manter respostas só em faixas, sem persistência.

## Item 15 — Concursos/vagas públicas

- Entregue: `concursos.ts` — edital só com fonte oficial/documento
  público e link oficial do edital; salário/vagas/prazo ausentes =
  lacuna (null), nunca zero/estimativa; expirado rotulado e fora da
  listagem padrão (`expiradosOcultos` contado; só com
  `incluirExpirados=true`); filtro cidade (IBGE; nome+UF rotulado) e
  escolaridade; loader com fetch/URL injetados. Componente
  `ConcursosPublicos.tsx` (tabela acessível).
- Lacuna: nenhuma fonte de editais ligada — diários oficiais/órgãos têm
  formatos próprios; sem provider, a rota responde lacuna.
- Pós-deploy: escolher a primeira fonte oficial de editais, coletor com
  link por edital, deduplicação e expiração automática pelo prazo.

## Testes

`npx vitest --run server/lista3/rodada3 client/components/lista3/rodada3`:
**3 arquivos, 18 testes, todos passando** (fixtures fictícias rotuladas).
`npx tsc --noEmit`: **0 erros** (repo inteiro, no momento da rodada).
Sem build completo, conforme o escopo.
