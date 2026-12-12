# Transporte público — São Paulo/SP (piloto da camada local)

Implementa a seção 2 de `docs/CAMADA_LOCAL.md` para o piloto. Código:
`server/local/transporte.ts` (modelo, parse/validação, cálculo, handler
exportável), `client/components/TransporteCidade.tsx` (exibição com fonte por
campo e lacuna honesta), testes ao lado de cada arquivo. A rota ainda **não**
está registrada em `server/index.ts` nem ligada ao radar — integração no fim
deste documento.

Investigação feita em **2026-12-12**, só em fonte primária oficial. Número
que não foi confirmado em fonte primária não entrou; divergência entre fontes
oficiais está registrada, não escondida.

## O que foi verificado de verdade

| Campo | Valor | Fonte primária | Conferência |
|---|---|---|---|
| Tarifa básica ônibus (comum/dinheiro) | **R$ 5,30**, vigência desde **06/01/2026** | Portaria SMT.GAB nº 005/2026, de 02/01/2026, Diário Oficial do Município (documento 148802066), art. 1º e art. 14; tabela vigente da SPTrans ("Atualizado em 06/01/2026") | Ato e tabela concordam |
| Vale-Transporte ônibus / estudante / integração ônibus+trilhos comum | R$ 5,82 / R$ 2,65 / R$ 9,38 | Mesma portaria, arts. 3º, 2º e 4º; mesma tabela SPTrans | Concordam |
| Passageiros transportados 2025 | **2.114.696.164** no ano (embarques, com gratuidades/integrações) | Prefeitura/SPTrans, página "Passageiros Transportados" (tabela mensal por grupo, atualizada em 09/01/2026 na cópia consultada) | Soma dos 12 meses = total anual publicado; teste trava isso. A página avisa: dados sujeitos a reprocessamento da bilhetagem |
| Subsídio 2025 (Compensações Tarifárias) | **≈ R$ 7,12 bilhões** (publicado arredondado, sem centavos) | SPTrans, Relatório Integrado da Administração 2025 ("repassou R$ 7,12 bilhões em compensações tarifárias") | Ver divergência abaixo |
| Subsídio por passageiro transportado 2025 | **≈ R$ 3,37** = 7.120.000.000 ÷ 2.114.696.164 | Cálculo nosso, numerador e denominador oficiais do mesmo período (2025) | Aproximado porque o numerador é arredondado; UI mostra fórmula e esse aviso. Não é custo total nem o que cada pessoa pagou |
| Custo de referência / tarifa técnica | R$ 13,55 por passageiro equivalente; tarifa técnica R$ 13,49 | Relatório Técnico dez/2025 + planilha tarifária (base nov/2025, projeção 2026) | Denominador é passageiro pagante/equivalente — **não comparável** direto com subsídio por passageiro transportado; exibido separado, com a base nomeada |
| Concessionárias | **39** declaradas em 2025 (IQT) | Relatório Integrado 2025 | Só a quantidade; lista nominal/lotes/contratos **não** importados (lacuna na UI) |

Divergências registradas (não usadas):

- O Relatório Técnico de dez/2025 **estimava** Compensações Tarifárias de
  R$ 7,3 bilhões em 2025 e passageiros de 2.122.261.193 com dezembro
  projetado. São projeções pré-fechamento; o registro usa os valores de
  fechamento (tabela mensal fechada e Relatório Integrado). Estimativa não
  vira fato retroativamente.
- O mesmo relatório traz receita tarifária e remuneração às concessionárias
  também arredondadas (R$ 5,01 bi; R$ 12,280 bi incluindo Atende+). Não
  entraram no modelo mínimo: escopo diferente (Atende+ dentro) impediria
  custo total por passageiro honesto sem abertura adicional.

## Fontes investigadas (URLs)

- SPTrans — Tarifas (vigente + histórico de atos):
  https://www.sptrans.com.br/tarifas
- Diário Oficial do Município — Portaria SMT.GAB nº 005/2026 (documento
  148802066; autenticidade conferível em processos.prefeitura.sp.gov.br):
  https://diariooficial.prefeitura.sp.gov.br/md_epubli_visualizar.php?iXQUOtSXdIwQCaUZtD7JIYLshP0xhni1JZ3TJUczgXH3cysqdRAzU43PqRLzduZKY6zlwILxyOoW39jFFSxdBXT-0Aue2jBwXJtP1-wYoY-6pG7J3H6ZTUNdTQRSp4M4
- Prefeitura/SPTrans — Passageiros Transportados (mensal, por grupo):
  https://prefeitura.sp.gov.br/web/mobilidade/w/institucional/sptrans/acesso_a_informacao/245234
- SPTrans — Relatório Integrado da Administração 2025:
  https://www.sptrans.com.br/relatorio-integrado-da-administracao-2025/
