# Lista 50 · Rodada 3 (itens 21–30) — página de município ligada

Camada de **ligação** sobre os núcleos que já existiam (lista4 rodadas 1/3/4,
camada local ANP/transporte, Siconfi, PNCP importado). Só arquivos novos:
`server/lista50/rodada3/`, `client/components/lista50/rodada3/` e este doc.
Nenhum arquivo compartilhado foi editado; fiação é do coordenador (abaixo).
Sem commit/push/deploy nesta frente; nenhum envio externo além das leituras
oficiais que o site já faz (Siconfi) e do banco próprio.

Princípios impostos em código: dado de outra cidade nunca entra na página
pedida (anti-piloto: São Paulo/SP não vaza); seção sem loader/fonte responde
lacuna nomeada (nunca zero, nunca estimativa); erro de uma seção vira
`indisponivel` daquela seção e não derruba a página; contratado ≠ pago;
etapas do rastro nunca somadas; alerta de aditivo não declara
irregularidade; comparação sem vencedora.

## Tabela item / status / evidência / lacuna

| Item | Status | Evidência (arquivo · teste) | Lacuna restante |
|---|---|---|---|
| 21 Página município com dado real ou lacuna (nunca piloto) | **Ligado** (agregador + rota + view; fiação pendente) | `server/lista50/rodada3/paginaMunicipio.ts` `montarPaginaMunicipio`, `rotas.ts` `GET /municipio`, `client/.../PaginaMunicipioLigada.tsx`; testes: página sem loaders = 6 lacunas sem "3550308"; erro isolado por seção | Identidade nome/UF vem da query (cliente resolve via IBGE Localidades, como o radar); sem importação de eleitos municipais ligada a esta página (prefeito/vereadores seguem na página rodada2) |
| 22 Orçamento cidade ligado (Siconfi/RREO, fórmula visível, sem total sem percentual) | **Ligado** a loader real (`fetchRreo` Anexos 01/02, esfera M) | `orcamentoLigado.ts` (escolhe a coluna de execução **presente nos dados**, não chuta nome) + `loadersPadrao.ts`; testes de coluna, percentual sobre total oficial, lacuna listando colunas | Depende do ente ter entregue o RREO do ano/bimestre; coluna fora do padrão vira lacuna nomeada até ajuste do padrão |
| 23 Contratos cidade ranking (PNCP, contratado≠pago) | **Ligado** a `public_contracts` | `adaptadoresPncp.ts` `adaptarContratosCidade` (ano = assinatura; sem assinatura fora e contado; CPF nunca vira chave) + loader SQL por UF+nome; testes do adaptador e do rótulo contratado≠pago | Casamento por nome do município dentro da UF (a tabela não guarda código IBGE do contrato); cobertura = o que já foi importado do PNCP |
| 24 Rastro do real ligado (etapas nunca somadas) | **Parcial ligado**: contrato PNCP documenta só empenho/contrato | `montarRastroLigado` + `etapaDoContrato`; teste: pagamento/entrega/origem em lacuna, nota "não são somados" | Origem (emenda/dotação), pagamento e entrega sem loader oficial nesta base — lacunas nomeadas até importação (ex.: Transferegov/portal do ente) |
| 25 Aditivos alerta ligado (limiar configurável, sem declarar irregularidade) | **Parcial ligado**: contratos reais entram; aditivos desconhecidos = não calculado | `montarAditivosLigado` (limiar via query) + `parseAditivosPncp` testado; teste: `aditivos=null` nunca vira `[]`, nota sem juízo | Termos aditivos ainda não importados (initial×global **não** documenta aditivo); ligar importador PNCP de termos pós-deploy e confirmar formato do payload |
| 26 Preço referência ligado (mediana, amostra mínima, sem acusação) | **Parser testado + lacuna** (sem loader) | `parseItensCompraPncp` (só preço **homologado** entra; estimado fica fora e contado) + `montarPrecoLigado`; testes do parser e da lacuna sem acusação | Não há tabela de itens de compra; importar itens PNCP (com código de catálogo/unidade/data) e injetar `itensCompra` |
| 27 Combustível ANP ligado à página (amostra/semana/comparação) | **Ligado** ao repositório ANP existente | `combustivelTransporte.ts` `montarCombustivelLigado` (amostra da semana, amostra pequena <5 sinalizada, comparação mesma semana/produto/unidade, guarda anti-piloto por IBGE) + componente; testes ok/fora-da-amostra/outra-cidade | Depende da importação ANP ter rodado (tabela ausente = `indisponivel` honesto); município fora da amostra = lacuna da amostra |
| 28 Transporte além de SP com lacuna honesta por cidade | **Ligado** (registro por IBGE; hoje só SP verificado) | `montarTransporteLigado` + `CHECKLIST_TRANSPORTE_CIDADE`; testes: cidade sem registro sem tarifa emprestada, piloto intacto | Cada cidade nova exige mapear órgão gestor/ato tarifário/passageiros/subsídio do mesmo período (checklist na própria seção) |
| 29 Indicadores cidade ligados (saúde/educação/segurança/saneamento, ano/definição) | **Estrutura ligada + lacuna** (sem loaders por área) | `indicadoresLigados.ts` sobre catálogos/montadores lista4 rodada3; teste: catálogos em lacuna com ano/definição, áreas sem loader nomeadas | Importações DATASUS/INEP/MJSP/SNIS ainda não existem nesta base; injetar `loaders.indicadores.*` quando existirem (validadores recusam ano/definição divergentes) |
| 30 Comparação cidades ligada (mesma régua/ano, sem vencedora) | **Estrutura ligada + lacuna** (sem loader) | `montarComparacaoLigada` sobre `compararCidades` (lista4 rodada4); testes: mesma régua/ano, cidade sem registro fora da tabela (não entra com zero), ano divergente não compara | Depende do loader de indicadores (item 29); injetar `indicadoresComparacao` |

