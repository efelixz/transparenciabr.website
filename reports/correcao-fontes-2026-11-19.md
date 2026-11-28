# Correção de fontes, contratos e registros judiciais — 19/11/2026

## Entregas

### Contratos PNCP

- Corrigido o endpoint: a consulta pública usa `/api/consulta/v1/contratos`, com período de publicação, paginação e tamanho de página definidos na documentação oficial. O parâmetro `cnpjFornecedor` do protótipo não era suportado por esse serviço.
- O catálogo agora é gravado em `public_contracts`, com identificador PNCP, órgão, contraparte, objeto, valores, datas e URL do registro. Contratos não geram eventos de risco ou de processo judicial.
- A carga inicial teve 1.984 registros; uma execução posterior monitorada atualizou a cobertura para **2.012 contratos publicados em 19/11/2026**, em cinco páginas, sem registros rejeitados.
- A consulta pública está em `/contratos`, com busca por objeto, órgão ou contraparte, paginação, valores, links oficiais e período de cobertura importado. `GET /api/contratos` também permite filtro por UF e CNPJ.
- CPF de contraparte pessoa física não é persistido no catálogo. CNPJs são validados por dígitos verificadores, incluindo o formato alfanumérico.
- Uma associação de contrato a perfil só ocorre quando existe evidência societária revisada, em fonte oficial, com CNPJ exato. Doação, coincidência de nome ou existência de contrato não são tratadas como prova de vínculo societário ou irregularidade.
- Coleta em transação, paginação conferida, erro explícito em contagem divergente, retentativas de falhas transitórias e proteção contra execuções concorrentes pelo painel.

### Amazonas e Minas Gerais

- Integrado o SAPL da Assembleia Legislativa do Amazonas, com paginação completa, seleção da legislatura vigente, datas de mandato e indicação de parlamentar ativo na fonte. Foram importados **24 registros**, por ID oficial, com biografia e contatos quando publicados.
- O filtro `em_exercicio=true` era ignorado pelo serviço consultado e retornava registros históricos. O novo coletor faz a seleção explicitamente com os dados de legislatura, mandato e situação, sem confiar nesse filtro.
- Nenhum vínculo TSE foi inferido por semelhança de nomes. Não se extraem nascimento, parentesco ou processos a partir do texto da biografia.
- A gravação de snapshots foi compartilhada com o coletor de Minas Gerais. Uma nova execução preservou os **77 perfis da ALMG**, sem duplicação, e os cargos de outras fontes foram preservados.
- Permanecem 25 assembleias sem integração. A fonte XML da Alesp consultada continuou respondendo HTTP 503; não foram criados registros de SP para preencher essa lacuna.

### DataJud e empresas

- Removida a busca nominal de partes. A API pública é consultada por número CNJ com dígito verificador, tribunal permitido e referência documental oficial previamente revisada.
- A consulta usa o endpoint por tribunal `api_publica_.../_search`; número e tribunal retornados são conferidos. Metadados sigilosos, referências divergentes e respostas inválidas são rejeitados antes da gravação.
- A movimentação mais recente é determinada pela data publicada. Metadados de processo não geram automaticamente condenação, culpa ou pontuação de gravidade.
- O módulo de empresas que fabricava nomes e CNPJ e gravava essa simulação como fonte oficial foi removido. Sem fonte societária verificada, o comando agora termina com erro explícito e não cria relações.
- Acrescentado `data:register-references` para cadastrar referências que um responsável efetivamente revisou. O comando exige perfil existente, fonte oficial HTTPS, identificadores válidos e identificação do revisor, e grava em transação.
- **Nenhum processo real foi importado nesta execução.** Falta configurar `DATAJUD_API_KEY` no ambiente do servidor e fornecer vínculos documentais revisados. A execução foi testada para recusar essa condição com erro explícito, sem anunciar coleta concluída.
- A documentação da API pública não permite tratar uma busca por nome como identificação de parte. A consulta pública fornece metadados e movimentações, preservando informações protegidas.

### Painel administrativo e métricas

