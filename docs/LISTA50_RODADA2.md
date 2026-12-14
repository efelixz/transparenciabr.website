# Lista 50 · Rodada 2 (itens 11–20) — ligar ao perfil/produto o que as listas anteriores criaram

Camada de **ligação**: nenhum módulo foi recriado. Ficha 30s, voto decisivo e
quem-financia (lista 4), comparador/promessas/discurso×voto (rodada 2),
linha do tempo/card (rodada 4), busca/eleição (lista 2) e calendário
eleitoral (lista 3) ganham contrato único de loaders, rotas próprias,
agregador de perfil e componentes com fetch — sempre com lacuna nomeada
quando o loader não existe, devolve vazio ou falha. Gate editorial intacto;
nenhum envio externo; nada persistido.

Arquivos novos (só estes):

- `server/lista50/rodada2/` — `contratos.ts` (loaders/envelope),
  `perfil.ts` (11–14, 17, 18 + agregador), `revisao.ts` (15/16 + fila),
  `eleicao.ts` (20), `busca.ts` (19), `index.ts` (rotas), specs.
- `client/components/lista50/rodada2/` — `tipos.ts`, `componentes.tsx`
  (`PerfilLigado`, `ComparadorLigado`, `BuscaNaturalLigada`,
  `ModoEleicaoLigado`), `index.ts`, spec.
- Este documento.

## Tabela item / status / evidência / lacuna

| Item | Status da ligação | Evidência (código/teste) | Lacuna nomeada (o que falta p/ dado real) |
|---|---|---|---|
| 11 Ficha 30s ligada ao perfil | Ligada (bloco + rota + componente) | `blocoFicha30s` reaproveita `montarFicha30s`; `GET /perfil/:idOuSlug/ficha`; `Ficha30Segundos` no `PerfilLigado`; spec "sem loaders = lacuna" | `carregarFicha` não injetado: campos/indicadores aparecem como lacuna. Pós-deploy: loader a partir do detalhe oficial do perfil (campo só com fonte oficial) |
| 12 Comparador lado a lado ligado | Ligado (rota + componente) | `montarComparadorLigado` valida fonte/período por lado; `GET /comparador?a=&b=`; `ComparadorLigado` → `ComparadorPoliticos`/`montarComparacao` existentes; spec campo sem fonte = lacuna | `carregarPerfilComparavel` não injetado. Pós-deploy: loader sobre a lista de políticos existente + campos extras (presença/patrimônio/votos) sempre com fonte+período |
| 13 Voto decisivo ligado | Ligado (bloco + rota + componente) | `blocoVotoDecisivo` reaproveita `avaliarVotosDecisivos`; indeterminadas contadas e ditas | `carregarVotacoes` não injetado (placar oficial + regra de maioria por votação). Pós-deploy: importar placar/regra das votações nominais já coletadas; sem regra, continua indeterminado |
| 14 Quem financia quem ligado | Ligado (bloco + rota + componente) | `blocoQuemFinancia` filtra por `candidatoId`; só aresta documentada (validação do módulo); teste de rota prova que documento do doador **não vaza** na resposta | `carregarDoacoes` não injetado. Pós-deploy: loader sobre doações TSE importadas (`db:pg:import:tse:donations:2022/2024`) com vínculo candidato↔perfil verificado |
| 15 Promessas com fila de revisão | Ligado (público gated + fila gated) | `ligarPromessas`: status terminal sem transição com evidência+revisor+contraditório **sai do público** e entra na fila; prazo vencido gera fila, nunca muda status; `GET /fila-revisao/:idOuSlug` = 403 sem `autorizarFilaRevisao` | `carregarPromessas` não injetado (existe `createPgPromessasStore().listarPorSlug`, hoje ligado só à rota antiga). Cadastro de promessa continua só admin; sem promessa documentada, lacuna |
| 16 Discurso × voto com revisão | Ligado (público redigido + fila gated) | `ligarDiscursoVoto`: `rotuloAutomatico: null` sempre; lado sem fonte/data válidos é redigido do público; fila pede contexto revisado + leitura assinada | `carregarDiscursoVoto` não injetado: não há pares posição×voto documentados na base. Pós-deploy: curadoria editorial dos pares (posição com fonte+data × voto nominal oficial) |
| 17 Linha do tempo ligada | Ligada (bloco + rota + componente) | `blocoLinhaDoTempo` reaproveita `buildPersonTimeline`; oficial × imprensa contados e rotulados separados; sem-data fora da cronologia | `carregarLinhaDoTempo` não injetado. Pós-deploy: loader dos blocos já coletados na ficha (cargos/eleições/votos/processos) + camada de notícias rotulada |
| 18 Card compartilhável ligado | Ligado (metadados + SVG) | `montarCardLigado` exige data real + `sourceUrl` oficial além das guardas do gerador; `GET /perfil/:idOuSlug/card.svg` = 422 com faltantes sem dado; SVG traz fonte+URL no rodapé | `carregarVotoCard` não injetado (a rota antiga `/api/como-votou.svg` segue com resolver `null`). Pós-deploy: resolver voto nominal importado por político/matéria |
| 19 Busca em linguagem natural ligada | Ligada (rota + componente) | `buscarLigado` sobre o parser determinístico existente; fora de escopo = lacuna + `perguntasSuportadas`; exemplos do componente vêm do servidor (sem duplicar a lista) | Loaders da busca (`deps.busca`) não injetados: intenção reconhecida sem loader responde lacuna nomeada. Pós-deploy: ligar votos nominais/PNCP e os delegados imposto/supersalários/empresa |
| 20 Modo eleição com calendário oficial TSE | Ligado (rota + componente) | `montarModoEleicao`: calendário Res. TSE 23.760/2026 + eventos só `.jus.br` (descartados contados) + orientação sem dado pessoal; `?cpf=` etc. = 400 | `carregarCandidatos`/`carregarEventosEleitorais` não injetados: candidaturas em lacuna (pré-candidato de imprensa nunca entra). Pós-deploy: importação do registro oficial TSE quando houver eleição vigente |

