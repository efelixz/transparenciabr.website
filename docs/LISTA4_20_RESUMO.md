# Quarta lista de 20 melhorias — resumo (2026-12-13)

Jefferson delegou a escolha ("você escolhe o que é melhor, faça 20
melhorias sem me perguntar"). Lista escolhida por impacto para voto
consciente e utilidade diária, implementada localmente em 4 rodadas,
sem commit/push/deploy nesta rodada e sem nenhum loader real ligado:
código local ≠ cobertura. Sem loader, toda leitura responde lacuna
explícita; cálculo puro funciona; nenhum envio externo; nenhuma escrita
pública sem moderação/gate. Detalhe em `LISTA4_RODADA1.md` …
`LISTA4_RODADA4.md`. Rotas montadas em `server/index.ts` sem loaders.

## Rodada 1 — dinheiro público rastreável (1–5)
1. Rastro do real — origem → empenho/contrato → pagamento → entrega;
   etapa sem documento oficial é lacuna nomeada, nunca entrega afirmada.
2. Contrato explicado em 1 página — objeto, valor, aditivos, vigência e
   fonte PNCP em linguagem simples; campo ausente visível como lacuna.
3. Aditivos que estouram — alerta acima de limiar configurável (padrão
   25%) com fórmula visível; não declara irregularidade.
4. Empresa que mais recebe da sua cidade — ranking PNCP município/ano
   com metodologia, empate compartilhado, contratado ≠ pago.
5. Preço de referência — mediana de itens comparáveis com amostra e
   critério; desvio vs. mediana, nunca "superfaturamento".

## Rodada 2 — político em profundidade (6–10)
6. Ficha em 30 segundos — essencial com fonte, lacunas lado a lado.
7. Patrimônio entre mandatos — variação nominal declarada ao TSE com
   limitações; sem vínculo TSE verificado, bloqueado com lacuna total.
8. Quem financia quem — rede doador→candidato só documentada, PF/PJ
   separados, sem documento exposto, relação não é acusação.
9. Presença real por sessão — só lista oficial explícita, nunca inferida
   de voto; sem denominador oficial, percentual nulo declarado.
10. Voto decisivo — decisivo só com placar oficial + regra de maioria;
    sem regra, indeterminado.

## Rodada 3 — cidade viva (11–15)
11. Orçamento da cidade — receita/despesa por função Siconfi/RREO com
    fórmula e total oficial do anexo, sem duplicar subfunção.
12. Saúde da cidade — catálogo de indicadores oficiais com
    ano/unidade/definição; ausente nunca é zero.
13. Educação da cidade — IDEB/matrícula oficiais com ano e limitação;
    IDEB bianual sem interpolação.
14. Segurança da cidade — ocorrência oficial com definição/período, sem
    ranking sensacionalista; taxa só com população do mesmo ano.
15. Saneamento e água — cobertura oficial com definição do que conta
    como atendido; lacuna nomeada por município.

## Rodada 4 — cidadão no comando (16–20)
16. Comparação de cidades — mesma régua, lacuna não é zero, sem
    vencedora, período divergente não-comparável.
17. Alertas de contrato novo — opt-in local, fila sem envio externo,
    canal externo recusado em código.
18. Exportar ficha CSV/PDF — fonte e data de coleta no rodapé, CSV
    seguro anti-injeção, sem fonte o export é recusado.
19. Acessibilidade reforçada — auditoria estática executável; achado
    real: contraste `destructive` 3,58:1 abaixo de AA; sem teste com
    leitor de tela, conformidade não é prometida.
20. Desempenho e offline leve — orçamento de bundle em código e cache
    seguro; medido: carga inicial 390 KB gzip, acima do orçamento de
    250 KB (lazy-load por rota é a maior alavanca); precache dentro.

## Pendências pós-deploy
Ligar loaders oficiais por item e verificar cada rota pública antes de
qualquer número chegar ao cidadão: PNCP (contratos, aditivos, itens,
ranking por município), emenda/empenho/pagamento/entrega, perfil com
fonte por campo, vínculo federal→TSE (decisão pendente), doações sem
documento, listas oficiais de presença com denominador, regra de
maioria por tipo de matéria, Siconfi, DATASUS/MS, INEP, MJ/SINESP,
SNIS/SINISA, indicadores municipais comparáveis, persistência local dos
alertas, fichas reais no export, correções de acessibilidade em
arquivos compartilhados (token destrutivo, fonte-raiz, rótulos) e
lazy-load para cumprir o orçamento de bundle.
