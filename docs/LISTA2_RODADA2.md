# Lista 2 · Rodada 2 — itens 6 a 10 (2026-12-12)

Implementação local isolada, sem commit/push/deploy. Código em
`server/lista2/rodada2/` e `client/components/lista2/rodada2/`.
Reutiliza: `server/rodada2/fonte.ts` (fonte documental), o modelo de
contratos PNCP (`server/postgres/pncp.ts`), o formato SGS/BCB de
`server/economy/sources.ts` e o componente `ComoIssoTeAfeta` existente.
Regra geral: fato só com fonte oficial/documento; lacuna explícita;
proximidade não é acusação; nenhum número inventado.

## Montagem (coordenador)

```ts
// server/index.ts
import { registerLista2Rodada2Routes } from "./lista2/rodada2/routes";
registerLista2Rodada2Routes(app); // sem providers: lacuna explícita
// pós-deploy, com loaders reais:
registerLista2Rodada2Routes(app, { relacoes, licitacoes, diarioOficial, leisVigencia, dividaPublica });
```

Rotas: `GET /api/lista2/rodada2/relacoes`,
`GET /api/lista2/rodada2/licitacoes/:uf/:ibgeId`,
`GET /api/lista2/rodada2/diario-oficial`,
`GET /api/lista2/rodada2/leis/vigencia`,
`GET /api/lista2/rodada2/divida-publica` (+ POSTs de validação/cálculo puro,
sem gravar nada). Componentes exportados de
`client/components/lista2/rodada2/index.ts` — montar nas páginas só com
provider real ligado, para não exibir lacuna como se fosse a ficha.

## Item 6 — Rede de relações doador–empresa–contrato–político

- Entregue: `relacoes.ts` (`montarRede`) + `RedeRelacoes.tsx` (grafo SVG
  decorativo + lista equivalente acessível). Aresta exige tipo, data, fonte
  oficial/documento público e descrição neutra; fundamento proximidade/nome
  parecido/mesmo endereço é recusado; notícia sozinha não sustenta; termo
  acusatório rejeita a aresta; CPF bruto recusado (só `cpf_hash`/id oficial);
  aviso "relação não é acusação" em toda saída; nós sem documento ficam
  listados à parte, sem ligação inferida.
- Lacuna: nenhum loader ligado — falta ligar doações TSE, contratos PNCP e
  vínculos societários já coletados (com identificador verificado, nunca
  casamento por nome; vínculo federal↔TSE segue decisão pendente).
- Pós-deploy: provider a partir das tabelas existentes + revisão editorial
  das descrições antes de exibir em perfil.

## Item 7 — Licitações da cidade (PNCP)

- Entregue: `licitacoes.ts` — parser de contratação PNCP (identificador
  `-1-` conferido contra órgão/ano/sequencial, como contratos usam `-2-`),
  valor/prazo/modalidade com lacuna quando ausentes, estado
  aberta/encerrada/sem_prazo_publicado, filtro por cidade (IBGE; nome+UF só
  sem IBGE no registro e rotulado), loader com fetch/URL injetados e
  contagem de descartados, alerta local (assinatura opt-in + outbox interno
  deduplicado, `envioExterno: "nenhum"`). Vencedor só com resultado publicado
  com fonte oficial. Componente `LicitacoesCidade.tsx` (tabela acessível).
- Lacuna: endpoint exato da API de consulta do PNCP e a coleta de resultados
  (itens/vencedor) precisam ser confirmados em staging — o loader não afirma
  endpoint não verificado; sem provider, a rota responde lacuna.
- Pós-deploy: confirmar endpoint/janela de coleta, persistir assinaturas e
  outbox (hoje modelo em memória), ligar à caixa interna de notificações.

## Item 8 — Diário Oficial traduzido

- Entregue: `diarioOficial.ts` — coletor/parser de lote (rejeita fonte não
  oficial, duplicada, data inválida) e resumo por regras determinísticas
  (template por tipo de ato, só campos estruturados), rotulado
  "Interpretação automática por regras — não é a fonte", com fato e link
  oficial separados. Sem campos estruturados, resumo é lacuna. Lei/decreto/
  portaria nunca presumem vigência no resumo. Componente
  `DiarioOficialTraduzido.tsx`.
- Lacuna: nenhum coletor de Diário Oficial real ligado (DOU/estaduais/
  municipais têm formatos próprios); extração de campos estruturados do
  texto oficial ainda não existe.
- Pós-deploy: escolher a primeira fonte (ex.: DOU), coletor com URL oficial
  por ato, revisão amostral dos templates antes de publicar.

## Item 9 — Calendário de leis que entram em vigor

- Entregue: `vigenciaLeis.ts` — vigência só com fonte oficial + trecho
  literal do texto de vigência + regra estruturada (data expressa, vacatio
  em dias, na publicação); caso contrário `vigencia_nao_confirmada`, fora do
  calendário datado. "Quem afeta" só com fonte oficial por grupo.
  `montarComoIssoTeAfetaLei` espelha a estrutura do componente existente
  (fato com fonte, incertezas, `reviewed: false`). Componente
  `CalendarioVigencia.tsx` reutiliza `ComoIssoTeAfeta`.
- Lacuna: nenhuma lei coletada com trecho de vigência; contagem de vacatio é
  soma simples de dias (prazos processuais conferidos no texto).
- Pós-deploy: coletar leis recentes com artigo de vigência, estruturar a
  regra com revisão humana antes de exibir data.

## Item 10 — Dívida pública e juros (Tesouro/BCB)

- Entregue: `dividaPublica.ts` — parser SGS/BCB e de linhas do Tesouro com
  unidade declarada obrigatória (sem unidade conhecida, recusa), estoque,
  juros do período, custo por dia (juros ÷ dias, fórmula visível) e custo
  por habitante só com população oficial do mesmo ano (ano incompatível ou
  ausência = lacuna). Valor sem fonte oficial não é exibido. Componente
  `DividaPublica.tsx` com aviso e lacunas.
- Lacuna: código da série SGS/quadro do Tesouro que representa estoque e
  juros não foi afirmado aqui — confirmar na fonte oficial em staging antes
  de ligar o loader e publicar número; população nacional oficial do ano
  precisa vir da série IBGE já usada no projeto.
- Pós-deploy: ligar loader com série confirmada + população IBGE do mesmo
  ano, validar contra a publicação oficial do mês.

## Testes

`npx vitest --run server/lista2/rodada2 client/components/lista2/rodada2`:
**7 arquivos, 30 testes, todos passando** (fixtures fictícias rotuladas).
`npx tsc --noEmit`: **0 erros nos arquivos desta rodada**; 2 erros em
`server/lista2/rodada3/` (rodada paralela, alheios a esta entrega).
