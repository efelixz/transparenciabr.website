# Dataset QG Dados no Hugging Face — avaliação de uso

Avaliação feita em 16/12/2026, somente leitura. Dataset:
`nacionalsoberano89/qg-dados` (Hugging Face, licença declarada `other` /
`dados-publicos-brasileiros`, ~770 downloads, 0 likes). Última modificação
declarada: 16/12/2026 00:41 UTC. O README declara atualização semanal pela
rotina do projeto. Amostras pequenas inspecionadas localmente (nenhum arquivo
entrou no repositório): `assembleias/votacoes.parquet`,
`camara/votacoes_2026.parquet`, `votos/camara_senado/votacoes.parquet`,
`sapl/casas.parquet`, `senado/senadores.parquet`, `pessoas/eleitos.parquet`.
Nenhuma base foi importada em produção.

## Inventário real (conferido na API do Hugging Face em 16/12/2026)

775 arquivos Parquet no total. Contagem por módulo de topo:

| Módulo | Arquivos | Conteúdo declarado |
|---|---|---|
| `camara/` | 275 | deputados, proposições/autores/temas 2001–2026, votações 2001–2026, presença/eventos 2001–2026, discursos 1999–2026 (resumo e texto), comissões, frentes, Mesa, ocupações, histórico de exercício |
| `sapl/` | 207 | 23 UFs × 9 tabelas (matérias, normas, parlamentares, presenças, sessões, votações, votos, autorias) + `casas.parquet` |
| `tse/` | 45 | candidatos e patrimônio 1994–2026 (17 anos), bens 2006–2026 (11 anos) |
| `cota/` | 37 | cota Câmara 2009–2026 (18 anos), cota Senado 2008–2026 (19 anos), nota a nota |
| `tse_resultados/` | 34 | totais e votos por município, 1994–2026 |
| `cvj/` | 29 | Câmara de Joinville: documentos 1993–2026, comissões |
| `tce_folha/` | 28 | folha TCE-PB (servidores e eletivos) 2013–2026 |
| `votos/camara_senado/` | 25 | votações + votos nominais 2003–2026 |
| `assembleias_abertas/` | 13 | ALESP (deputados, despesas, proposituras), ALESC (despesas), ALMG (verbas, proposições), ALEGO (verbas, votações) |
| `jlle/` | 13 | Joinville: pessoal, inativos, contratos, licitações, pagamentos, emendas, sanções |
| `senado/` | 13 | senadores legislaturas 47–57, mandatos, licenças, discursos, comissões, autorias, servidores, remunerações |
| `assembleias/` | 6 | `votacoes.parquet` + `votos_<casa>.parquet` (ALESP, ALESC, ALMG, CLDF, CVJ) |
| `temas/` | 6 | dicionário/itens/notícias/ranking por político (camada derivada do projeto, não fonte oficial) |
| `obras/`, `emendas/`, `sancoes/`, `pessoas/`, `dimensoes/`, `arrecadacao/`, `stf/`, `governos/`, `ideias/`, `frente_c/`, `resumo/` | 1–4 cada | Portal da Transparência, CGU (CEIS/CNEP/CEPIM), Receita (empresas), STF |

Volumes das amostras conferidas: `votacoes.parquet` de assembleias 442 KB,
`camara/votacoes_2026.parquet` 200 KB, `votos/camara_senado/votacoes.parquet`
188 KB, `sapl/casas.parquet` 34 KB, `senado/senadores.parquet` 34 KB,
`pessoas/eleitos.parquet` 2,7 MB. Arquivos grandes existem (ex.:
`tse/bens_2024.parquet` 13,5 MB; `cota/camara_2026.parquet` 3,3 MB) — o
dataset inteiro é da ordem de centenas de MB a poucos GB, não foi medido por
completo nesta avaliação.

## Evidências da amostra (16/12/2026)

