# Continuação da implementação — 19/11/2026

## Receitas de campanha do TSE

O coletor anterior carregava o ZIP inteiro na memória, usava valores de ponto flutuante, descartava informações de total e podia excluir dados antes de uma falha. Foi substituído por leitura de intervalos HTTP do ZIP, CSV em fluxo e substituição em transação, com trava por ano e atualização idempotente por candidatura/fonte.

| Ano | Itens oficiais lidos | Registros eleitorais com receitas correspondentes |
| --- | ---: | ---: |
| 2024 | 2.041.158 | 63.725 |
| 2026 | 270.021 | 1.622 |

As correspondências usam o identificador da candidatura e o ano da fonte TSE. São registros eleitorais, não pessoas únicas deduplicadas entre eleições. Os candidatos sem correspondência não recebem receita zero presumida.

- O arquivo nacional é preferido; as partições estaduais só são aceitas quando o conjunto esperado está completo. Não se somam arquivos nacionais e estaduais nem arquivos de doadores originários.
- `SQ_RECEITA` não é único por linha: contribuições estimáveis podem ter vários itens sob o mesmo identificador. Todos os itens oficiais são preservados no total; os relatórios contam separadamente os identificadores repetidos.
- O cálculo usa centavos inteiros e rejeita valores malformados ou anos divergentes. Campos CSV com aspas, ponto e vírgula e quebras de linha são processados pelo parser.
- Identificadores fiscais dos doadores são usados apenas em memória para separar homônimos. O resumo persistido contém nomes e valores, sem CPF/CNPJ ou hashes desses documentos.
- Há limite de tamanho de arquivo e de registro; o servidor precisa respeitar os intervalos HTTP. ETag, quando forte, é usado para impedir leitura de versões diferentes do ZIP durante uma carga.
- Erro de download, parsing ou gravação não substitui o snapshot anterior por uma carga parcial. Ao concluir, resultados antigos sem correspondência são removidos somente para o mesmo coletor, ano, candidato e URL-base da fonte.
- Os perfis exibem o ano, o total declarado e até dez maiores fontes, com link oficial. Itens sem nome do doador ficam identificados como ausentes e a seção fica parcial.

Relatórios de execução: `tse-donations-2024.json` e `tse-donations-2026.json`. Os totais são declarados pelo TSE e não equivalem a auditoria ou aprovação judicial das contas.

## ALMG

Implementado coletor da API v2 com validação de lista e detalhes, identidade oficial, situação de exercício e datas. Foram importados 77 deputados, com biografia, contatos, redes sociais e mandatos quando publicados.

Os slugs estáveis seguem `almg-ID`. Não há associação por nome parcial nem fusão automática com candidaturas TSE. Campos são gravados em `politician_field_values` conforme o esquema atual, com fonte e data de coleta. Dados ausentes não são inventados. O domínio do e-mail não é acrescentado quando o endereço já vem completo.

Todos os detalhes são coletados antes da transação. Uma falha ou mudança de situação no meio da coleta preserva o snapshot anterior. A atualização reconcilia cargos em exercício da ALMG; não promove eleitos de 2026 antes da posse. A lista não é fixada em 77 no código.

As demais assembleias continuam pendentes. Solicitar uma UF sem coletor retorna erro explícito em vez de indicar sucesso. A URL de dados da Alesp consultada respondeu HTTP 503 nesta execução; não foram importados dados de SP.

## Correção dos perfis

As descrições de conectores não implementados eram usadas como itens de dados, fazendo seções sem evidência aparecerem como disponíveis. Agora essas seções retornam `unavailable`, sem itens fictícios. Receitas e bens efetivamente importados continuam disponíveis com a fonte específica.

## Validação

- Testes cobrem partições sobrepostas e incompletas, centavos, homônimos, itens com identificadores repetidos, nomes ausentes, CSV inválido, anos divergentes, leitura por intervalos, fonte alterada durante o download, identificação e datas ALMG e ausência de evidência nos perfis.
- Verificação HTTP real confirmou perfil ALMG com dados oficiais, perfil TSE com ano/total/fonte de receitas e 77 cargos estaduais em exercício no endpoint público.
- A carga de receitas de 2026 foi repetida; a contagem permaneceu em 1.622 registros, sem duplicação.
- TypeScript, testes e build verificados por `pnpm check`. A auditoria de dependências é registrada em `dependency-audit.json`.

## Fontes e documentação

- [TSE — prestação de contas 2024](https://dadosabertos.tse.jus.br/dataset/prestacao-de-contas-eleitorais-2024)
- [TSE — prestação de contas 2026](https://dadosabertos.tse.jus.br/dataset/prestacao-de-contas-eleitorais-2026)
- [ALMG — documentação oficial](https://dadosabertos.almg.gov.br/documentacao/index)
- [ALMG — deputados em exercício](https://dadosabertos.almg.gov.br/api/v2/deputados/em_exercicio?formato=json)
- [CSV Parse — processamento em fluxo](https://csv.js.org/parse/api/stream/)
- [Unzipper — fonte por intervalos HTTP](https://github.com/ZJONSSON/node-unzipper)

Permanecem fora desta entrega: demais assembleias, processos/DataJud, contratos/PNCP, reconciliação nacional de identidades, histórico completo e operação contínua das coletas.
