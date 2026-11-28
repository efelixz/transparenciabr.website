# Atualização e auditoria — 19/11/2026

Esta execução atualizou o ambiente local, corrigiu falhas verificadas e importou bases oficiais. Não representa certificação de segurança, cobertura nacional completa ou revisão editorial de todas as alegações. Nenhuma publicação ou implantação remota foi realizada.

## Segurança corrigida

- Senhas em texto puro substituídas por scrypt com salt aleatório. Login fixo administrativo removido. Contas legadas precisam de redefinição; o banco local auditado não contém contas legadas.
- Tokens previsíveis substituídos por tokens aleatórios de 256 bits; somente seu hash fica no banco. Sessões expiram em 12 horas e podem ser revogadas no logout.
- Infraestrutura, logs, enriquecimento, reindexação e recálculo exigem autenticação e papel administrativo verificado no banco. Progresso de aprendizado exige autenticação e identidade consistente.
- Cabeçalhos Helmet, CSP em produção, limitação de tentativas, limites de corpo e origens CORS configuráveis.
- Travessia de diretórios bloqueada no armazenamento de artefatos; detalhes de erros legislativos e de busca omitidos em produção.
- `.env` retirado do índice Git e ignorado. O arquivo local foi preservado. Isso não apaga versões antigas: chaves reais anteriormente versionadas precisam ser rotacionadas nos respectivos provedores.
- Dependências atualizadas e lockfile refeito: auditoria passou de 124 ocorrências reportadas para zero vulnerabilidades conhecidas no momento da consulta. O relatório está em `dependency-audit.json`; isso não prova ausência de falhas no código.

## Bugs e integridade dos dados

- Corrigido crash de `normalize` com evidência ausente na home; reconhecido também o campo `statusJuridico` do contrato atual.
- Corrigidos erros TypeScript nos grafos, integração Neo4j, importação de funções OpenSearch, modelo de perfil e configuração dos testes.
- Atualizados React Router e Zod, com ajustes de compatibilidade; testes de interface passaram.
- Corrigida inicialização de produção: wildcard do Express 5 e execução indevida dos importadores dentro do bundle, que encerrava o servidor.
- Backend local configurado em 3005 devido a conflito com outro projeto na porta 3001. Proxy lê `API_PORT`; conflito de porta agora falha explicitamente. Frontend continua em 8080, restrito ao endereço local.
- Removidos fluxos financeiros inventados na ausência de registros e placeholders apresentados como fatos ou documentos. Dados demonstrativos de escândalos ficam desativados por padrão.
- Corrigidos formato da pesquisa legislativa do Senado e uso da API atual de votos. A API antiga de votos informa descontinuação; a nova usa `/dadosabertos/votacao`.
- Votos de eventos diferentes deixam de sobrescrever uns aos outros. São armazenados identificador da votação, fonte e data.
- Agregados legislativos são calculados sobre a consulta completa, em vez de apenas a página. Datas de sincronização usam registros reais; leitura do banco é identificada como cache.
- Indicadores passam a verificar a atualização mais antiga dos cinco indicadores, evitando que a atualização de apenas um esconda a defasagem dos demais.
- Importação de bens TSE passa a usar o ano correto, transação para substituição dos valores e parsing de valores brasileiros e delimitadores entre aspas.

## Dados coletados nesta execução

| Base | Registros |
| --- | ---: |
| Câmara — deputados retornados pela API em exercício | 513 |
| Senado — registros retornados pela API atual | 82 |
| TSE — eleitos 2024 | 69.299 |
| TSE — eleitos 2026 | 1.758 |
| Matérias legislativas | 1.506 |
| Votos nominais do Senado, janela de 90 dias | 1.377 |
| Declarações agregadas de bens TSE 2024 | 56.530 |
| Declarações agregadas de bens TSE 2026 | 1.702 |
| Publicações selecionadas em CGU, PF, Receita, MJ e CNJ | 39 |
| Indicadores IBGE/BCB | 5 |