## Instruções de fiação (integração — arquivos compartilhados, fora desta rodada)

1. **Servidor** (`server/index.ts`, junto às outras listas):
   ```ts
   import { registerLista50Rodada2Routes } from "./lista50/rodada2";
   registerLista50Rodada2Routes(app, {
     resolverIdentidade,        // id-ou-slug → { politicoId, slug, nome } (base de políticos)
     carregarFicha,             // 11 · detalhe oficial → EntradaFicha30s
     carregarPerfilComparavel,  // 12 · PoliticianListItem + campos extras c/ fonte
     carregarVotacoes,          // 13 · placar oficial + regra de maioria
     carregarDoacoes,           // 14 · doações TSE importadas (sem documento)
     carregarPromessas: (slug) => createPgPromessasStore().listarPorSlug(slug), // 15
     carregarDiscursoVoto,      // 16 · pares curados editorialmente
     carregarLinhaDoTempo,      // 17 · blocos da ficha + notícias rotuladas
     carregarVotoCard,          // 18 · voto nominal importado escolhido
     busca: { carregarVotos, carregarContratosLocalidade, /* delegados */ }, // 19
     carregarCandidatos,        // 20 · registro oficial TSE
     carregarEventosEleitorais, // 20 · eventos TRE/UF brutos (validados .jus.br)
     autorizarFilaRevisao: async (req) => Boolean((await sessionUser(req as any))?.isAdmin),
   });
   ```
   Sem nenhum loader, montar mesmo assim: todas as leituras respondem
   lacuna nomeada (200) e a fila responde 403 — é o estado honesto atual.
2. **Perfil** (`client/pages/PoliticoProfile.tsx`): importar
   `PerfilLigado` de `@/components/lista50/rodada2` e renderizar
   `<PerfilLigado idOuSlug={slug} />` numa seção própria (abaixo dos votos
   nominais). Ele busca `/api/lista50/rodada2/perfil/:slug` e mostra os 7
   blocos com estado/lacunas; não precisa de props de dado.
3. **Comparador** (página/rota de comparação, ex. a partir de `Politicos`):
   `<ComparadorLigado a={slugA} b={slugB} />`.
4. **Busca** (home/busca): `<BuscaNaturalLigada />` (exemplos e fora de
   escopo vêm do servidor).
5. **Modo eleição** (página eleitoral/home em período eleitoral):
   `<ModoEleicaoLigado uf={ufDoEleitor} municipio={cidade} />` — só UF e
   município; nunca título/CPF/nome.

## Comandos pós-deploy (dado real, quando os loaders forem ligados)

- Doações (14): `npm run db:pg:import:tse:donations:2022` / `:2024`
  (scripts já existentes) + vínculo candidato↔perfil verificado.
- Votos/placar (13/18/19): importação de votações nominais já existente
  (`db:pg:import:votes`, `db:pg:import:senate-votes`) + regra de maioria
  por votação a partir da fonte oficial da casa.
- Candidaturas (20): importação do registro oficial TSE da eleição vigente
  (`db:pg:import:tse:geral-2026` quando aplicável); antes das convenções,
  o estado correto é o de preparação com calendário — sem lista.
- Promessas/discurso (15/16): sem comando — é curadoria editorial com
  evidência, contraditório e revisor identificado (gate existente).

## Testes desta rodada

- `server/lista50/rodada2/rodada2.spec.ts` — ligação sem loaders, gate de
  promessas (status sem prova fora do público), discurso sem rótulo
  automático e com redação, comparador/card com fonte, busca fora de
  escopo, modo eleição com calendário TSE e descarte sem `.jus.br`.
- `server/lista50/rodada2/rotas.spec.ts` — rotas sem loaders (lacuna/400/
  403/422) e com loaders (identidade, documento nunca exposto, SVG com
  fonte, fila só autorizada).
- `client/components/lista50/rodada2/rodada2.spec.tsx` — perfil em lacuna,
  erro de rede honesto, comparador sem perfis, busca fora de escopo,
  modo eleição com lacunas.