- `assembleias/votacoes.parquet`: 5.173 linhas. Por casa: ALESC 1.424
  (2012–2026-12-09), ALMG 2.933 (2020–2026-12-10), CLDF 176 (2025–2026-12-08),
  CVJ 640 (2023–2026-10-06). **ALESP não aparece neste arquivo** apesar de
  `votos_alesp.parquet` existir no módulo — inconsistência a confirmar antes
  de qualquer uso. Colunas: `casa`, `vfonte`, `data`, `descricao`, `aprovada`,
  `url`, placares. Sem `url_fonte`/`lido_em` por registro como no Legis.
- `camara/votacoes_2026.parquet`: 10.328 linhas, 2026-02-02 a 2026-12-14.
  Chave `votacao_id` no formato oficial (`110593-119`), com `proposicao_id`,
  `orgao`, `evento_id`. É espelho dos Dados Abertos da Câmara.
- `votos/camara_senado/votacoes.parquet`: 31.880 linhas (CD 28.820 desde
  2003-02-19; SF 3.060 desde 2003-03-13), **mas termina em 2026-11-18 nas
  duas casas** — defasado em relação ao próprio módulo `camara/` do dataset
  (até 14/12). 9.099 nominais, 1.720 secretas declaradas.
- `sapl/casas.parquet`: 1.145 casas (1.128 câmaras + 17 assembleias), 26 UFs,
  chave `(host, ibge)` — municipal de verdade, que hoje não temos.
- `senado/senadores.parquet`: 998 senadores (legislaturas 47–57 + suplentes),
  plausível.
- `pessoas/eleitos.parquet`: 72.611 linhas, 21 colunas, inclui `pessoa_id`
  (hexadecimal de 16 caracteres), patrimônio/receitas/despesas agregados e
  coluna de texto livre `observacao`.
- Varredura de CPF/e-mail nos textos livres das duas amostras de votações:
  **0 ocorrências**. Evidência de amostra, não prova — a limpeza é por regra,
  declarada no README, e `observacao`/descrições de bens não foram varridos
  aqui por completo.
- Conferência contra a fonte primária oficial **não foi possível neste
  ambiente**: as APIs dos Dados Abertos da Câmara e do Senado não responderam
  daqui (bloqueio já conhecido, mesmo de 13/12). Nenhuma divergência foi
  observada — mas nenhuma conferência externa foi concluída. Lacuna nomeada:
  teste em staging com acesso às APIs oficiais.

## Frescor

- Dataset atualizado em 16/12/2026 00:41 UTC, com promessa de rotina semanal;
  arquivos do ano corrente mudam, anos fechados não (declaração do README).
- Dentro do dataset há defasagem entre módulos: `camara/votacoes_2026` até
  14/12/2026, `votos/camara_senado` até 18/11/2026, assembleias até
  08–10/12/2026. Frescor por módulo precisa ser medido no teste, não assumido
  pela data do dataset.

## Onde preencheria lacunas nossas

- **SAPL municipal:** 1.145 casas com matérias, normas, presenças e votos por
  UF. Hoje nenhuma câmara municipal está integrada (só assembleias MG/AM).
  É a maior lacuna que este dataset cobre — mas via fonte secundária.
- **Cota parlamentar nota a nota:** Câmara 2009–2026 e Senado 2008–2026.
  Hoje temos coletores CPGF/viagens com dry-run real, mas sem série longa
  nota a nota em produção. O QG cobriria 2008/2009–2026 de uma vez.
- **TSE bens/patrimônio:** bens 2006–2026 e patrimônio 1994–2026, mais
  candidatos desde 1994. Hoje a ligação federal→TSE está bloqueada pela
  decisão de identidade (hash de CPF nosso vs. ID oficial); o QG não resolve
  isso (ver `pessoa_id` abaixo) — entregaria a série, não o vínculo.
- **Assembleias além de MG/AM:** ALESC, CLDF e CVJ com voto nominal, ALEGO
  em `assembleias_abertas`, ALMG com verbas/proposições. Hoje só ALMG (77) e
  ALEAM (24) constam. ALEAM não está no QG; ALMG está nos dois lados.

## Riscos