São registros de fontes e períodos diferentes, não 71.652 pessoas distintas. Registros do TSE não são promovidos automaticamente a cargos em exercício. Ausência de bens ou votos importados não comprova ausência de declaração ou votação. Publicações oficiais coletadas automaticamente não equivalem a condenações verificadas.

`data-audit.json` registra as contagens, os períodos legislativos, as fontes e as datas efetivas de coleta. `pnpm data:audit` refaz esse inventário.

## Validação

- TypeScript, testes automatizados e build executados pelo comando `pnpm check`.
- Testes novos cobrem evidência ausente, hashing de senhas, rejeição de tokens forjados, permissões administrativas, travessia de diretórios e parsing TSE.
- Chamadas HTTP reais verificaram APIs públicas, negação de operações administrativas com token falso, cadastro, login, hash persistido, acesso administrativo negado a usuário comum e revogação de sessão. A conta temporária de verificação foi removida.
- Build de produção iniciado e consultado: home, rota SPA e ping responderam 200; infraestrutura anônima respondeu 401; CSP presente.

## Trabalho que ainda exige implementação ou validação

1. Atualizado na continuação: ALMG integrada com 77 deputados em exercício, por ID oficial e pelo esquema atual. Outras 26 assembleias continuam sem coletor. Veja `continuacao-2026-11-19.md`.
2. Atualizado na continuação: receitas de campanha importadas em fluxo para 63.725 registros TSE de 2024 e 1.622 de 2026. O coletor usa transação, centavos inteiros, validação do ano e partições sem sobreposição. Os perfis mostram fonte, ano e total declarado. Isso não certifica a aprovação das contas.
3. Processos/DataJud: não coletados. O módulo atual é um protótipo de busca nominal; precisa de endpoint por tribunal, configuração de acesso e conferência de identidade antes de associar processos a pessoas. Homônimos não podem gerar acusações automáticas.
4. Contratos/PNCP, empresas vinculadas e dados regionais: ainda exigem revisão dos coletores e dos critérios de vínculo. Não são cobertos pelas cargas acima.
5. Histórico completo: a carga legislativa inicial tem limites de 1.000 proposições da Câmara e 500 do Senado; a carga de votos nova cobre 90 dias. Faltam paginação histórica persistente, retentativas e painel de falhas por fonte.
6. Identidades e mandatos: reconciliar registros TSE/Câmara/Senado, suplências, posse e fim de mandato. A lista oficial do Senado retornou 82 registros; isso não foi transformado em uma afirmação sobre número de cadeiras.
7. Revisão editorial dos dossiês: validar cada fonte, valor, data e situação judicial. O crawler usa triagem por palavras e não substitui análise documental.
8. Operação de produção: migrar tokens do navegador para cookies HttpOnly com proteção CSRF apropriada; implementar recuperação de senha, provisionamento administrativo controlado, retenção/limpeza de sessões e armazenamento compartilhado para rate limit em múltiplas instâncias.
9. Revisar privacidade, retenção, backups e restauração com os requisitos reais da operação. Não houve revisão jurídica das páginas legais.
10. Nenhuma sincronização recorrente foi ativada nesta execução. Definir e testar janelas de coleta, monitoramento e alertas antes de prometer atualização contínua.

## Referências oficiais consultadas

- [Express — segurança em produção](https://expressjs.com/en/advanced/best-practice-security/)
- [Câmara — documentação da API](https://dadosabertos.camara.leg.br/swagger/api.html)
- [Senado — documentação atual](https://legis.senado.leg.br/dadosabertos/api-docs/swagger-ui/index.html)
- [Senado — especificação OpenAPI](https://legis.senado.leg.br/dadosabertos/v3/api-docs)
- [TSE — candidatos 2024](https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2024.zip)
- [TSE — candidatos 2026](https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2026.zip)

As URLs específicas dos indicadores constam em `data-audit.json`; as publicações coletadas mantêm links em `server/data/scandalsOfficialCache.json`.
