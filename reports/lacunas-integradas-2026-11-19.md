# Lacunas preenchidas com fontes oficiais da Câmara

## Resultado executado

- 513 perfis da Câmara associados por identificador oficial, sem associação por nome.
- 122.386 lançamentos CEAP do arquivo de 2026.
- 38.658 pares deputado/evento de presença em plenário.
- 183 eventos PLEN encerrados e com término anterior à coleta usados no cruzamento.
- 1.788 registros de ocupação/profissão declarada.
- 5.220 registros institucionais históricos em 513 perfis, sem falhas de consulta.

Os números de despesas/presenças/ocupações referem-se ao recorte dos 513 perfis ativos integrados na base. Não são o total irrestrito dos arquivos nacionais e não cobrem automaticamente Senado, assembleias ou candidaturas TSE.

## Fontes e rastreabilidade

Arquivos anuais CEAP, eventos, órgãos de eventos e presença por evento; arquivos de ocupações e profissões da Câmara; histórico individual em `/api/v2/deputados/{id}/historico`. Relatórios de coleta com SHA-256, URLs e data informada pela origem estão em `camara-activity-2026.json` e `camara-history-import.json`. A documentação primária está em https://dadosabertos.camara.leg.br/swagger/api.html e https://dadosabertos.camara.leg.br/howtouse/2023-12-26-dados-ceap.html.

## Regras implementadas

### Despesas

Valores calculados em centavos inteiros, preservando lançamentos negativos. Documento, glosa e valor líquido são exibidos separadamente. A soma usa o valor líquido publicado, sem deduplicar pelo identificador do documento: a Câmara pode registrar vários lançamentos para o mesmo documento. Glosa vazia permanece não informada, sem virar zero. CPF do fornecedor e CPF do parlamentar dos arquivos não são copiados para os registros públicos desta integração.

### Presença

Cruzamento por ID entre evento, órgão realizador PLEN e parlamentar. Apenas situação Encerrada e término anterior à coleta. Pares repetidos deputado/evento são contados uma vez. Participantes esperados em eventos futuros são excluídos. Não há percentual de frequência nem inferência de ausência, pois não foi integrado um denominador por parlamentar com períodos de exercício e justificativas.

### Ocupação e histórico

Ocupações/profissões são declaradas, sem comprovação independente de vínculo de emprego. Histórico partidário é apresentado como observação na data do registro da Câmara; não equivale à data de filiação/desfiliação nem ao histórico integral do TSE. Histórico institucional preserva a situação e a legislatura da fonte sem inventar períodos de posse.

## Produto e API

- Painel recolhido inicialmente para evitar carregar e empurrar todo o perfil.
- Consulta paginada com dez registros, conjunto e ano selecionáveis.
- Cada item aponta para comprovante ou arquivo oficial.
- Metadados de cobertura, coleta, datas e hash consultáveis.
- Período não importado é distinto de snapshot importado sem correspondências.
- Falha de consulta é distinta de ausência de evidência.
- Resumos das seções de presença, verba pública e histórico de trabalho recebem os dados importados.
- Endpoint GET `/api/politicos/:slug/evidencias` valida filtros e limita a paginação.
- Persistência idempotente em `politician_official_snapshots`, por pessoa, conjunto e período; publicação transacional após leitura e validação dos arquivos.

## Reexecução

1. `pnpm db:pg:migrate`
2. `pnpm db:pg:import:camara-activity 2026`
3. `pnpm db:pg:import:camara-history`

Sem agendamento automático nesta etapa. A data de coleta e o período importado continuam explícitos.

## Validação

78 testes, TypeScript e build aprovados. Testes cobrem precisão monetária, ajustes negativos, glosa desconhecida, identidade e ano, exclusão de eventos futuros/cancelados/não plenários, período não importado versus zero, validação de parâmetros e observações partidárias sem intervalos inferidos. No navegador: consulta de despesas, presença, ocupações, ano sem importação, segunda página e largura de 390 px sem rolagem lateral.

## Lacunas restantes

Senado e assembleias precisam de integrações equivalentes. Família, sociedade empresarial e vínculos judiciais exigem evidência explícita de identidade e relação. Frequência percentual precisa de sessões elegíveis e justificativas por período de exercício. Avaliação de ideologia/agendas, detecção de fachada e nota pessoal de confiabilidade não têm metodologia validada e não são inferidas destes arquivos.