1. **Licença `other` (`dados-publicos-brasileiros`).** Não é uma licença
   reconhecida (não é CC BY, não é domínio público declarado): é um nome
   inventado pelo autor sem texto jurídico anexado no README. Para uso
   público exibindo dado ao cidadão, isso é incompatível sem esclarecimento:
   não sabemos se o autor reivindica direitos sobre a organização, nem se
   permite redistribuição. As fontes subjacentes (Câmara, Senado, TSE,
   Portal) têm termos próprios e em geral permitem reúso com atribuição —
   mas o QG não repassa esses termos por módulo. **Sem licença clara, o
   dataset não pode ser a fonte exibida; no máximo, fonte secundária de
   conferência/descoberta, com a fonte oficial exibida ao cidadão.**
2. **`pessoa_id` com chave secreta.** O README diz: CPF completo nunca é
   publicado; pessoa física vira identificador com chave secreta, agrupável
   mas irreversível. Na amostra, o mesmo `pessoa_id` aparece para a mesma
   pessoa em 2022 e 2026 — a linkage é internamente consistente. Mas a chave
   é secreta do autor: **nós não conseguimos reproduzir o `pessoa_id`, nem
   ligá-lo ao nosso hash de CPF (`CPF_HASH_SECRET`) nem a um ID oficial**.
   Consequência: módulos com `pessoa_id` (`pessoas/`, `sancoes/`, TSE bens)
   só são utilizáveis dentro do próprio universo QG; cruzar com a nossa base
   exigiria casamento por nome/cargo/UF com revisão — exatamente o problema
   de homônimos que já tivemos ("Lula" ≠ Lula da Fonte). Linkage não
   reproduzível = não importável como identidade.
3. **Dado pessoal residual.** Texto livre (descrição de bens, `observacao`,
   detalhe de despesa) passa por limpeza por regra de CPF/e-mail/telefone.
   A amostra de votações veio limpa, mas bens e observações não foram
   varridos por completo. Contato de empresa CNPJ não-MEI fica publicado —
   compatível com a regra do repo para PJ, mas precisa de teste no importador.
4. **Proveniência mais fraca que a do Legis.** Sem `url_fonte`/`lido_em` por
   votação nas amostras; `vfonte` e `url` existem em assembleias, mas sem
   data de leitura. Rastrear uma divergência até a fonte primária exige
   reconstruir a chave (casa + id oficial), viável na Câmara, incerto nas
   assembleias.
5. **Defasagem interna entre módulos** (item Frescor) e **inconsistências
   pontuais** (ALESP ausente de `assembleias/votacoes.parquet`).
6. **Camadas derivadas do projeto autor** (`temas/`, `resumo/alinhamento`,
   `ideias/`, `obras/resumo_cidades`): são análise de terceiro, não dado
   oficial. Nunca exibir como fato; no máximo referência de método.

## Comparação com o veredito do Dataset Legis (13/12/2026)

| Dimensão | Legis (13/12) | QG Dados (16/12) |
|---|---|---|
| Licença | CC BY 4.0 declarada p/ organização | `other` sem texto — **pior** |
| Escopo | só votações 2023–2026 + 6 assembleias | 775 arquivos, 2001–2026, SAPL municipal, cota, TSE 1994–2026 — **muito maior** |
| Proveniência por registro | `url_fonte`, `url_materia`, `lido_em` | parcial (`url`, `vfonte`), sem data de leitura — **pior** |
| Chave de pessoa | código oficial da casa | `pessoa_id` com chave secreta do autor — **pior para linkage** |
| Frescor | Câmara 03/12, Senado travado em 18/11 por robots | dataset 16/12; módulos entre 18/11 e 14/12 |
| Veredito 13/12 | uso restrito, fonte secundária conferível | ver abaixo |

O QG é complementar ao Legis, não substituto: o Legis segue melhor para
votações federais recentes (proveniência e licença claras); o QG é o único
dos dois com SAPL municipal, cota longa e TSE 1994–2026.

## Recomendação por módulo