- Prefeitura — Relatório Técnico dez/2025 com planilha tarifária:
  https://prefeitura.sp.gov.br/documents/d/mobilidade/relatorio-com-planilha-pdf
- Portal de Dados Abertos da Prefeitura — conjunto "Detalhamento da Planilha
  Tarifária" (SPTrans, CCZero; descrição ainda referencia a tarifa de
  06/01/2015, ou seja, metadado velho — conferir recursos antes de importar):
  https://dados.prefeitura.sp.gov.br/pt_BR/dataset?tags=detalhamento&organization=sptrans&license_id=cc-zero&tags=planilha+tarif%C3%A1ria
- SPTrans — API Olho Vivo, guia de referência (tempo real; exige cadastro no
  DevPlace e token por aplicativo — credencial só de servidor, nunca no
  cliente; GTFS estático é o caminho para linhas/horários programados, que
  não provam frequência realizada):
  https://www.sptrans.com.br/desenvolvedores/api-do-olho-vivo-guia-de-referencia/
- Tesouro Nacional — API de dados abertos do SICONFI (RREO Anexo 02, despesa
  por função; documentação é SPA e não rendeu texto na consulta — endpoint e
  parâmetros precisam de conferência na integração):
  https://apidatalake.tesouro.gov.br/docs/siconfi/

Não confirmado / não usado: lista nominal de concessionárias e contratos
(só imprensa e extratos pontuais apareceram na busca — nome de empresa não
entra por notícia); subsídio exato ao centavo; passageiros de 2026 (a cópia
consultada da página fechava em 2025); qualidade/frequência realizada.

## Lacunas honestas (também exibidas na UI)

1. Subsídio exato: falta importar o valor ao centavo da execução orçamentária
   municipal (ação "Compensações Tarifárias do Sistema de Ônibus") ou do
   demonstrativo da SPTrans. Até lá, ≈ e fórmula.
2. Concessionárias/contratos: importar do PNCP (órgão gestor SPTrans/SMT) e/ou
   da página oficial de contratos, ligando lote ↔ empresa ↔ contrato. A
   quantidade 39 não substitui a lista.
3. Atualização contínua: tarifa muda por portaria (geralmente janeiro);
   passageiros são mensais; subsídio fecha no ano. Sem importador, o registro
   envelhece — por isso cada campo carrega `coletadoEm`.
4. SICONFI função Transporte é contexto orçamentário (todas as subfunções,
   inclui além do ônibus): o parse nomeia esse escopo e ele nunca alimenta o
   cálculo de subsídio por passageiro.

## Plano de importação (ordem)

1. **Tarifa**: vigiar página de tarifas da SPTrans + Diário Oficial; novo ato
   = novo registro com vigência (manter histórico, não sobrescrever).
2. **Passageiros**: coletar mensalmente a tabela da Prefeitura com
   `parsePassageirosMensaisSp`; ano só fecha com 12 meses
   (`totalAnualPassageiros`); guardar HTML bruto/hash + data para auditoria;
   reprocessamento da bilhetagem gera nova coleta, não edição silenciosa.
3. **Subsídio exato**: execução orçamentária municipal da ação de
   Compensações Tarifárias (portal de transparência/dados abertos) por
   exercício; conferir contra o Relatório Integrado; trocar
   `precisao: "arredondado"` por `"exato"` só com valor ao centavo e fonte.
4. **Concessionárias/contratos**: PNCP já integrado — filtrar órgão gestor e
   objeto de concessão; validar com `validarRegistroTransporte` (nome +
   fonte por empresa) antes de publicar.
5. **Outras cidades**: um adaptador por órgão gestor, mesmo modelo e mesmas
   regras; comparação entre cidades só com indicador/período/fonte iguais
   (`saoComparaveis`). Olho Vivo/GTFS só para linhas/horário programado e,
   com token de servidor, tempo real — fora do modelo mínimo.

## Integração (para o coordenador)

- Rota sugerida: `GET /api/local/transporte?state=SP&city=São Paulo`
  (aceita também `codigoIbge=3550308`). Handler pronto:
  `handleTransporteCidade` / `createTransporteCidadeHandler(registros)` em
  `server/local/transporte.ts`. Cidade sem adaptador responde 200 com
  `estado: "sem-dado"`; recorte ausente/UF inválida responde 400. Registro
  que falhar em `validarRegistroTransporte` nunca vira número: responde
  sem-dado.
- UI: `<TransporteCidade data={resposta} />` (props: `data`, e opcionalmente
  `municipioNome`/`uf` para o estado sem dado). Cabe no RadarRegional abaixo
  dos contratos, usando o recorte da URL; sem fetch próprio — quem busca é a
  página, como no restante da camada local.
- Tipos da resposta estão duplicados no componente de propósito (cliente não
  importa servidor); se forem promovidos a `shared/api.ts`, apagar a cópia.
