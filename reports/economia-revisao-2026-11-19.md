# Revisão da Economia — 19/11/2026

## Entrega

A página `/economia` foi reconstruída com tema azul escuro e âmbar, tipografia maior, cartões espaçados, filtros e estados explícitos de carregamento e falha. Os modais têm cabeçalho, fechamento acessível, rolagem interna, gráfico com períodos reais, tabela alternativa e explicações sobre definição, impacto, comparação e limites de cada série. A conferência visual incluiu desktop, viewport de 390 px, filtros, modal e expansão das propostas, sem transbordamento horizontal observado.

Capturas: [página](economia-novo-layout.jpg) e [modal](economia-modal.jpg).

## Dados observados na coleta

| Indicador | Valor | Referência |
|---|---:|---|
| IPCA acumulado em 12 meses | 4,63% | outubro/2026 |
| IPCA mensal | 0,14% | outubro/2026 |
| Meta Selic | 13,75% a.a. | 19/11/2026 |
| Dólar comercial, venda | R$ 5,8889 | 19/11/2026 |
| Taxa de desocupação | 5,2% | trimestre móvel encerrado em setembro/2026 |
| PIB nominal trimestral | R$ 3,43 trilhões | 2º trimestre/2026 |
| Variação real do PIB acumulada em quatro trimestres | 1,9% | 2º trimestre/2026 |

As sete consultas terminaram sem erro. Os valores não têm todos a mesma referência temporal. A coleta recente não transforma um dado trimestral em observação diária.

Fontes: IBGE/SIDRA, tabelas 1737 (variáveis 2265 e 63), 6381 (4099), 1846 (585, categoria de PIB 90707) e 5932 (6562); Banco Central/SGS, séries 432 e 1. URLs efetivamente consultadas e pontos ficam nos metadados do banco. Ver também [Contas Nacionais Trimestrais](https://www.ibge.gov.br/estatisticas/economicas/servicos/9300-contas-nacionais-trimestrais.html?lang=pt-BR) e [catálogo da meta Selic](https://dadosabertos.bcb.gov.br/dataset/432-taxa-de-juros---meta-selic-definida-pelo-copom).

O coletor valida variável, território nacional, datas, unidade e categoria do PIB. Valores ausentes não viram zero. Datas futuras do SGS são descartadas, inclusive ao ler registros persistidos. A janela de consulta alcança o dia seguinte para incluir o dia corrente, mas somente observações até a data atual em São Paulo são aceitas. IPCA mensal e acumulado permanecem separados; PIB nominal não é apresentado como crescimento real. Gráficos não usam pontos sintéticos.

Falhas preservam a última observação verificada e sua data original, registrando a tentativa e o erro separadamente. A sinalização de desatualização se refere à consulta da fonte, com limites explícitos por série; não à frequência de publicação do indicador.

## Propostas e análise diária

O worker prepara uma edição por dia de São Paulo e versão metodológica. Cada edição preserva uma cópia dos dados usados, referências e hash dos insumos. A interface oferece as últimas 30 datas armazenadas. `--force-ai` substitui explicitamente a edição do mesmo dia; não cria histórico intradiário imutável.

As três linhas iniciais são qualificação vinculada à demanda local, avaliação de gastos e projetos existentes, e diagnóstico de gargalos de oferta. Cada proposta apresenta ação, justificativa, indicadores usados, competência institucional, custo não estimado, riscos, alternativa, métricas, horizonte, efeitos distributivos e evidências ainda necessárias. São propostas exploratórias: não constituem plano oficial completo, estimativa fiscal ou garantia de impacto.

O [guia federal de avaliação ex ante](https://www.gov.br/planejamento/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/cmap/publicacoes/guias/avaliacao_de_politicas_publicas_exante.pdf) orienta a estrutura metodológica; sua referência não comprova a eficácia específica das propostas.

A integração generativa consulta modelos disponíveis no provedor, mantém a chave no servidor e valida a resposta com esquema restrito. Campos quantitativos, custos e evidências não podem ser livremente inventados pelo modelo. O endpoint público não oferece geração paga sob demanda.

**Limitação verificada:** o provedor recusou a credencial local com `API_KEY_INVALID` (HTTP 400). A edição atual está corretamente marcada como análise por regras, com modelo nulo. A geração real ainda depende de substituir `GOOGLE_GEMINI_API_KEY` na configuração privada por uma credencial válida. Não publicar nem enviar a chave em mensagens. O fluxo generativo não foi validado com sucesso ponta a ponta.

## Operação e verificação

- Migração PostgreSQL executada: metadados das séries e tabela de edições diárias.
- `pnpm economy:refresh`: atualiza fontes; `pnpm economy:refresh --force-ai`: também regenera a edição atual.
- Servidor ativo: verificação do worker a cada 15 minutos, consultas a cada três horas e edição diária. Não foi criado agendamento externo.
- Testes cobrem identidade das séries, datas futuras/inválidas, valores ausentes, unidades, cálculo de diferenças, validação de propostas, histórico, falha HTTP e interação com o modal.
- Coleta resumida em `economia-coleta.json`; verificação da API em `economia-dashboard-smoke.json`; log final de TypeScript, testes e build em `economia-check.log`.