Testes desta frente: `server/lista50/rodada3/rodada3.spec.ts` (23),
`server/lista50/rodada3/rotas.spec.ts` (3),
`client/components/lista50/rodada3/rodada3.spec.tsx` (4). Fixtures são
sintéticas (cidade fictícia IBGE 9999999) e rotuladas como tal.

## Rotas exportáveis (`/api/lista50/rodada3`)

Query comum: `ibge` (7 dígitos), `nome`, `uf`, `ano`.

- `GET /municipio` — item 21 (todas as seções; `bimestre`, `produto`, `limiarAditivos` opcionais)
- `GET /orcamento?bimestre=` — 22 · `GET /contratos-ranking?limite=` — 23
- `GET /rastro?titulo=` (id PNCP) — 24 · `GET /aditivos-alerta?limiar=` — 25
- `GET /preco-referencia?unidade=&inicio=&fim=&codigo=|descricao=&preco=&amostraMinima=` — 26
- `GET /combustivel?produto=` — 27 · `GET /transporte` — 28 · `GET /indicadores` — 29
- `GET /comparacao?indicador=&ano=&cidades=ibge:nome:uf,ibge:nome:uf` — 30

Toda seção responde o envelope `{ status: ok|parcial|lacuna|indisponivel,
dados, lacunas[] }`. Parâmetro inválido = 400; limiar/consulta recusada =
422; falha de loader = 200 `indisponivel` com motivo (nunca número no lugar).

## Instruções de fiação (coordenador, arquivos compartilhados)

1. `server/index.ts` — junto às outras listas:
   ```ts
   import { registerLista50Rodada3Routes } from "./lista50/rodada3";
   registerLista50Rodada3Routes(app); // loaders reais padrão
   ```
2. `client/App.tsx` / página de município — montar a view ligada na rota
   existente `/municipio/:uf/:ibgeId`, resolvendo nome/UF do município
   (IBGE Localidades, como `RadarRegional`) e passando
   `{ ibge, nome, uf, ano }` para `PaginaMunicipioLigada`
   (`client/components/lista50/rodada3`). Sem nome resolvido, manter o
   estado atual "município não identificado" — nunca o nome do piloto.
3. Nada de migração nova: orçamento lê Siconfi na consulta; contratos leem
   `public_contracts`; combustível lê a tabela ANP da camada local
   (criada pelo importador existente).

## Comandos/verificações pós-deploy (fontes bloqueadas aqui)

Ambiente desta frente não tem banco de produção nem rede para as fontes;
o que é parser está testado e o restante é lacuna nomeada. Pós-deploy:

```bash
# 1) Rotas no ar e lacunas honestas (trocar pela cidade real)
curl "$BASE/api/lista50/rodada3/municipio?ibge=3550308&nome=S%C3%A3o%20Paulo&uf=SP&ano=2025"
curl "$BASE/api/lista50/rodada3/municipio?ibge=3509502&nome=Campinas&uf=SP&ano=2025"  # não pode conter dado de SP
# 2) Orçamento: conferir coluna escolhida contra o RREO do ente no Siconfi
curl "$BASE/api/lista50/rodada3/orcamento?ibge=3550308&nome=S%C3%A3o%20Paulo&uf=SP&ano=2025&bimestre=6"
# 3) Contratos: cobertura PNCP da cidade (ranking vazio = lacuna, não zero)
curl "$BASE/api/lista50/rodada3/contratos-ranking?ibge=3550308&nome=S%C3%A3o%20Paulo&uf=SP&ano=2025"
# 4) Combustível: exige importação ANP prévia (docs/ANP_COMBUSTIVEL.md)
curl "$BASE/api/lista50/rodada3/combustivel?ibge=3550308&nome=S%C3%A3o%20Paulo&uf=SP&ano=2025&produto=GASOLINA"
```

Pendências de importação para fechar 24–26/29/30 (nesta ordem sugerida):
termos aditivos PNCP → itens de compra PNCP → indicadores
DATASUS/INEP/SNIS/MJSP por município/ano → etapas origem/pagamento/entrega.
Cada um entra injetando o loader correspondente em `LoadersRodada3`
(`server/lista50/rodada3/tipos.ts`), sem mudar rota nem componente.