| Módulo | Recomendação | Motivo |
|---|---|---|
| `sapl/` (casas, matérias, votos…) | **Só conferir** (staging) | maior valor (1.145 casas), mas licença `other` + sem proveniência por registro; usar para descobrir e priorizar importação oficial casa a casa |
| `cota/` Câmara/Senado | **Só conferir** (staging) | série longa nota a nota; conferir contra Portal/Câmara antes de qualquer exibição; fonte exibida segue a oficial |
| `assembleias/` + `assembleias_abertas/` | **Só conferir** | ALESC/CLDF/CVJ/ALEGO novos; ALESP com inconsistência no índice; ALMG já integrada por fonte própria |
| `camara/` e `senado/` (espelhos de API) | **Não importar** | duplicam Dados Abertos oficiais que já coletamos; valor só como conferência cruzada |
| `votos/camara_senado/` | **Não importar** | defasado (18/11) frente ao próprio dataset; Legis é a fonte secundária melhor para votos |
| `tse/` bens/patrimônio/candidatos | **Não importar** (enquanto `pessoa_id` for a chave) | linkage não reproduzível; a decisão federal→TSE continua nossa, com hash próprio ou ID oficial |
| `pessoas/`, `sancoes/` | **Não importar** | dependem de `pessoa_id`; CEIS/CNEP oficiais já são coletáveis direto da CGU |
| `temas/`, `resumo/`, `ideias/`, `obras/resumo_cidades` | **Não importar** | camada derivada de terceiro; método pode inspirar, dado não |
| `emendas/`, `frente_c/`, `arrecadacao/`, `stf/`, `jlle/`, `tce_folha/`, `cvj/` | **Só conferir** pontualmente | fontes oficiais próprias existem (Portal, Receita, STF); Joinville/TCE-PB são pilotos locais, não prioridade nacional |

**Nenhum módulo está recomendado para importar direto para a camada pública**
neste momento. O teto de uso hoje é o mesmo do Legis: fonte secundária de
descoberta e conferência, com a fonte oficial sempre exibida ao cidadão —
e, no caso do QG, nem isso sem resolver a licença `other`.

## Teste mínimo em staging (critério igual ao do Legis, adaptado)

1. Amostra por módulo candidato (SAPL: 3 casas de UFs distintas; cota: 1 mês
   de Câmara + 1 de Senado; assembleias: 10 votações de ALESC e 10 de CLDF),
   em tabela de staging isolada, preservando `host`/`vfonte`/`url` e o hash
   do arquivo-fonte.
2. Conferência automática contra a fonte oficial (API SAPL da casa, Dados
   Abertos da Câmara, Portal da Transparência): placar/valores por chave.
   Aceitação: 100% de placares iguais e ≥99% dos registros iguais, toda
   divergência listada e explicada; divergência não explicada reprova o
   módulo inteiro no teste.
3. Varredura de dado pessoal (CPF, e-mail, telefone) em todo texto livre
   importado, tolerância zero para exibição pública.
4. Teste de chave: nenhuma colisão fora da chave declarada do módulo
   (`host+id` no SAPL, `votacao_id` na Câmara); voto secreto sem voto
   individual.
5. **Licença:** pedir ao autor o texto da licença `dados-publicos-brasileiros`
   ou a troca por CC BY 4.0/CC0 sobre a organização. Sem isso, o dataset fica
   restrito a conferência interna, nunca fonte exibida — e essa restrição
   vale mesmo se os itens 1–4 passarem.
6. Só depois: casa a casa/módulo a módulo, a importação oficial de produção
   continua sendo a fonte primária exibida.

## Pendências e decisões de Jefferson

- Autorizar o teste de staging acima (requer ambiente com acesso às APIs
  oficiais e ao SAPL) — **sem ele, nenhum módulo sai do papel**.
- Escrever ao autor do QG pedindo o texto da licença e, se possível, a chave
  de linkage reproduzível (ou aceitar `pessoa_id` só dentro do universo QG).
- Decidir se SAPL municipal entra como frente própria (importação oficial
  casa a casa a partir do mapa do QG) ou continua lacuna nomeada.
- Manter o Dataset Legis como fonte secundária de votações (veredito de
  13/12 inalterado); QG não o substitui.