- Execuções agora recebem confirmação apenas após o servidor aceitar o coletor. O painel mostra erros de configuração e falhas reais.
- PNCP/DataJud têm trava por sessão PostgreSQL, evitando iniciar simultaneamente o mesmo coletor em outra requisição ou instância. Resposta de aceitação: HTTP 202; trabalho já em execução: HTTP 409; configuração ou coletor não suportado: HTTP 422.
- Coletores sem execução monitorada não caem mais silenciosamente na rotina genérica de enriquecimento.
- Removidas métricas e listas fictícias de inicialização, incluindo integridade de 99,8%, latência inventada e logs simulados. Ausência de medição é apresentada como tal.
- A migração deixou de inserir mensagens operacionais de sucesso que não correspondiam a execuções reais.
- A lista pública de registros judiciais exige vínculo verificado e exclui contratos. A apresentação dos metadados foi neutralizada para não classificar automaticamente um processo como infração.

## Validação

- PNCP consultado e importado ao vivo; API de contratos testada com pesquisa, paginação e rejeição de filtros inválidos.
- Navegador: listagem, pesquisa por “placas”, menu móvel e layout em 390 px verificados. O viewport foi restaurado ao final.
- Painel: conta temporária de verificação criada e removida. Confirmados bloqueio DataJud por configuração ausente, rejeição de coletor não suportado, aceitação do PNCP, recusa de execução simultânea e atualização do resultado.
- Uma falha temporária real no PNCP foi registrada como erro, preservando os dados anteriores. Após a implementação das retentativas, a próxima execução concluiu com status `online` e erro limpo.
- Testes cobrem CNPJ numérico/alfanumérico, número CNJ, confidencialidade, identidade, datas, mandatos, HTML de biografia, referências revisadas, SQL parametrizado, filtros de consulta e falhas transitórias.
- TypeScript, testes e build executados com `pnpm check`. A auditoria de dependências está em `dependency-audit.json` e a cobertura atual em `data-audit.json`.

## Comandos

```powershell
pnpm db:pg:import:pncp
pnpm db:pg:import:pncp 2026-11-01 2026-11-19
pnpm db:pg:import:assemblies:am
pnpm db:pg:import:assemblies:mg
pnpm data:register-references caminho/para/referencias-revisadas.json
pnpm db:pg:import:datajud
pnpm data:audit
```

O período PNCP é limitado a 31 dias por execução. A carga realizada não equivale a todo o histórico nacional. Uma coleta manual não ativa sincronização contínua.

### Formato das referências revisadas

Arquivo JSON com lista de objetos:

- `politicianSlug`: slug exato já existente no banco;
- `type`: `judicial_case` ou `company`;
- `sourceUrl`: documento oficial HTTPS que comprova o vínculo;
- `reviewedBy`: identificação do responsável que fez a conferência documental;
- `payload` judicial: `numeroProcesso`, `tribunalAlias` (por exemplo, `api_publica_tjsp`) e `papel` (`autor`, `reu`, `interessado`, `citado` ou `nao_informado`);
- `payload` societário: `cnpj` e `relationship` (`socio` ou `administrador`).

O comando não faz essa revisão humana: ele valida e registra referências fornecidas por um responsável com acesso ao ambiente. Não preencha o arquivo com associações presumidas por nome.

## Referências oficiais

- [PNCP — API de consultas](https://pncp.gov.br/api/consulta/swagger-ui/index.html)
- [PNCP — especificação OpenAPI](https://pncp.gov.br/api/consulta/v3/api-docs)
- [CNJ — API pública DataJud](https://www.cnj.jus.br/sistemas/datajud/api-publica/)
- [CNJ — acesso e chave da API](https://datajud-wiki.cnj.jus.br/api-publica/acesso/)
- [Receita Federal — CNPJ alfanumérico e cálculo dos dígitos](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2024/outubro/cnpj-tera-letras-e-numeros-a-partir-de-julho-de-2026)
- [ALEAM — API SAPL](https://sapl.al.am.leg.br/api/)
- [ALMG — documentação](https://dadosabertos.almg.gov.br/documentacao/index)

Pendências: demais assembleias, provisionamento DataJud e revisão de vínculos, alimentação societária oficial, histórico ampliado e operação contínua das coletas.
