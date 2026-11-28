# Continuação: Senado e assembleias integradas

## Atualizações executadas

- Senado: 82 perfis processados por código parlamentar, sem falhas. Fonte legislativa para nascimento, naturalidade, UF natal, filiações, exercícios, cargos e profissões quando disponíveis.
- Filiações do Senado: 220 registros.
- Períodos de exercício do Senado: 167 registros, distintos do calendário das legislaturas.
- Cargos institucionais do Senado: 797 registros; não são contados como cargos ativos hoje.
- Profissões declaradas do Senado: 43 registros; não equivalem a vínculos de emprego comprovados.
- CEAPS 2026: 16033 lançamentos associados por código parlamentar a 80 dos 82 perfis integrados. Arquivo de origem com 16912 linhas, incluindo pessoas fora deste recorte de perfis. Os dois perfis sem correspondência não são classificados como sem despesas.
- ALMG: 77 fichas atualizadas com filiações datadas, atividade profissional, biografia e situações de exercício disponíveis na API.
- ALEAM: 24 fichas atualizadas com biografia e mandatos ligados à legislatura atual; profissão só é usada quando preenchida no campo específico.
- Painel de histórico profissional: snapshots para Senado e assembleias; 44 registros de atividade profissional nas 101 fichas das assembleias integradas. Os campos vazios não são inferidos a partir de biografias.

## Fontes

- API legislativa do Senado: https://legis.senado.leg.br/dadosabertos/api-docs/swagger-ui/index.html
- Ficha individual: https://legis.senado.leg.br/dadosabertos/senador/{codigo}
- Subserviços: `/filiacoes`, `/mandatos`, `/cargos` e `/profissao`. Os caminhos antigos anunciados em algumas fichas não são reutilizados quando retornam erro.
- Catálogo administrativo: https://www12.senado.leg.br/dados-abertos/conjuntos?grupo=senadores&portal=Administrativo
- Arquivo CEAPS: https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/despesas_ceaps/2026/csv
- Hash CEAPS: 085ec83dc5d8e3436635e98d5876cfc193b0d27faec21420c5b8231d786ed85a
- ALMG: https://dadosabertos.almg.gov.br/api/v2/deputados/em_exercicio?formato=json
- ALEAM: https://sapl.al.am.leg.br/api/parlamentares/mandato/

## Regras de apresentação

A CEAPS usa o valor reembolsado publicado, não o valor líquido da CEAP da Câmara. A interface mostra o nome correto do total, fonte, período e tipo de identificador. Valores são tratados em centavos, sem inferência de irregularidade. CPF/CNPJ de fornecedor não é copiado para os registros públicos desta integração.

Filiações preservam as datas informadas, sem presumir continuidade quando o término está ausente. A sentinela ALMG 2999 não é uma data real de término. Mandatos só recebem períodos de exercício explícitos; datas das legislaturas não são convertidas em posse ou exercício efetivo. Cargos históricos não são presumidos ativos.

A contagem de perfis é a quantidade de registros de origem processados, não um censo de pessoas distintas ou de assentos simultaneamente ocupados. A atualização é manual pelos comandos de importação; não foi criado agendamento automático.

## Verificação

83 testes, TypeScript e build passaram. Testes novos cobrem identidade do Senado, respostas de objeto único, calendário legislativo versus exercício, sentinelas de filiação, centavos CEAPS e minimização de identificadores de fornecedores. Validação em navegador: total de reembolsos CEAPS, histórico de filiação ALMG, identidade ALEAM e largura de 390 px sem rolagem lateral. Consultas reais à API local confirmaram os dados de CEAPS e detalhes da ALMG.

## Reexecução

- `pnpm db:pg:import:senado-profiles`
- `pnpm db:pg:import:senado-expenses 2026`
- `pnpm db:pg:import:assemblies:mg`
- `pnpm db:pg:import:assemblies:am`

## Limites restantes

Presença do Senado e despesas das assembleias ainda não foram importadas nesta etapa. Outras assembleias continuam sem coletores validados. Família, vínculos societários, processos e notícias exigem fontes próprias e prova de identidade/relação. Nada nesta atualização calcula honestidade, presume exercício contínuo ou classifica atividade financeira como ilícita.
