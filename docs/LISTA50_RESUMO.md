# Lista 50 — resumo (2026-12-13)

50 melhorias implementadas localmente em 5 rodadas de 10, sem commit/push/deploy
nesta etapa. Regras mantidas: nenhum dado inventado, fato só com fonte oficial,
imprensa separada e rotulada, lacuna nomeada, nenhum envio externo, gate
editorial intacto. Detalhe por rodada: `LISTA50_RODADA1.md` … `LISTA50_RODADA5.md`.
Atualização diária: ver `ATUALIZACAO_DIARIA.md`.

Integração: rotas das rodadas 2–5 montadas em `server/index.ts`
(`/api/lista50/rodada2/*`, `/api/lista50/rodada3/*`, rodada 4 e
`/api/lista50/rodada5`); sem loaders ligados, leituras respondem lacuna
honesta e a fila de revisão fica gated. Componentes de perfil/município/
blog prontos para ligação nas páginas pelos docs de cada rodada.

| # | Item | Status | Evidência | Lacuna principal |
|---|---|---|---|---|
| 1 | Importação inicial guiada | Orquestrador 9 etapas + CLI | `--plano` ao vivo, testes | Migração/presença/gastos sem executor, comando equivalente |
| 2 | Executivo no auto-sync | Cadências diária/semanal/eleitoral | Testes rodada 1 | Registrar no autoSync compartilhado |
| 3 | Governadores | Avaliação 27 UFs | Testes | Sem coletor estadual: eleito ≠ exercício confirmado |
| 4 | Presidências Câmara/Senado | Avaliação 1 titular ou lacuna | Testes | APIs não validadas ao vivo (proxy 403) |
| 5 | STF/PGR/Banco Central | Avaliação com fonte esperada | Testes | 403/JS/sem titular no padrão |
| 6 | Vínculo federal→TSE | Decisão documentada, homônimo bloqueado | Teste homônimo | Vínculo só SQ/hash CPF/revisão com evidência |
| 7 | Patrimônio/doações | Portão só vinculados | Testes | Depende do item 6 |
| 8 | Presença oficial | Voto recusado, % só com denominador | Testes | Arquivo Câmara sem denominador |
| 9 | Gastos por pessoa | Categorias separadas, sem total geral | Teste sem total | Loader por pessoa pós-deploy |
| 10 | Idade dos dados por fonte | Contrato + componente | Testes 2 lados | Ligar nas páginas |
| 11 | Ficha 30s | Bloco+rota+componente | Testes rodada 2 | Loader não injetado |
| 12 | Comparador | Valida fonte/período por lado | Testes | Loader comparável |
| 13 | Voto decisivo | Indeterminadas contadas | Testes | Placar+regra por votação |
| 14 | Quem financia quem | Só aresta documentada | Teste anti-vazamento | Doações TSE + vínculo |
| 15 | Promessas + fila | Terminal sem revisão sai do público | Gate testado | Loader de promessas |
| 16 | Discurso × voto | Rótulo automático sempre null | Testes | Curadoria de pares |
| 17 | Linha do tempo | Oficial × imprensa separados | Testes | Loader |
| 18 | Card compartilhável | SVG exige fonte+data, 422 sem | Testes | Loader de voto |
| 19 | Busca linguagem natural | Determinística, fora de escopo honesto | Testes | Loaders de busca |
| 20 | Modo eleição | Calendário TSE, só .jus.br, sem dado pessoal | Testes | Candidatos/eventos |
| 21 | Página município | Agregador anti-piloto | Teste sem vazamento | Nome/UF via IBGE na rota |
| 22 | Orçamento cidade | Siconfi RREO, fórmula visível | Testes | Coluna de execução nos dados |
| 23 | Contratos ranking | public_contracts, contratado≠pago | Testes | Casamento por nome/UF |
| 24 | Rastro do real | Contrato documenta 1 etapa | Testes | Pagamento/entrega sem loader |
| 25 | Aditivos alerta | Limiar configurável | Parser testado | aditivos desconhecidos = não calculado |
| 26 | Preço referência | Parser só homologado | Testes | Sem tabela de itens |
| 27 | Combustível ANP | Amostra/semana/comparação | Testes | Tabela ausente = indisponível |
| 28 | Transporte além SP | Lacuna + checklist por cidade | Testes | Só SP verificado |
| 29 | Indicadores cidade | 4 áreas com validadores | Testes | Loaders DATASUS/INEP/MJSP/SNIS |
| 30 | Comparação cidades | Mesma régua/ano ou recusa | Testes | Depende do 29 |
| 31 | Coleta blog fontes | Só Agência Brasil coleta | Conferência tentada | Demais fontes desligadas, rede bloqueada aqui |
| 32 | Fila revisão admin | Checklist gate, rejeitar exige motivo, trilha | Testes | Persistência da trilha |
| 33 | Post fontes/divergência | Ausência vira texto honesto | Testes | Coleta nasce sem divergência |
| 34 | Categorias e busca blog | Só publicados, sem acento | Testes | — |
| 35 | RSS/sitemap blog | Só publicado + auditoria vazamento | Teste com rascunho | — |
| 36 | Newsletter de aprovado | Fila local, envio desativado | Testes | Sem provedor, por desenho |
| 37 | Podcast de aprovado | Roteiro, voz genérica só | Testes | Áudio sem provedor |
| 38 | Vídeo curto aprovado | Roteiro + SVG com fonte | Testes | Render posterior |
| 39 | Monitoramento sem promover | promovido=false sempre | Testes | Caminho real é dossiê com gate |
| 40 | Dossiês seed + gate | 4 auditados, confirmados=0 | Testes | Segundo revisor: decisão de Jefferson |
| 41 | Cobertura pública | 16 módulos, validade 30d | Medido | Reverificação manual |
| 42 | Como trabalhamos | 9/9 seções, 0 contato inventado | Auditoria | Telefone/endereço não confirmados |
| 43 | Correção cidadã | Nasce pendente, prova obrigatória | Testes | Flag desligada, revisor |
| 44 | Zeladoria | Agregado anti-vazamento | Teste segredos | Flag desligada, sem foto storage |
| 45 | Alertas opt-in | Fila local dedupe, externo recusado | Testes | Ligar na página cidade |
| 46 | Export CSV/PDF | Anti-fórmula, rodapé fonte+data, teto 5k | Testes | Provedores reais não ligados |
| 47 | Acessibilidade | 31 páginas: 0 alta, 24 média, 221 baixa | Auditoria | Sem leitor de tela real |
| 48 | Responsivo | 173 arquivos, 0 achados estáticos | Matriz 7 larguras | Matriz visual pendente |
| 49 | Desempenho | Inicial 141.759 B gzip / 250.000 | Gate CLI provado | Gate fora do CI, sem campo |
| 50 | SEO entidade | 4 dinâmicas, pré-render 17 rotas | Auditoria títulos | SSR/meta sob demanda é decisão |

## Atualização diária (resumo)

Diário sozinho: políticos federais, executivo, legislativo, votações,
contratos PNCP (auto-sync 09h/20h SP), economia, monitoramento para fila
editorial. Semanal: ANP terça 06:30. Blog só rascunho até revisão.
Manual com comando/frequência em `ATUALIZACAO_DIARIA.md`: TSE, assembleias,
DataJud, gastos, RREO, seed de dossiês e backfills.

## Pendências de Jefferson

Segundo revisor de dossiês; revisor do blog antes de ligar coleta;
flags de escrita pública; provedores de newsletter/TTS; decisão SSR;
rodar importação inicial guiada e coleta inicial pós-deploy.
